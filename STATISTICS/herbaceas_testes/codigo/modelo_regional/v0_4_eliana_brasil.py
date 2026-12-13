"""v0_4-eliana_brasil: uma equação única para o Brasil, forma ln da Eliana, SEM termo de bioma.
Candidatos (compostos que dá para mapear: média da estação 'est', mediana da seca 'seca', mínimo do NBR 'minnbr'):
6 bandas, NDVI, NBR, NDTI, SWIR1/SWIR2 e frações com sombra (GV Souza, NPV capim seco e Solo local do Cerrado, iguais
para todo o Brasil; soma ≤ 1 e sombra = resto). Seleção para frente por LOSO (sítio de fora), MQO, até 6 variáveis.
O erro do modelo escolhido é estimado com LOSO ANINHADO (a seleção é refeita sem o sítio de teste), para não ser otimista.
Fator de Duan. Compara RMSE e viés por bioma com v0_0-mediana_bioma e v0_2-eliana_recal. Saída: ../privado/v0_4.json"""
import sys, json
from pathlib import Path
import numpy as np, pandas as pd
AQ = Path(__file__).resolve().parent; HB = AQ.parent; NC = HB.parent / 'npv_capim_seco'
sys.path.insert(0, str(NC)); import sma
P = pd.read_csv(NC / 'privado/pontos_seca.csv')
P = P[P.bio_kg_ha.gt(0) & P.red_est.notna() & P.bioma.ne('fora do Brasil')].reset_index(drop=True)
P['sitio_id'] = np.where(P.base == 'fogo_fapesp', 'FF:' + P.sitio.astype(str),
                         P.fonte.astype(str) + ':' + (P.lat / 0.1).round().astype(int).astype(str) + ':' + (P.lon / 0.1).round().astype(int).astype(str))
B = pd.read_csv(NC / 'tabelas/bundles.csv')
rep = lambda cl: B[(B.classe == cl) & (B.bioma == 'Cerrado')].iloc[0][['rep_' + b for b in sma.NB]].values.astype(float)
E = np.array([sma.SOUZA['GV'], rep('NPV'), rep('Soil')])
CAND = []
for c in ['est', 'seca', 'minnbr']:
    X = P[[f'{b}_{c}' for b in sma.NB]].values.astype(float)
    for b in sma.NB: CAND.append(f'{b}_{c}')
    I = sma.indices(X)
    for k in ['ndvi', 'nbr', 'ndti', 's1s2']: P[f'{k}_{c}'] = I[k].values; CAND.append(f'{k}_{c}')
    F, sh, r = sma.unmix(np.nan_to_num(X, nan=np.nanmedian(X, 0)), E, 'restrita')
    for j, k in enumerate(['gv', 'npv', 'soil']): P[f'{k}_{c}'] = F[:, j]; CAND.append(f'{k}_{c}')
    P[f'sombra_{c}'] = sh; CAND.append(f'sombra_{c}')
for c in CAND: P[c] = P[c].replace([np.inf, -np.inf], np.nan).fillna(P[c].median())
y = P.bio_kg_ha.values; ly = np.log(y); g = P.sitio_id.values; bio = P.bioma.values
S = np.unique(g); IDX = {s: np.where(g == s)[0] for s in S}
XA = P[CAND].values

def ajusta(cols, tr):
    A = np.column_stack([np.ones(tr.sum()), XA[tr][:, cols]]); b = np.linalg.lstsq(A, ly[tr], rcond=None)[0]
    return b, np.mean(np.exp(ly[tr] - A @ b))
def prev(b, sm, cols, te): return np.exp(np.column_stack([np.ones(te.sum()), XA[te][:, cols]]) @ b) * sm
def rmse_sitio(p, m):
    d = pd.DataFrame({'g': g[m], 'y': y[m], 'p': p[m]}).groupby('g').median(); return float(np.sqrt(np.mean((d.p - d.y) ** 2)))
def loso(cols, dentro):
    p = np.full(len(y), np.nan)
    for s in np.unique(g[dentro]):
        te = (g == s) & dentro; tr = dentro & ~te
        b, sm = ajusta(cols, tr); p[te] = prev(b, sm, cols, te)
    return p
