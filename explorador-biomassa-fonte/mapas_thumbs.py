"""Mapas pré-gerados (PNG) para o explorador v2: um por camada × recorte × ano.

Só leitura no GEE (getThumbURL, sem export). Escala de legenda v2.3 (13 classes, t C/ha) de
analises/legenda_carbono/legendas.csv. Contornos: no Brasil, biomas; num bioma, estados; num estado, biomas.

Uso:
  python mapas_thumbs.py teste                 # integrado, Brasil, 2020
  python mapas_thumbs.py tudo [camada ...]     # gera o que falta em ../app2/mapas/<camada>/<recorte>_<ano>.png
  python mapas_thumbs.py pares [--contar] [--anos=2024] [camada ...]   # recorte bioma × estado: b<cod>-uf-<sigla>
Recortes: BR, b<codigo IBGE 1-6>, uf-<sigla> e, para estados com mais de um bioma, b<cod>-uf-<sigla>.
"""
import json, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import ee

# perfil wallace sempre (a credencial padrão da máquina é a workspace2, proibida); só leitura (getThumbURL)
sys.path.insert(0, r"D:/projetos/aprimorando_mapas_de_combustivel/orquestracao")
sys.path.insert(0, r"D:/projetos/aprimorando_mapas_de_combustivel/analises/integracao_carbono_agb")
import ee_wallace
ee_wallace.iniciar("mapbiomas-brazil")
import integrar_agb_gee_v0_1 as INT   # as fontes de entrada, padronizadas em t C/ha como na integração alfa v0_1
RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "app2" / "mapas"
_simp = lambda f: f.setGeometry(f.geometry().simplify(2000))  # contornos leves: o pedido do thumbnail tem tamanho máximo
UFS = ee.FeatureCollection("projects/ee-ipam/assets/IBGE/IBGE_BR_UF_2025").map(_simp)
BIOMAS = ee.FeatureCollection("projects/ee-ipam/assets/IBGE/limite_biomas_IBGE_2026").map(_simp)
NOME_BIOMA = {1: "Amazônia", 2: "Caatinga", 3: "Cerrado", 4: "Mata Atlântica", 5: "Pampa", 6: "Pantanal"}
SIGLAS = ["AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR",
          "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"]

# escala única v2.3: 0 | (0,0.25] | ... | >150
QUEBRAS = [0.25, 0.5, 0.75, 1, 2, 5, 10, 25, 50, 100, 150]
CORES = ["d9d9d4", "fdf0c3", "f3e684", "d5e343", "9ed037", "5bbf3d", "26b666", "059f80", "048f8b", "037987", "02617c",
         "024569", "1b2f5b"]

