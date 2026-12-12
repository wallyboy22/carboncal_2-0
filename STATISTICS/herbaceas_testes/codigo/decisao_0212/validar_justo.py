"""Revisão das métricas de validação (pedido do usuário, 30/11), sobre as previsões salvas por validar_candidatos.py.

1. Erro relativo: tudo em ln, na mediana de cada sítio. Erro típico = fator exp(RMSE_ln) (1,5 = erra 50% para mais ou
   para menos). Total com PESO IGUAL POR BIOMA: média dos RMSE_ln² dos biomas com pelo menos 2 sítios (os de 1 sítio ficam à parte).
2. Nível × variação: viés relativo (exp(média do erro ln) − 1) separado da correlação de Spearman entre sítios.
3. Mesmos pontos: todos os candidatos comparados só nos pontos de 2013–2025 onde cada asset pronto tem valor.
4. Piso de ruído do campo: variação entre medições do mesmo sítio. Erro mínimo da mediana do sítio ≈ √(média de s²_ln·π/(2n))
   (erro padrão da mediana); nenhum modelo de pixel consegue ficar abaixo disso.
Saídas: tabelas/validacao_relativa.csv, tabelas/validacao_mesmos_pontos.csv, tabelas/piso_ruido.csv (agregados)."""
from pathlib import Path
import numpy as np, pandas as pd
AQ = Path(__file__).resolve().parent; HB = AQ.parent
D = pd.read_csv(HB / 'privado/pred_validacao.csv')
CANDS = ['v0_0-mediana_bioma', 'v0_1-eliana', 'v0_2-eliana_recal', 'v0_3-regional', 'v0_4-eliana_brasil', 'v0_5-tsf_hierarquico', 'RF de quantis (comparação)']
BIOMAS = ['Amazônia', 'Caatinga', 'Cerrado', 'Mata Atlântica', 'Pampa', 'Pantanal']


def por_sitio(d, c):
    s = d[d[c] > 0].groupby('sitio_id').agg(y=('y', 'median'), p=(c, 'median'), bioma=('bioma', 'first'))
    s['e'] = np.log(s.p) - np.log(s.y); return s


def resumo(s):
    r = {'n_sitios': len(s), 'rmse_ln': float(np.sqrt(np.mean(s.e ** 2))) if len(s) else np.nan}
    r['fator_tipico'] = float(np.exp(r['rmse_ln'])); r['vies_rel_%'] = float((np.exp(s.e.mean()) - 1) * 100) if len(s) else np.nan
    r['spearman_sitios'] = float(s.p.corr(s.y, method='spearman')) if len(s) >= 4 else np.nan
    return r


# 4. piso de ruído (independe do candidato)
M = D[D.esquema == 'sitio'].copy(); M['ly'] = np.log(M.y)
w = M.groupby('sitio_id').agg(bioma=('bioma', 'first'), n=('ly', 'size'), s2=('ly', 'var')).dropna()
piso = []
for b in BIOMAS + ['Brasil']:
    x = w if b == 'Brasil' else w[w.bioma == b]
    if len(x) == 0: piso.append(dict(bioma=b, sitios_com_repeticao=0)); continue
    p_ln = float(np.sqrt(np.mean(x.s2 * np.pi / (2 * x.n))))
    piso.append(dict(bioma=b, sitios_com_repeticao=len(x), dp_entre_medicoes_ln=round(float(np.sqrt(x.s2.mean())), 2),
                     piso_rmse_ln_mediana_sitio=round(p_ln, 2), piso_fator=round(float(np.exp(p_ln)), 2)))
PISO = pd.DataFrame(piso); PISO.to_csv(AQ / 'tabelas/piso_ruido.csv', index=False)
print('PISO DE RUÍDO\n', PISO.to_string(index=False))

# 1 e 2. erro relativo, nível × variação, peso igual por bioma
rows = []
for esq in ['sitio', 'celula_1grau', 'grupo_150km']:
    d = D[D.esquema == esq]
    for c in CANDS:
        s = por_sitio(d, c)
        por_b = {b: resumo(s[s.bioma == b]) for b in BIOMAS}
        val = [b for b in BIOMAS if por_b[b]['n_sitios'] >= 2]
        tot = float(np.sqrt(np.mean([por_b[b]['rmse_ln'] ** 2 for b in val])))
        rows.append(dict(esquema=esq, candidato=c, bioma='Total (peso igual, biomas com ≥2 sítios)', n_sitios=sum(por_b[b]['n_sitios'] for b in val),
                         rmse_ln=tot, fator_tipico=np.exp(tot), **{k: v for k, v in resumo(s[s.bioma.isin(val)]).items() if k in ('vies_rel_%', 'spearman_sitios')}))
        rows.append(dict(esquema=esq, candidato=c, bioma='Total (peso por sítio)', **resumo(s)))
        for b in BIOMAS: rows.append(dict(esquema=esq, candidato=c, bioma=b, **por_b[b]))
R = pd.DataFrame(rows).round({'rmse_ln': 3, 'fator_tipico': 2, 'vies_rel_%': 0, 'spearman_sitios': 2})
R.to_csv(AQ / 'tabelas/validacao_relativa.csv', index=False)
g = R[R.esquema == 'grupo_150km']
print('\nFATOR TÍPICO DE ERRO (grupo 150 km) — 1,5 = erra 50% para mais ou para menos')
print(g.pivot(index='candidato', columns='bioma', values='fator_tipico').reindex(CANDS).to_string())
print('\nVIÉS RELATIVO % (grupo 150 km)')
print(g.pivot(index='candidato', columns='bioma', values='vies_rel_%').reindex(CANDS).to_string())
print('\nSPEARMAN ENTRE SÍTIOS (grupo 150 km; só com ≥4 sítios)')
print(g.pivot(index='candidato', columns='bioma', values='spearman_sitios').reindex(CANDS)[['Total (peso por sítio)', 'Amazônia', 'Caatinga', 'Cerrado']].to_string())

# 3. mesmos pontos: onde cada asset tem valor
A = pd.read_csv(HB / 'privado/assets_campo.csv')
d = D[D.esquema == 'grupo_150km'].merge(A, on=['lat', 'lon', 'ano'], how='inner')
d['GPP do LAPIG'] = d.c_gpp_lapig / 0.47 * 1000
if 'c_v1_asset' in d: d['v1 exportada'] = d.c_v1_asset / 0.47 * 1000
if 'c_equipe' in d: d['produto espectral das equipes'] = d.c_equipe / 0.5 * 1000
rows = []
for asset in ['GPP do LAPIG', 'v1 exportada', 'produto espectral das equipes']:
    if asset not in d: continue
    sub = d[d[asset] > 0]
    for c in [asset] + CANDS[:5]:
        s = por_sitio(sub, c)
        rows.append(dict(subconjunto=f'pontos com {asset}', candidato=c, n_medicoes=int((sub[c] > 0).sum()),
                         biomas=', '.join(sorted(s.bioma.unique())), **resumo(s)))
MP = pd.DataFrame(rows).round({'rmse_ln': 3, 'fator_tipico': 2, 'vies_rel_%': 0, 'spearman_sitios': 2})
MP.to_csv(AQ / 'tabelas/validacao_mesmos_pontos.csv', index=False)
print('\nMESMOS PONTOS\n', MP[['subconjunto', 'candidato', 'n_sitios', 'fator_tipico', 'vies_rel_%', 'biomas']].to_string(index=False))
