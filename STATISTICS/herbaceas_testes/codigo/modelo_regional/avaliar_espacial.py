"""Validação por grupos espaciais (sítio, célula de 1°, agrupamento de sítios a até 150 km) para v0_0, v0_2, v0_4 e
v0_5 (Random Forest de quantis, Meinshausen 2006, em ln), com importância das variáveis e intervalo 10–90%.
Distância, sem lat/lon como preditor:
 (a) espalhar o resíduo dos sítios de treino (OOB da floresta, em ln) por IDW com decaimento exponencial e pepita 1,
     que faz o efeito sumir longe dos sítios; alcances de 50, 150 e 300 km;
 (b) distância ao sítio de treino mais próximo como camada de confiança (erro por faixa de distância).
Saída: ../privado/avaliacao_espacial.json (agregados)."""
import json
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.ensemble import RandomForestRegressor
from scipy.cluster.hierarchy import fcluster, linkage
import feicoes
HB = Path(__file__).resolve().parent.parent
P, ESPEC, CLIMA = feicoes.montar()
y = P.bio_kg_ha.values; ly = np.log(y); g = P.sitio_id.values; bio = P.bioma.values
S = pd.DataFrame({'lat': P.lat, 'lon': P.lon, 'g': g}).groupby('g').median()


def km(a, b):
    a, b = np.radians(a), np.radians(b)
    dlat = a[:, None, 0] - b[None, :, 0]; dlon = a[:, None, 1] - b[None, :, 1]
    h = np.sin(dlat / 2) ** 2 + np.cos(a[:, None, 0]) * np.cos(b[None, :, 0]) * np.sin(dlon / 2) ** 2
    return 6371 * 2 * np.arcsin(np.sqrt(np.clip(h, 0, 1)))


DS = km(S[['lat', 'lon']].values, S[['lat', 'lon']].values)
cl = fcluster(linkage(DS[np.triu_indices(len(S), 1)], 'single'), 150, 'distance')
GRUPOS = {'sítio': dict(zip(S.index, S.index)),
          'célula 1°': {s: f"{int(np.floor(r.lat))}:{int(np.floor(r.lon))}" for s, r in S.iterrows()},
          'agrupamento 150 km': dict(zip(S.index, cl.astype(str)))}
BR = sorted(set(bio)); D = np.column_stack([(bio == b).astype(float) for b in BR[1:]])
XS = P[ESPEC].values; XA = P[ESPEC + CLIMA].values
XE = np.column_stack([P[['red_est', 'swir1_est', 'swir2_est']].values, D])


def ols(X, tr, te):
    A = np.column_stack([np.ones(tr.sum()), X[tr]]); b = np.linalg.lstsq(A, ly[tr], rcond=None)[0]
    return np.exp(np.column_stack([np.ones(te.sum()), X[te]]) @ b) * np.mean(np.exp(ly[tr] - A @ b))


def rm_site(p, m):
    d = pd.DataFrame({'g': g[m], 'y': y[m], 'p': p[m]}).groupby('g').median()
    return float(np.sqrt(np.mean((d.p - d.y) ** 2)))


def selecao(tr, kmax=4):
    """Seleção para frente da v0_4 por LOSO só dentro do treino."""
    sel, best = [], np.inf; sites = np.unique(g[tr])
    while len(sel) < kmax:
        res = []
        for j in range(XS.shape[1]):
            if j in sel: continue
            p = np.full(len(y), np.nan)
            for s in sites:
                te = g == s; p[te] = ols(XS[:, sel + [j]], tr & ~te, te)
            res.append((rm_site(p, tr), j))
        r, j = min(res)
        if r >= best * 0.99: break
        best = r; sel.append(j)
    return sel


def floresta(X, yy, seed=0, oob=False):
    return RandomForestRegressor(400, min_samples_leaf=5, max_features=0.33, random_state=seed, n_jobs=-1, oob_score=oob).fit(X, yy)


def quantis(rf, Xtr, ytr, Xte, qs=(0.1, 0.5, 0.9)):
    Ltr = rf.apply(Xtr); Lte = rf.apply(Xte); W = np.zeros((len(Xte), len(Xtr)))
    for t in range(Ltr.shape[1]):
        same = Lte[:, t][:, None] == Ltr[:, t][None, :]
        W += same / np.maximum(same.sum(1, keepdims=True), 1)
    W /= Ltr.shape[1]; o = np.argsort(ytr); cw = np.cumsum(W[:, o], 1)
    return {q: ytr[o][np.minimum((cw < q).sum(1), len(o) - 1)] for q in qs}