_I = "projects/mapbiomas-brazil/assets/CARBON/MAPPING/public_final_assets/carbono_agb_integrado/carbono_agb_integrado_alfa_v0_1"
_R = "projects/mapbiomas-brazil/assets/CARBON/REFERENCE_DATA/CARBONO/"
_H = "projects/mapbiomas-brazil/assets/CARBON/MAPPING/HERBACEAS/"
_B = "projects/mapbiomas-brazil/assets/CARBON/MAPPING/COLLECTION_00/BAP_ENTREGA/"
_AMZ = "projects/mapbiomas-brazil/assets/CARBON/Amazonia/AGB_EBA_AMAZONIA_sdarv_v1_interp"
_CER = "projects/ee-redd-brazil/assets/AGB_IFN_CERRADO_sdarv_v1"
_V2C = "projects/mapbiomas-brazil/assets/CARBON/MAPPING/public_final_assets/carbono_agb_integrado/carbono_agb_integrado_alfa_v0_2_pre_anual"
_V2 = _V2C + "/carbono_agb_integrado_alfa_v0_2_pre"
_V = "projects/mapbiomas-brazil/assets/CARBON/MAPPING/public_final_assets/versoes_alternativas/"
# camada: (asset, banda por ano ou fixa, anos, recortes onde tem dado: None = todos)
CAMADAS = {
    "integrado": (_I, "agb_{ano}", list(range(2013, 2026)), None),
    "ref_esa_v6": (_R + "ESA_CCI_V6/esa_cci_carbono_tCha", "carbono_agb_{ano}", [2007, 2010] + list(range(2015, 2023)), None),
    "ref_ifn_cerrado_v1": (_R + "IFN_CERRADO_V1/ifn_cerrado_carbono_tCha", "carbono_agb_{ano}", list(range(2013, 2026)), "cerrado"),
    "ref_avitabile": (_R + "AVITABILE_2016/avitabile_carbono_tCha", 0, [2016], None),
    "ref_zimbres": (_R + "ZIMBRES_2021/zimbres_carbono_tCha", 0, [2018], None),
    "ref_ometto": (_R + "OMETTO_2023/ometto_carbono_tCha", 0, [2023], None),
    "ref_ifn_eba_2024": (_R + "IFN_EBA_2024/ifneba_carbono_tCha", "carbono_agb_2024", [2024], None),
    # dados de entrada do GT e bases alternativas (função ano -> imagem em t C/ha), 30/11
    "gt_cerrado": (lambda a: INT.preparar("gt_cerrado", a), None, list(range(2013, 2026)), "cerrado"),
    "pampa_campo": (lambda a: ee.Image(_H + "pampa_carbono_QUENTE_%d" % a).select("carbono_campo").updateMask(
        ee.Image(_H + "pampa_carbono_QUENTE_%d" % a).select("carbono_campo").lte(10)), None, list(range(2013, 2025)), "pampa"),
    "agricultura": (lambda a: INT.preparar("gt_agricultura", a), None, list(range(2013, 2026)), None),
    "pastagem_gpp": (lambda a: INT.campo_gpp(a).updateMask(ee.Image(INT.LULC).select("classification_%d" % a).eq(15)), None,
                     list(range(2013, 2026)), None),
    "campos_gpp": (lambda a: INT.campo_gpp(a).updateMask(ee.Image(INT.LULC).select("classification_%d" % a).remap([11, 12], [1, 1], 0)),
                   None, list(range(2013, 2026)), None),
    "alt_herb_brasil_v1": (lambda a: ee.ImageCollection(_H + "BRASIL_v1").filter(ee.Filter.stringContains("system:index", "caatinga_%d" % a))
                           .mosaic().select("carbono_campo"), None, list(range(2013, 2026)), "caatinga"),
    # entrega final do GT Pantanal (Bacia do Alto Paraguai: Pantanal + planalto), t C/ha, 30/11
    "pantanal_bap_florestal_v1": (_B + "BAP_carbono_florestal_v1", "agb_carbon_{ano}", list(range(2013, 2026)), "bap"),
    "pantanal_bap_herbaceo_v1": (_B + "BAP_carbono_herbaceo_v1", "agb_carbon_{ano}", list(range(2013, 2026)), "bap"),
    "pantanal_bap_total_v1": (lambda a: ee.Image(_B + "BAP_carbono_florestal_v1").select("agb_carbon_%d" % a).unmask(0)
                              .add(ee.Image(_B + "BAP_carbono_herbaceo_v1").select("agb_carbon_%d" % a).unmask(0))
                              .updateMask(ee.Image(_B + "BAP_carbono_florestal_v1").select("agb_carbon_%d" % a).mask()
                                          .Or(ee.Image(_B + "BAP_carbono_herbaceo_v1").select("agb_carbon_%d" % a).mask())),
                              None, list(range(2013, 2026)), "bap"),
    # integrado v0_2_pre: uma imagem por ano na coleção _anual; os anos saem do que já existe (getThumbURL é só leitura)
    "integrado_alfa_v0_2_pre": (lambda a: ee.Image(_V2 + "_%d" % a).select("agb_%d" % a), None, "colecao:" + _V2C, None),
    "alt_herb_cerrado_fidelis": (_V + "herbaceas_carbono_cerrado_fidelis_ensaio_v0_1", "carbono_campo_{ano}", list(range(2013, 2026)), "cerrado"),
    # entregas novas do GT (01/12): ImageCollection em tiles, ano na propriedade "ano", AGB seca em Mg/ha → carbono × 0,47
    "gt_amazonia_eba_v1": (lambda a: ee.ImageCollection(_AMZ).filter(ee.Filter.eq("ano", a)).select("AGB_Mg_ha").mosaic().multiply(0.47),
                           None, list(range(2013, 2026)), "amazonia"),
    "gt_cerrado_ifn_final_v1": (lambda a: ee.ImageCollection(_CER).filter(ee.Filter.eq("ano", a)).select("AGB_Mg_ha").mosaic().multiply(0.47),
                                None, list(range(2013, 2026)), "cerrado"),
}


