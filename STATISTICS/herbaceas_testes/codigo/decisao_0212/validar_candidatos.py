"""Validação de campo de todos os candidatos das herbáceas (decisão de 02/12), no mesmo protocolo.

Esquemas de validação: deixando de fora o sítio (45), a célula de 1° (22) e grupos de sítios a até 150 km (18).
Biomassa aérea em pé (viva + morta), kg/ha; RMSE e viés pela mediana de cada sítio.
Candidatos ajustados (refeitos sem o grupo de teste):
  v0_0-mediana_bioma · v0_2-eliana_recal · v0_3-regional · v0_4-eliana_brasil (seleção refeita no treino) ·
  v0_5-tsf_hierarquico (nível do bioma + curva do tempo após fogo + Solo na seca + clima) · RF de quantis (comparação).
Candidatos fixos (não usam os dados de campo): v0_1-eliana (equação original) e os assets prontos nos pontos de 2013–2025:
  GPP do LAPIG, v1 exportada e produtos espectrais das equipes. Carbono → biomassa: ÷ 0,47 (v1, GPP) ou ÷ 0,5 (equipes).
Saídas: tabelas/validacao_<esquema>.csv, tabelas/validacao_assets.csv (agregados; base Fogo FAPESP só em agregados).
"""
import sys
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression, Ridge
from scipy.cluster.hierarchy import fcluster, linkage
AQ = Path(__file__).resolve().parent; HB = AQ.parent
sys.path.insert(0, str(HB / 'modelo_regional')); import feicoes
(AQ / 'tabelas').mkdir(exist_ok=True)
P, ESPEC, CLIMA = feicoes.montar()
P['tsf_f'] = P.tsf.where(P.tsf > 0)
P['cens'] = P.tsf_f.isna().astype(float)
P['ln_tsf'] = np.log(P.tsf_f.fillna((P.ano - 1985).clip(lower=1)).clip(lower=0.5))
y = P.bio_kg_ha.values; ly = np.log(y); g = P.sitio_id.values; bio = P.bioma.values
BR = sorted(set(bio)); D = np.column_stack([(bio == b).astype(float) for b in BR[1:]])
S = pd.DataFrame({'lat': P.lat, 'lon': P.lon, 'g': g}).groupby('g').median()


def km(a, b):
    a, b = np.radians(a), np.radians(b)
    h = np.sin((a[:, None, 0] - b[None, :, 0]) / 2) ** 2 + np.cos(a[:, None, 0]) * np.cos(b[None, :, 0]) * np.sin((a[:, None, 1] - b[None, :, 1]) / 2) ** 2
    return 6371 * 2 * np.arcsin(np.sqrt(np.clip(h, 0, 1)))


DS = km(S[['lat', 'lon']].values, S[['lat', 'lon']].values)
cl = fcluster(linkage(DS[np.triu_indices(len(S), 1)], 'single'), 150, 'distance')
GRUPOS = {'sitio': dict(zip(S.index, S.index)),
          'celula_1grau': {s: f"{int(np.floor(r.lat))}:{int(np.floor(r.lon))}" for s, r in S.iterrows()},
          'grupo_150km': dict(zip(S.index, cl.astype(str)))}
ELI = P[['red_est', 'swir1_est', 'swir2_est']].values
XS = P[ESPEC].values; XA = P[ESPEC + CLIMA].values
X5 = np.column_stack([D, P[['ln_tsf', 'cens', 'soil_seca', 'chuva_clim', 'def_clim']].values])


def eliana_original(red, sw1, sw2):
    c = 5.8195 + 26.1616 * red + 21.6240 * sw1 - 48.9521 * sw2
    return np.minimum(np.exp(np.clip(c, np.log(10), np.log(4500))), 3000)


def ols(X, tr, te):
    A = np.column_stack([np.ones(tr.sum()), X[tr]]); b = np.linalg.lstsq(A, ly[tr], rcond=None)[0]
    return np.exp(np.column_stack([np.ones(te.sum()), X[te]]) @ b) * np.mean(np.exp(ly[tr] - A @ b))


def rm_site(p, m):
    d = pd.DataFrame({'g': g[m], 'y': y[m], 'p': p[m]}).groupby('g').median()
    return float(np.sqrt(np.mean((d.p - d.y) ** 2)))


def selecao(tr, kmax=4):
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


def regional(tr, te, lam=0.1):
    """v0_3: Cerrado = mediana por classe dos sítios do Cerrado; Pampa = Eliana original; demais = hierárquico."""
    p = np.full(te.sum(), np.nan); Xn = np.column_stack([ELI, D])
    mn = LinearRegression().fit(Xn[tr], ly[tr])
    for b in np.unique(bio[te]):
        m_te = bio[te] == b
        if b == 'Pampa':
            p[m_te] = eliana_original(*ELI[te][m_te].T); continue
        if b == 'Cerrado':
            T = P[tr & (bio == b)]
            med = T.groupby(['classe', 'sitio_id']).bio_kg_ha.median().groupby('classe').median()
            geral = T.groupby('sitio_id').bio_kg_ha.median().median()
            p[m_te] = P[te][m_te].classe.map(med).fillna(geral).values; continue
        R = tr & (bio == b)
        base = mn.predict(Xn[te][m_te])
        if R.sum() == 0: p[m_te] = np.exp(base); continue
        mu = ELI[R].mean(0); res = ly[R] - mn.predict(Xn[R])
        md = Ridge(alpha=lam).fit(ELI[R] - mu, res)
        fit = mn.predict(Xn[R]) + md.predict(ELI[R] - mu)
        p[m_te] = np.exp(base + md.predict(ELI[te][m_te] - mu)) * np.mean(np.exp(ly[R] - fit))
    return p