out = {}
for esquema, mapa in GRUPOS.items():
    grp = np.array([mapa[s] for s in g]); G = np.unique(grp)
    pr = {k: np.full(len(y), np.nan) for k in ['v0_0-mediana_bioma', 'v0_2-eliana_recal', 'v0_4-eliana_brasil', 'v0_5-rf_quantis']}
    q10, q90, dist = (np.full(len(y), np.nan) for _ in range(3))
    idw = {r: np.full(len(y), np.nan) for r in (50, 150, 300)}
    for k in G:
        te = grp == k; tr = ~te
        for b in np.unique(bio[te]):
            m = tr & (bio == b); m = m if m.any() else tr
            pr['v0_0-mediana_bioma'][te & (bio == b)] = pd.Series(y[m]).groupby(g[m]).median().median()
        pr['v0_2-eliana_recal'][te] = ols(XE, tr, te)
        pr['v0_4-eliana_brasil'][te] = ols(XS[:, selecao(tr)], tr, te)
        rf = floresta(XA[tr], ly[tr]); q = quantis(rf, XA[tr], y[tr], XA[te])
        pr['v0_5-rf_quantis'][te], q10[te], q90[te] = q[0.5], q[0.1], q[0.9]
        rf2 = floresta(XA[tr], ly[tr], seed=1, oob=True)
        rs = pd.Series(ly[tr] - rf2.oob_prediction_).groupby(g[tr]).median()
        ste_ids = np.unique(g[te])
        d = km(S.loc[ste_ids, ['lat', 'lon']].values, S.loc[rs.index, ['lat', 'lon']].values)
        for r in idw:
            w = np.exp(-d / r); corr = (w @ rs.values) / (w.sum(1) + 1.0)
            for i, s in enumerate(ste_ids):
                idw[r][g == s] = pr['v0_5-rf_quantis'][g == s] * np.exp(corr[i])
        for i, s in enumerate(ste_ids): dist[g == s] = d[i].min()
    for r in idw: pr[f'v0_5 + resíduo espalhado ({r} km)'] = idw[r]
    R = {}
    for n, p in pr.items():
        R[n] = {}
        for b in ['Total'] + BR:
            m = np.ones(len(y), bool) if b == 'Total' else bio == b
            d_ = pd.DataFrame({'g': g[m], 'y': y[m], 'p': p[m]}).groupby('g').median()
            R[n][b] = {'rmse_sitio': round(float(np.sqrt(np.mean((d_.p - d_.y) ** 2)))), 'vies': round(float((d_.p - d_.y).mean())),
                       'n_sitios': int(len(d_)), 'n_medicoes': int(m.sum())}
    e = pd.DataFrame({'g': g, 'err': np.abs(np.log(pr['v0_5-rf_quantis'] / y)), 'd': dist}).groupby('g').median()
    faixa = pd.cut(e.d, [-1, 50, 150, 400, 5000], labels=['<50 km', '50–150', '150–400', '>400'])
    conf = {'spearman_dist_erro': round(float(e.d.corr(e.err, method='spearman')), 2),
            'erro_ln_mediano': {str(k): round(float(v), 2) for k, v in e.groupby(faixa, observed=True).err.median().items()},
            'sitios': {str(k): int(v) for k, v in faixa.value_counts().items()}}
    out[esquema] = {'n_grupos': int(len(G)), 'modelos': R,
                    'q10_q90': {'cobertura': round(float(np.mean((y >= q10) & (y <= q90))), 2), 'largura_mediana_kg_ha': round(float(np.median(q90 - q10)))},
                    'distancia': conf}
    print(f'\n=== {esquema}: {len(G)} grupos ===')
    print(f"{'RMSE por sítio / viés (kg/ha)':36s}" + ''.join(f'{b[:9]:>14s}' for b in ['Total'] + BR))
    for n, r in R.items():
        print(f'{n:36s}' + ''.join(f"{r[b]['rmse_sitio']:7d}{r[b]['vies']:+7d}" for b in ['Total'] + BR))
    print('intervalo 10–90%:', out[esquema]['q10_q90'], '| distância:', conf, flush=True)

rf = floresta(XA, ly); imp = pd.Series(rf.feature_importances_, ESPEC + CLIMA).sort_values(ascending=False)
def familia(c):
    p = c.split('_')[0]
    if c in CLIMA: return 'clima'
    if p in ('gv', 'npv', 'soil', 'sombra'): return 'frações'
    if p in ('ndvi', 'nbr', 'ndti', 's1s2'): return 'índices'
    return 'bandas'
fam = imp.groupby(familia).sum()
print('\nimportância (top 12):', imp.head(12).round(3).to_dict()); print('por família:', fam.round(2).to_dict())
out['importancia'] = {'top': imp.head(20).round(4).to_dict(), 'familia': fam.round(3).to_dict()}
json.dump(out, open(HB / 'privado/avaliacao_espacial.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
