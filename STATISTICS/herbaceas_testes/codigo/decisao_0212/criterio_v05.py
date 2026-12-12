"""Critério fixado antes de rodar (30/11) para um candidato novo (v0_5 tempo desde o fogo, RF de quantis, v0_6 embeddings)
ganhar número e entrar na tabela de decisão — só se for CLARAMENTE melhor que v0_0-mediana_bioma:
  1. validação com grupos espaciais de fora (grupos de sítios a até 150 km): RMSE total por sítio ≥ 10% menor;
  2. IC90 do ganho por reamostragem de sítios (2.000 vezes) sem incluir zero;
  3. nenhum bioma com viés pior que o da v0_0 em mais de 0,5 t C/ha (= 0,5/0,47 t/ha de biomassa).
Saída: tabelas/criterio_v05.csv"""
import sys
from pathlib import Path
import numpy as np, pandas as pd
AQ = Path(__file__).resolve().parent
sys.argv = [sys.argv[0]]
import importlib.util
spec = importlib.util.spec_from_file_location('vc', AQ / 'validar_candidatos.py')
src = (AQ / 'validar_candidatos.py').read_text(encoding='utf-8').split('TODAS = []')[0]   # só definições e dados
ns = {'__file__': str(AQ / 'validar_candidatos.py'), '__name__': 'vc'}; exec(compile(src, 'validar_candidatos.py', 'exec'), ns)
g, y, bio, GRUPOS, P = ns['g'], ns['y'], ns['bio'], ns['GRUPOS'], ns['P']
grp = np.array([GRUPOS['grupo_150km'][s] for s in g])
pr = {k: np.full(len(y), np.nan) for k in ['v0_0-mediana_bioma', 'v0_5-tsf_hierarquico', 'RF de quantis']}
for k in np.unique(grp):
    te = grp == k; tr = ~te
    for b in np.unique(bio[te]):
        m = tr & (bio == b); m = m if m.any() else tr
        pr['v0_0-mediana_bioma'][te & (bio == b)] = pd.Series(y[m]).groupby(g[m]).median().median()
    pr['v0_5-tsf_hierarquico'][te] = ns['ols'](ns['X5'], tr, te)
    pr['RF de quantis'][te] = ns['floresta'](tr, te)
sitio = lambda p: pd.DataFrame({'g': g, 'y': y, 'p': p, 'b': bio}).groupby('g').agg(y=('y', 'median'), p=('p', 'median'), b=('b', 'first'))
d0 = sitio(pr['v0_0-mediana_bioma']); rng = np.random.default_rng(0); rows = []
for n in ['v0_5-tsf_hierarquico', 'RF de quantis']:
    dn = sitio(pr[n]); r0 = np.sqrt(np.mean((d0.p - d0.y) ** 2)); rn = np.sqrt(np.mean((dn.p - dn.y) ** 2))
    bs = []
    for _ in range(2000):
        k = rng.choice(d0.index, len(d0))
        bs.append(np.sqrt(np.mean((dn.p[k] - dn.y[k]) ** 2)) / np.sqrt(np.mean((d0.p[k] - d0.y[k]) ** 2)) - 1)
    lo, hi = np.quantile(bs, [.05, .95])
    vies = {b: (abs((dn.p - dn.y)[dn.b == b].mean()) - abs((d0.p - d0.y)[d0.b == b].mean())) * 0.47 / 1000 for b in sorted(set(bio))}
    pior = max(vies, key=vies.get)
    c1, c2, c3 = rn / r0 - 1 <= -0.10, hi < 0, vies[pior] <= 0.5
    rows.append(dict(candidato=n, rmse=round(rn), rmse_v0_0=round(r0), ganho=round(rn / r0 - 1, 3), ic90=f'{lo:+.2f} a {hi:+.2f}',
                     pior_vies_bioma=pior, pior_vies_a_mais_tC_ha=round(vies[pior], 2),
                     c1_10pct=c1, c2_ic90_sem_zero=c2, c3_vies=c3, passa=c1 and c2 and c3))
T = pd.DataFrame(rows); T.to_csv(AQ / 'tabelas/criterio_v05.csv', index=False); print(T.to_string())
