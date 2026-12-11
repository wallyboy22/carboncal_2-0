"""Monta o explorador v2 (abas, níveis da legenda, bioma/estado, mapas, página de comparação).

Entrada: ../app30m/dados.json (séries a 30 m validadas, gerado por montar_m14_30m.py) e, opcionalmente,
JSONs extras no formato de linhas do coletor M14 (fonte, ano, uf, bioma, classe, area_classe_ha, area_ha, agb_t
[, ic_inf_t, ic_sup_t | sd_t]) para o integrado e as referências quando ficarem prontos.

Saída: ../app2/dados.json, ../app2/index.html (dados embutidos) e ../app2/comparacao/index.html (lê ../dados.json).
Os mapas ficam em ../app2/mapas (scripts/mapas_thumbs.py). Não publica nada.

Uso: python montar_v2.py [extra.json ...]
"""
import json, sys
from collections import defaultdict
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
MODELOS = RAIZ / "app2"   # pagina.html, topo_modelo.js e logo/ ficam sempre aqui
# opções: --saida=DIR (padrão app2; para ensaio fora do app2) e --renomear=fonte_no_arquivo:fonte_na_pagina
_OP = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--"))
ARQS = [a for a in sys.argv[1:] if not a.startswith("--")]
SAIDA = Path(_OP["saida"]) if "saida" in _OP else MODELOS
RENOMEAR = dict(x.split(":", 1) for x in _OP.get("renomear", "").split(",") if x)
d = json.loads((RAIZ / "app30m" / "dados.json").read_text(encoding="utf-8"))
# usuário 11/12/2026: IFN+EBA 2024 fora do explorador
REMOVIDOS = {"ref_ifn_eba_2024"}

UNIDADE_EXTRA = {"integrado": "C", "ref_esa_v6": "C", "ref_avitabile": "C", "ref_zimbres": "C", "ref_ometto": "C",
                 "ref_ifn_cerrado_v1": "C", "ref_ifn_eba_2024": "C"}
NOME_BIOMA = {1: "Amazônia", 2: "Caatinga", 3: "Cerrado", 4: "Mata Atlântica", 5: "Pampa", 6: "Pantanal"}
SIGLAS = {11: "RO", 12: "AC", 13: "AM", 14: "RR", 15: "PA", 16: "AP", 17: "TO", 21: "MA", 22: "PI", 23: "CE", 24: "RN",
          25: "PB", 26: "PE", 27: "AL", 28: "SE", 29: "BA", 31: "MG", 32: "ES", 33: "RJ", 35: "SP", 41: "PR", 42: "SC",
          43: "RS", 50: "MS", 51: "MT", 52: "GO", 53: "DF"}
# códigos da banda fonte_{ano} do integrado: cópia da propriedade "codigos_fonte" do asset alfa v0_1 (lida em 29/11).
# todos confirmados pela sessão do mapa único (29/11), inclusive o 105 (campo_gpp provisório no campestre fora do Pampa).
# As bandas fonte_* ficam no asset carbono_agb_integrado_alfa_v0_1_fonte.
CODIGOS_FONTE = {0: "sem dado", 1: "GT Cerrado LT v1_2", 2: "IFN + EBA", 3: "ESA CCI", 4: "Agricultura (GT)",
                 5: "Campos nativos (LAPIG)", 6: "IFN Cerrado v1", 21: "GT Amazônia", 22: "GT Caatinga", 23: "GT Mata Atlântica",
                 24: "GT Pampa", 25: "GT Pantanal", 26: "GT campestre", 27: "Pastagem (LAPIG, fórmula antiga)", 28: "GT campestre do Pampa",
                 99: "Zero por regra (sem vegetação: não vegetado, água, não observado)", 102: "IFN + EBA (provisório: floresta e savana onde a ESA não tem pixel)", 103: "ESA CCI (provisório)",
                 105: "Campos nativos LAPIG (provisório: campestre fora do Pampa)"}
A_CONFIRMAR = []
NOTA_CONFIRMAR = ("O código 105 aparece nas estatísticas desta versão e nos metadados do asset, mas a equipe do mapa único "
                  "informa que ele só existe a partir da v0_2: em verificação.")