# estados com mais de um bioma (dados.json do v2, integrado v0_2_pre 2024): só esses pares ganham miniatura própria;
# num estado de um bioma só, o mapa do estado já é o recorte
PARES = {"AL": [2, 4], "BA": [2, 3, 4], "GO": [3, 4], "MA": [1, 3], "MG": [2, 3, 4], "MS": [3, 4, 6], "MT": [1, 3, 6], "PA": [1, 3],
         "PB": [2, 4], "PE": [2, 4], "PI": [2, 3], "PR": [3, 4], "RN": [2, 4], "RO": [1, 3], "RS": [4, 5], "SE": [2, 4], "SP": [3, 4], "TO": [1, 3]}


def recortes_pares(so=None):
    """(id, geometria do recorte, contornos=None, 'par'): bioma × estado; a máscara sai do paint dos dois limites."""
    cods = None if not so else {"cerrado": [3], "caatinga": [2], "pampa": [5], "amazonia": [1], "bap": [6, 3, 1]}[so]
    out = []
    for uf, bs in PARES.items():
        for c in bs:
            if cods and c not in cods: continue
            if so == "bap" and uf not in ("MS", "MT"): continue   # a BAP só cobre MS e MT
            bio = BIOMAS.filter(ee.Filter.eq("CD_BIOMA", str(c)))
            est = UFS.filter(ee.Filter.eq("SIGLA_UF", uf))
            out.append(("b%d-uf-%s" % (c, uf), (bio, est), None, "par"))
    return out


def recortes(so=None):
    out = [("BR", BIOMAS.geometry().dissolve(2000).simplify(2000), BIOMAS, "biomas")]
    for c, n in NOME_BIOMA.items():
        out.append(("b%d" % c, BIOMAS.filter(ee.Filter.eq("CD_BIOMA", str(c))).geometry(), UFS, "ufs"))
    for s in SIGLAS:
        out.append(("uf-" + s, UFS.filter(ee.Filter.eq("SIGLA_UF", s)).geometry(), BIOMAS, "biomas"))
    if so:  # só o bioma da camada e as UFs que o tocam
        cods = {"cerrado": [3], "caatinga": [2], "pampa": [5], "amazonia": [1], "bap": [6, 3, 1]}[so]   # BAP: Pantanal + planalto (Cerrado, Amazônia)
        bio = BIOMAS.filter(ee.Filter.eq("CD_BIOMA", str(cods[0]))).geometry()
        toca = set(UFS.filterBounds(bio).aggregate_array("SIGLA_UF").getInfo())
        out = [r for r in out if r[0] == "BR" or r[0] in ["b%d" % c for c in cods] or (r[0].startswith("uf-") and r[0][3:] in toca)]
    return out


def classes(img):
    c = ee.Image(0).where(img.gt(0), 1)
    for i, q in enumerate(QUEBRAS):
        c = c.where(img.gt(q), i + 2)
    return c.updateMask(img.mask()).rename("c")


def url(camada, ano, geom, contornos):
    asset, banda, _, _ = CAMADAS[camada]
    if callable(asset):
        im = asset(ano)
    else:
        im = ee.Image(asset)
        im = im.select(banda.format(ano=ano)) if isinstance(banda, str) else im.select(banda)
    vis = classes(im).visualize(min=0, max=len(CORES) - 1, palette=CORES)
    if isinstance(geom, tuple):   # bioma × estado: máscara por paint + updateMask (sem clip)
        bio, est = geom
        masc = ee.Image().byte().paint(bio, 1).And(ee.Image().byte().paint(est, 1))
        borda = (ee.Image().byte().paint(bio, 1, 2).updateMask(ee.Image().byte().paint(est, 1)).unmask(0)
                 .Or(ee.Image().byte().paint(est, 1, 2).updateMask(ee.Image().byte().paint(bio, 1)).unmask(0)))
        final = vis.updateMask(masc).blend(borda.selfMask().visualize(palette=["2a2119"]))
        regiao = bio.geometry().intersection(est.geometry(), 1000).bounds(maxError=1000)
        return final.getThumbURL({"region": regiao, "dimensions": 760, "format": "png"})
    linhas = ee.Image().byte().paint(contornos, 1, 1).visualize(palette=["4d4d4a"], opacity=0.7)
    borda = ee.Image().byte().paint(ee.FeatureCollection([ee.Feature(geom)]), 1, 2).visualize(palette=["2a2119"])
    final = vis.blend(linhas.clip(geom)).clip(geom).blend(borda)
    return final.getThumbURL({"region": geom.bounds(maxError=1000), "dimensions": 760, "format": "png"})


def _quantizar(arq):
    """64 cores com transparência: ~1/2 do tamanho, sem perda visível nas 13 classes da escala v2.3."""
    from PIL import Image
    Image.open(arq).convert("RGBA").quantize(64, method=Image.Quantize.FASTOCTREE).save(arq, optimize=True)