def floresta(tr, te):
    rf = RandomForestRegressor(400, min_samples_leaf=5, max_features=0.33, random_state=0, n_jobs=-1).fit(XA[tr], ly[tr])
    return np.exp(rf.predict(XA[te])) * np.mean(np.exp(ly[tr] - rf.oob_prediction_)) if False else np.exp(rf.predict(XA[te]))


def metricas(pr, nome_esq):
    rows = []
    for n, p in pr.items():
        for b in ['Total'] + BR:
            m = (np.ones(len(y), bool) if b == 'Total' else bio == b) & ~np.isnan(p)
            if not m.any(): continue
            d = pd.DataFrame({'g': g[m], 'y': y[m], 'p': p[m]}).groupby('g').median()
            rows.append(dict(esquema=nome_esq, candidato=n, bioma=b, rmse_sitio=round(float(np.sqrt(np.mean((d.p - d.y) ** 2)))),
                             vies_sitio=round(float((d.p - d.y).mean())), n_sitios=len(d), n_medicoes=int(m.sum()),
                             rmse_rel=round(float(np.sqrt(np.mean((d.p - d.y) ** 2)) / d.y.mean()), 2)))
    return rows


TODAS, PRED = [], []
for esq, mapa in GRUPOS.items():
    grp = np.array([mapa[s] for s in g])
    pr = {k: np.full(len(y), np.nan) for k in ['v0_0-mediana_bioma', 'v0_2-eliana_recal', 'v0_3-regional', 'v0_4-eliana_brasil',
                                                'v0_5-tsf_hierarquico', 'RF de quantis (comparação)']}
    pr['v0_1-eliana'] = eliana_original(*ELI.T)
    for k in np.unique(grp):
        te = grp == k; tr = ~te
        for b in np.unique(bio[te]):
            m = tr & (bio == b); m = m if m.any() else tr
            pr['v0_0-mediana_bioma'][te & (bio == b)] = pd.Series(y[m]).groupby(g[m]).median().median()
        pr['v0_2-eliana_recal'][te] = ols(np.column_stack([ELI, D]), tr, te)
        pr['v0_3-regional'][te] = regional(tr, te)
        pr['v0_4-eliana_brasil'][te] = ols(XS[:, selecao(tr)], tr, te)
        pr['v0_5-tsf_hierarquico'][te] = ols(X5, tr, te)
        pr['RF de quantis (comparação)'][te] = floresta(tr, te)
    TODAS += metricas(pr, esq)
    PRED.append(pd.DataFrame({'esquema': esq, 'sitio_id': g, 'bioma': bio, 'lat': P.lat, 'lon': P.lon, 'ano': P.ano, 'y': y, **pr}))
    print(esq, 'feito', flush=True)
pd.concat(PRED).to_csv(HB / 'privado/pred_validacao.csv', index=False)   # por ponto: só em privado/ (base Fogo FAPESP)
T = pd.DataFrame(TODAS); T.to_csv(AQ / 'tabelas/validacao_todos_esquemas.csv', index=False)
piv = T[T.esquema == 'grupo_150km'].pivot(index='candidato', columns='bioma', values='rmse_sitio')
print(piv.to_string())

# ---- assets prontos, nos pontos de 2013–2025 (sem ajuste; comparados com v0_0 e v0_1 no mesmo subconjunto) ----
A = pd.read_csv(HB / 'privado/assets_campo.csv')
Q = P.merge(A, on=['lat', 'lon', 'ano'], how='inner')
cands = {'GPP do LAPIG': Q.c_gpp_lapig / 0.47 * 1000, 'v1 exportada (Eliana)': Q.get('c_v1_asset', np.nan) / 0.47 * 1000,
         'produto espectral das equipes': Q.get('c_equipe', np.nan) / 0.5 * 1000, 'v0_1-eliana (nos mesmos pontos)': pd.Series(eliana_original(Q.red_est, Q.swir1_est, Q.swir2_est))}
rows = []
for n, p in cands.items():
    for b in ['Total'] + sorted(Q.bioma.unique()):
        m = (Q.bioma == b if b != 'Total' else pd.Series(True, index=Q.index)) & p.notna() & (p > 0)
        if not m.any(): continue
        d = pd.DataFrame({'g': Q.sitio_id[m], 'y': Q.bio_kg_ha[m], 'p': p[m]}).groupby('g').median()
        rows.append(dict(candidato=n, bioma=b, rmse_sitio=round(float(np.sqrt(np.mean((d.p - d.y) ** 2)))), vies_sitio=round(float((d.p - d.y).mean())),
                         n_sitios=len(d), n_medicoes=int(m.sum()), previsto_mediano=round(float(d.p.median())), campo_mediano=round(float(d.y.median()))))
VA = pd.DataFrame(rows); VA.to_csv(AQ / 'tabelas/validacao_assets.csv', index=False); print(VA.to_string())