# séries de referência que repetem uma fonte que a página já tem (mesmo total em 2020): entram no lugar dela, sem duplicar.
# ref_esa_v6 = esa (mesma ESA CCI v6, agora em t C com desvio); ref_ifn_cerrado_v1 = cerrado (Predição Cerrado v1 × 0,47, 298 cartas)
SUBSTITUI = {"ref_esa_v6": "esa", "ref_ifn_cerrado_v1": "cerrado"}


def carregar_m14(arq):
    """Arquivo m14_dados_<fonte>.json do coletor ({summary, rows}, uma linha por carta): soma as cartas por
    ano × UF × bioma × classe. No integrado, soma também os códigos de fonte e guarda a quebra por código à parte."""
    j = json.loads(Path(arq).read_text(encoding="utf-8"))
    s = j["summary"]
    prob = {k: s.get(k) for k in ("n_erros", "duplicate_keys", "rows_area_ha_gt_area_classe", "linhas_sem_campo") if s.get(k)}
    assert not prob, f"{arq}: validação falhou {prob}"
    agg, cod = defaultdict(lambda: [0.0, 0.0, 0.0, None, None]), defaultdict(lambda: [0.0, 0.0])
    for r in j["rows"]:
        uf = SIGLAS.get(int(r["uf_id"]))
        if not uf:
            continue
        b = int(r.get("bioma_id") or 0)
        bio = NOME_BIOMA.get(b, "fora")
        v = agg[(r["fonte"], int(r["ano"]), uf, bio, int(r["classe"]))]
        v[0] += r["area_classe_ha"]; v[1] += r["area_ha"]; v[2] += r["agb_t"]
        if r.get("ic_inf_t") is not None:
            v[3] = (v[3] or 0) + r["ic_inf_t"]; v[4] = (v[4] or 0) + r["ic_sup_t"]
        elif r.get("sd_t") is not None:   # ESA: ± 1 desvio padrão, somado como no painel anterior
            v[3] = (v[3] or 0) + r["agb_t"] - r["sd_t"]; v[4] = (v[4] or 0) + r["agb_t"] + r["sd_t"]
        if "fonte_codigo" in r:
            c = cod[(int(r["ano"]), uf, bio, int(r["fonte_codigo"]))]
            c[0] += r["area_ha"]; c[1] += r["agb_t"]
    return s, agg, cod


extras_status = {}
for arq in ARQS:
    bruto = json.loads(Path(arq).read_text(encoding="utf-8"))
    if isinstance(bruto, dict) and "rows" in bruto:
        s, agg, cod = carregar_m14(arq)
        f = RENOMEAR.get(s["fonte"], s["fonte"])
        if f in SUBSTITUI:   # a mesma série que a página já tinha, agora mais completa e já em t C: troca no lugar
            f = SUBSTITUI[f]; fi0 = d["fontes"].index(f)
            d["linhas"] = [l for l in d["linhas"] if l[0] != fi0]
            agg = {(f,) + k[1:]: v for k, v in agg.items()}
            print(s["fonte"], "substitui", f)
        else:
            assert f not in d["fontes"], f"{f} já está nos dados"
            d["fontes"].append(f)
        d["unidade"][f] = "C"
        d["anos"][f] = sorted({k[1] for k in agg})
        extras_status[f] = {"prontas": s.get("cartas"), "esperadas": (s.get("cartas") or 0) + (s.get("cartas_faltantes") or 0)}
        for uf in sorted({k[2] for k in agg}):
            assert uf in d["ufs"], uf
        fi = d["fontes"].index(f)
        for (_, ano, uf, bio, cl), v in sorted(agg.items()):
            d["linhas"].append([fi, ano, d["ufs"].index(uf), d["biomas"].index(bio), cl, round(v[0], 1), round(v[1], 1),
                                round(v[2]), None if v[3] is None else round(v[3]), None if v[4] is None else round(v[4])])
        if cod:
            usados = sorted({k[3] for k in cod})
            d.setdefault("integrado_fontes", {})[f] = {
                "codigos": {str(c): CODIGOS_FONTE.get(c, f"código {c}") for c in usados},
                "a_confirmar": [c for c in A_CONFIRMAR if c in usados], "nota_confirmar": NOTA_CONFIRMAR,
                "linhas": [[ano, d["ufs"].index(uf), d["biomas"].index(bio), c, round(v[0], 1), round(v[1])]
                           for (ano, uf, bio, c), v in sorted(cod.items()) if v[0] > 0 or v[1] > 0]}
        print(f, len(agg), "linhas agregadas", "| códigos" if cod else "", len(cod) if cod else "")
        continue
    for r in bruto:
        f = r["fonte"]
        if f not in d["fontes"]:
            d["fontes"].append(f); d["anos"][f] = []
            d["unidade"][f] = r.get("unidade") or UNIDADE_EXTRA.get(f, "C")
        if r["ano"] not in d["anos"][f]:
            d["anos"][f] = sorted(d["anos"][f] + [r["ano"]])
        bio = r["bioma"] if isinstance(r["bioma"], str) else NOME_BIOMA.get(int(r["bioma"]), "fora")
        faixa = [None, None]
        if "ic_inf_t" in r: faixa = [round(r["ic_inf_t"]), round(r["ic_sup_t"])]
        elif "sd_t" in r: faixa = [round(r["agb_t"] - r["sd_t"]), round(r["agb_t"] + r["sd_t"])]
        d["linhas"].append([d["fontes"].index(f), r["ano"], d["ufs"].index(r["uf"]), d["biomas"].index(bio), int(r["classe"]),
                            round(r["area_classe_ha"], 1), round(r["area_ha"], 1), round(r["agb_t"]), *faixa])