def um(camada, rid, geom, cont, ano):
    arq = SAIDA / camada / f"{rid}_{ano}.png"
    if arq.exists():
        return arq, "já"
    for t in range(3):
        try:
            u = url(camada, ano, geom, cont)
            with urllib.request.urlopen(u, timeout=300) as r:
                dados = r.read()
            arq.parent.mkdir(parents=True, exist_ok=True)
            arq.write_bytes(dados)
            _quantizar(arq)
            return arq, "ok"
        except Exception as e:
            err = str(e)[:140]
            if "exceeds" in err: break
            time.sleep(4 * (t + 1))
    return arq, "ERRO " + err


def tudo(camadas):
    jobs = []
    for cam in camadas:
        _, _, anos, so = CAMADAS[cam]
        if isinstance(anos, str) and anos.startswith("colecao:"):   # anos = imagens que já existem na coleção
            nomes = [a["name"] for a in ee.data.listAssets({"parent": anos.split(":", 1)[1]}).get("assets", [])]
            anos = sorted(int(n.rsplit("_", 1)[-1]) for n in nomes if n.rsplit("_", 1)[-1].isdigit())
            print(cam, "anos na coleção:", anos, flush=True)
        for rid, geom, cont, _ in recortes(so):
            for a in anos:
                jobs.append((cam, rid, geom, cont, a))
    print("mapas:", len(jobs), flush=True)
    feitos, t0 = 0, time.time()
    with ThreadPoolExecutor(8) as ex:
        for fu in as_completed([ex.submit(um, *j) for j in jobs]):
            arq, st = fu.result(); feitos += 1
            if st.startswith("ERRO") or feitos % 50 == 0:
                print(feitos, "/", len(jobs), arq.name, st, "| %.0f s" % (time.time() - t0), flush=True)
    # índice dos arquivos para a página saber o que existe
    idx = {c.name: sorted(p.stem for p in c.glob("*.png")) for c in SAIDA.iterdir() if c.is_dir()}
    (SAIDA / "indice.json").write_text(json.dumps(idx), encoding="utf-8")
    print("FIM", flush=True)


def pares(args):
    """Miniaturas bioma × estado. --contar só conta; --anos=2024,2025 limita os anos."""
    op = dict(a[2:].split("=", 1) if "=" in a else (a[2:], "1") for a in args if a.startswith("--"))
    camadas = [a for a in args if not a.startswith("--")] or list(CAMADAS)
    so_anos = [int(x) for x in op["anos"].split(",")] if "anos" in op else None
    jobs = []
    for cam in camadas:
        _, _, anos, so = CAMADAS[cam]
        if isinstance(anos, str):
            nomes = [a["name"] for a in ee.data.listAssets({"parent": anos.split(":", 1)[1]}).get("assets", [])]
            anos = sorted(int(n.rsplit("_", 1)[-1]) for n in nomes if n.rsplit("_", 1)[-1].isdigit())
        if so_anos: anos = [a for a in anos if a in so_anos]
        for rid, geom, cont, _ in recortes_pares(so):
            for a in anos:
                if not (SAIDA / cam / f"{rid}_{a}.png").exists():
                    jobs.append((cam, rid, geom, cont, a))
    print("miniaturas novas:", len(jobs), flush=True)
    if "contar" in op: return
    feitos, t0 = 0, time.time()
    with ThreadPoolExecutor(8) as ex:
        for fu in as_completed([ex.submit(um, *j) for j in jobs]):
            arq, st = fu.result(); feitos += 1
            if st.startswith("ERRO") or feitos % 50 == 0 or len(jobs) < 50:
                print(feitos, "/", len(jobs), arq.name, st, "| %.0f s" % (time.time() - t0), flush=True)
    idx = {c.name: sorted(p.stem for p in c.glob("*.png")) for c in SAIDA.iterdir() if c.is_dir()}
    (SAIDA / "indice.json").write_text(json.dumps(idx), encoding="utf-8")
    print("FIM", flush=True)


if __name__ == "__main__":
    if sys.argv[1:2] == ["pares"]:
        pares(sys.argv[2:])
    elif sys.argv[1:2] == ["teste"]:
        r = recortes()[0]
        t0 = time.time(); print(um("integrado", r[0], r[1], r[2], 2020), "%.1f s" % (time.time() - t0))
    else:
        tudo(sys.argv[2:] or list(CAMADAS))