def seleciona(dentro, kmax=6):
    sel, hist = [], []
    best = np.inf
    while len(sel) < kmax:
        cand = [(rmse_sitio(loso(sel + [j], dentro), dentro), j) for j in range(len(CAND)) if j not in sel]
        r, j = min(cand)
        if r >= best * 0.99: break        # para quando o ganho é < 1%
        best = r; sel.append(j); hist.append((CAND[j], round(r)))
    return sel, hist
tudo = np.ones(len(y), bool)
sel, hist = seleciona(tudo)
print('seleção com todos os sítios (otimista):', hist, flush=True)
# LOSO aninhado: para cada sítio de fora, refaz a seleção nos outros
pn = np.full(len(y), np.nan); escolhas = {}
for i, s in enumerate(S):
    te = g == s; tr = ~te
    si, _ = seleciona(tr); b, sm = ajusta(si, tr); pn[te] = prev(b, sm, si, te)
    escolhas[s] = [CAND[j] for j in si]
    if i % 9 == 0: print(f'  aninhado {i + 1}/{len(S)}', flush=True)
# referências
def const_bioma():
    p = np.full(len(y), np.nan)
    for s in S:
        te = g == s; tr = ~te
        for b in np.unique(bio[te]):
            m = tr & (bio == b); m = m if m.any() else tr
            p[te & (bio == b)] = pd.Series(y[m]).groupby(g[m]).median().median()
    return p
BR = sorted(set(bio)); D = np.column_stack([(bio == b).astype(float) for b in BR[1:]])
def eliana_bioma():
    p = np.full(len(y), np.nan); X0 = np.column_stack([P[['red_est', 'swir1_est', 'swir2_est']].values, D])
    for s in S:
        te = g == s; tr = ~te; A = np.column_stack([np.ones(tr.sum()), X0[tr]]); b = np.linalg.lstsq(A, ly[tr], rcond=None)[0]
        p[te] = np.exp(np.column_stack([np.ones(te.sum()), X0[te]]) @ b) * np.mean(np.exp(ly[tr] - A @ b))
    return p
MOD = {'v0_0-mediana_bioma': const_bioma(), 'v0_2-eliana_recal': eliana_bioma(),
       'v0_4 só bandas da Eliana, sem bioma': loso([CAND.index(c) for c in ['red_est', 'swir1_est', 'swir2_est']], tudo),
       'v0_4 seleção (otimista)': loso(sel, tudo), 'v0_4 seleção (LOSO aninhado)': pn}
res = {}
for n, p in MOD.items():
    res[n] = {}
    for b in ['Total'] + BR:
        m = tudo if b == 'Total' else bio == b
        d = pd.DataFrame({'g': g[m], 'y': y[m], 'p': p[m]}).groupby('g').median()
        res[n][b] = {'rmse_sitio': float(np.sqrt(np.mean((d.p - d.y) ** 2))), 'vies_sitio': float((d.p - d.y).mean()),
                     'n_sitios': int(len(d)), 'n_medicoes': int(m.sum())}
print(f"\n{'RMSE por sítio / viés (kg/ha)':38s}" + ''.join(f'{b[:9]:>16s}' for b in ['Total'] + BR))
print(f"{'sítios (medições)':38s}" + ''.join(f"{str(res['v0_0-mediana_bioma'][b]['n_sitios']) + ' (' + str(res['v0_0-mediana_bioma'][b]['n_medicoes']) + ')':>16s}" for b in ['Total'] + BR))
for n, r in res.items():
    print(f'{n:38s}' + ''.join(f"{r[b]['rmse_sitio']:8.0f}{r[b]['vies_sitio']:+8.0f}" for b in ['Total'] + BR))
from collections import Counter
freq = Counter(c for v in escolhas.values() for c in v)
print('\nfrequência das variáveis nas 45 seleções aninhadas:', freq.most_common(12))
b, sm = ajusta(sel, tudo); coef = dict(zip(['a0'] + [CAND[j] for j in sel], [round(float(v), 4) for v in b])); coef['duan'] = round(float(sm), 4)
print('coeficientes finais (todos os dados):', coef)
json.dump({'selecao': hist, 'coef': coef, 'endmembers': {'GV': 'Souza', 'NPV': 'capim seco Cerrado (rep. grupo 3)', 'Soil': 'local Cerrado'},
           'resultados': res, 'frequencia_aninhada': freq.most_common()}, open(HB / 'privado/v0_4.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