if extras_status:
    d.setdefault("meta", {}).setdefault("status", {}).update(extras_status)
# a página v2 é pública: o aviso herdado do painel privado não pode dizer "privada"
if d.get("meta", {}).get("aviso_html"):
    d["meta"]["aviso_html"] = d["meta"]["aviso_html"].replace("Versão privada de trabalho", "Versão de trabalho")
if extras_status:   # com as séries novas, o aviso herdado (Cerrado v1 incompleto) não vale mais
    herb = extras_status.get("alt_herb_brasil_v1")
    d["meta"]["aviso_html"] = ("<p class=\"note\"><b>Versão de trabalho (30 m, estatística por carta 1:250 mil).</b> "
        + "Integrado " + ", ".join(f.replace("integrado_", "").replace("_v", " v", 1) for f in d["fontes"] if f.startswith("integrado")) + " e referências completos (558 cartas). "
        + (f"Herbáceas Brasil v1: só a Caatinga até agora ({herb['prontas']} cartas); os outros biomas entram quando ficarem prontos. " if herb else "")
        + "Números preliminares, sujeitos a revisão.</p>")
txt = json.dumps(d, ensure_ascii=False, separators=(",", ":"))
SAIDA.mkdir(exist_ok=True)
(SAIDA / "dados.json").write_text(txt, encoding="utf-8")
modelo = (MODELOS / "pagina.html").read_text(encoding="utf-8")
assert "/*DADOS*/null" in modelo
(SAIDA / "index.html").write_text(modelo.replace("/*DADOS*/null", txt), encoding="utf-8")
(SAIDA / "comparacao").mkdir(exist_ok=True)
comp = modelo.replace('<script src="https://cdnjs', '<script>window.MODO_PAGINA = "comparacao";</script>\n<script src="https://cdnjs', 1)
comp = comp.replace("<title>MapBiomas Carbono · Explorador do carbono na biomassa</title>",
                    "<title>MapBiomas Carbono · Comparação: integrado × referências</title>")
assert '<script src="topo.js" data-pagina="explorador">' in comp
comp = comp.replace('<script src="topo.js" data-pagina="explorador">', '<script src="../topo.js" data-pagina="comparacao">', 1)
(SAIDA / "comparacao" / "index.html").write_text(comp, encoding="utf-8")
# cabeçalho único (topo.js) com a logo da skill mapbiomas-logos (layout horizontal, cores por variáveis CSS --mb-*)
logo = (MODELOS / "logo" / "carbono_horizontal_vars.svg").read_text(encoding="utf-8")
logo = logo.replace("<svg ", '<svg aria-hidden="true" focusable="false" ', 1)
topo = (MODELOS / "topo_modelo.js").read_text(encoding="utf-8")
assert '/*LOGO*/""' in topo
(SAIDA / "topo.js").write_text(topo.replace('/*LOGO*/""', json.dumps(logo, ensure_ascii=False)), encoding="utf-8")
print("fontes", d["fontes"], "| linhas", len(d["linhas"]), "| index.html", round(len(txt) / 1e6, 2), "MB de dados")
