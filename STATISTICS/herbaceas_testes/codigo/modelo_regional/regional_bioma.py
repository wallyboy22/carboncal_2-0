"""v0_3-regional: modelo com coeficientes próprios por bioma (forma da Eliana, média da estação), validação deixando
um sítio do bioma de fora. Sítio = célula de 0,1° (fontes no mesmo lugar contam como um sítio só).
Uso: python regional_bioma.py Amazônia     Saída: ../privado/regional_<bioma>.json (agregados)."""
import sys, json
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.linear_model import LinearRegression, Ridge
HB = Path(__file__).resolve().parent.parent
BIOMA = sys.argv[1] if len(sys.argv) > 1 else 'Amazônia'
P = pd.read_csv(HB / 'privado/fracoes_pontos.csv')
# Roraima (Barbosa & Fearnside 2005): só combustível fino pré-queima; bandas proxy 1998/99-2002/03
rr = json.load(open(HB / 'privado/roraima_proxy.json'))
m = (P.fonte == 'AMZ_BARBOSA_FEARNSIDE2005_RR')
P = P[~m | (P.bio_kg_ha > 1000)].copy()
for b in ['red', 'swir1', 'swir2']: P.loc[P.fonte == 'AMZ_BARBOSA_FEARNSIDE2005_RR', b + '_est'] = rr[b]
P = P[P.bio_kg_ha.gt(0) & P.red_est.notna()].reset_index(drop=True)
P.loc[P.bioma == 'fora do Brasil', 'bioma'] = 'Llanos'
P['sitio'] = P.bioma + ':' + (P.lat / 0.1).round().astype(int).astype(str) + ':' + (P.lon / 0.1).round().astype(int).astype(str)
P.loc[P.base == 'fogo_fapesp', 'sitio'] = 'FF:' + P.sitio.astype(str)
ELI = ['red_est', 'swir1_est', 'swir2_est']
y = P.bio_kg_ha.values; ly = np.log(y); g = P.sitio.values; bio = P.bioma.values
alvo = bio == BIOMA
BR = [b for b in sorted(set(bio)) if b != 'Llanos']
def dummies(df): return np.column_stack([(df.bioma == b).astype(float) for b in BR[1:]])
def smear(m, X, l): return np.mean(np.exp(l - m.predict(X)))
aberto = (P.classe == 12) | (P.bioma.isin([BIOMA, 'Llanos']))   # campo aberto: classe 12 em qualquer bioma + o alvo + Llanos

def prever(nome, tr, te):
    T, E = P[tr], P[te]
    if nome == 'v0_0-mediana_bioma':
        s = T[T.bioma == BIOMA].groupby('sitio').bio_kg_ha.median()
        return np.full(te.sum(), s.median() if len(s) else T.groupby('sitio').bio_kg_ha.median().median())
    if nome == 'v0_2-eliana_recal':
        TB = T[T.bioma != 'Llanos']; X = np.column_stack([TB[ELI], dummies(TB)])
        mo = LinearRegression().fit(X, np.log(TB.bio_kg_ha)); return np.exp(mo.predict(np.column_stack([E[ELI], dummies(E)]))) * smear(mo, X, np.log(TB.bio_kg_ha))
    if nome == 'só o bioma (MQO)':
        TB = T[T.bioma == BIOMA]
        if TB.sitio.nunique() < 2: return np.full(te.sum(), np.nan)
        mo = LinearRegression().fit(TB[ELI], np.log(TB.bio_kg_ha)); return np.exp(mo.predict(E[ELI])) * smear(mo, TB[ELI], np.log(TB.bio_kg_ha))
    if nome.startswith('hierárquico'):
        lam = float(nome.split('λ=')[1].rstrip(')'))
        TB = T[T.bioma != 'Llanos']; Xn = np.column_stack([TB[ELI], dummies(TB)]); ln = np.log(TB.bio_kg_ha)
        mn = LinearRegression().fit(Xn, ln)
        R = TB.bioma == BIOMA
        if R.sum() == 0: return np.exp(mn.predict(np.column_stack([E[ELI], dummies(E)])))
        res = (ln - mn.predict(Xn))[R]; Xd = TB.loc[R, ELI].values - TB.loc[R, ELI].values.mean(0)
        md = Ridge(alpha=lam, fit_intercept=True).fit(Xd, res)   # desvio das inclinações, puxado para zero (= nacional)
        Ed = E[ELI].values - TB.loc[R, ELI].values.mean(0)
        f = mn.predict(np.column_stack([E[ELI], dummies(E)])) + md.predict(Ed)
        fit = mn.predict(Xn)[R] + md.predict(Xd)
        return np.exp(f) * np.mean(np.exp(ln[R] - fit))
    if nome == 'empréstimo: campo aberto (classe 12 + Llanos)':
        TB = T[aberto[tr]]; X = np.column_stack([TB[ELI], (TB.bioma == BIOMA).astype(float)])
        mo = LinearRegression().fit(X, np.log(TB.bio_kg_ha))
        return np.exp(mo.predict(np.column_stack([E[ELI], np.ones(len(E))]))) * smear(mo, X, np.log(TB.bio_kg_ha))
MOD = ['v0_0-mediana_bioma', 'v0_2-eliana_recal', 'só o bioma (MQO)', 'hierárquico (λ=0.01)', 'hierárquico (λ=0.1)', 'hierárquico (λ=1)',
       'empréstimo: campo aberto (classe 12 + Llanos)']
out = {}
for nome in MOD:
    p = np.full(len(y), np.nan)
    for s in np.unique(g[alvo]):
        te = g == s; p[te] = prever(nome, ~te, te)
    d = pd.DataFrame({'g': g[alvo], 'y': y[alvo], 'p': p[alvo]}).dropna().groupby('g').median()
    out[nome] = {'rmse_sitio': float(np.sqrt(np.mean((d.p - d.y) ** 2))) if len(d) else None,
                 'vies_sitio': float((d.p - d.y).mean()) if len(d) else None, 'n_sitios': int(len(d)),
                 'rmse_medicao': float(np.sqrt(np.nanmean((p[alvo] - y[alvo]) ** 2))), 'por_sitio': {k: [round(v.y), round(v.p)] for k, v in d.iterrows()}}
ns, nm = len(np.unique(g[alvo])), int(alvo.sum())
print(f'{BIOMA}: {ns} sítios, {nm} medições; doadores campo aberto: {int(aberto.sum() - alvo.sum())} medições em {P[aberto & ~alvo].sitio.nunique()} sítios')
for n, r in out.items():
    print(f"{n:48s} RMSE sítio {r['rmse_sitio'] or float('nan'):7.0f}  viés {r['vies_sitio'] or float('nan'):+7.0f}  sítios {r['n_sitios']}  RMSE medição {r['rmse_medicao']:7.0f}")
print('por sítio (observado, previsto):'); [print(' ', n, r['por_sitio']) for n, r in out.items()]
TB = P[aberto]; mo = LinearRegression().fit(np.column_stack([TB[ELI], (TB.bioma == BIOMA).astype(float)]), np.log(TB.bio_kg_ha))
print('coef empréstimo (a, red, swir1, swir2, +bioma):', round(mo.intercept_, 3), [round(v, 3) for v in mo.coef_])
json.dump({'bioma': BIOMA, 'n_sitios': ns, 'n_medicoes': nm, 'modelos': out,
           'origem_pontos': P[alvo | aberto].groupby(['bioma', 'fonte']).size().reset_index().rename(columns={0: 'n'}).to_dict('records')},
          open(HB / f'privado/regional_{BIOMA}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---------- coeficientes finais do hierárquico escolhido (todos os sítios do bioma), em unidades de refletância ----------
LAM = float(sys.argv[2]) if len(sys.argv) > 2 else 0.1
TB = P[P.bioma != 'Llanos']; Xn = np.column_stack([TB[ELI], dummies(TB)]); ln_ = np.log(TB.bio_kg_ha)
mn = LinearRegression().fit(Xn, ln_); R = (TB.bioma == BIOMA).values
mu = TB.loc[R, ELI].values.mean(0); md = Ridge(alpha=LAM).fit(TB.loc[R, ELI].values - mu, (ln_ - mn.predict(Xn))[R])
fit = mn.predict(Xn)[R] + md.predict(TB.loc[R, ELI].values - mu); sm = float(np.mean(np.exp(ln_[R] - fit)))
k = BR.index(BIOMA); a_b = mn.intercept_ + (mn.coef_[3 + k - 1] if k > 0 else 0.0)
inc = mn.coef_[:3] + md.coef_; a0 = a_b + md.intercept_ - float(md.coef_ @ mu) + np.log(sm)
c = {'a0': round(float(a0), 4), 'red': round(float(inc[0]), 4), 'swir1': round(float(inc[1]), 4), 'swir2': round(float(inc[2]), 4)}
print(f'coef final {BIOMA} (hierárquico λ={LAM}):', c, '| nacional:', [round(v, 3) for v in mn.coef_[:3]])
pa = np.exp(a0 + TB.loc[R, ELI].values @ inc); print('previsto nos pontos do bioma: mediana', round(float(np.median(pa))), 'p2–p98', np.percentile(pa, [2, 98]).round(0))
f = HB / 'coeficientes_v0_3.json'
co = json.load(open(f, encoding='utf-8')) if f.exists() else {'versao': 'v0_3-regional', 'forma': 'ln_linear', 'conjuntos': {}, 'por_bioma': {}}
antigo = co['conjuntos'].get(f'regional_{BIOMA}', {})
extra = {k: v for k, v in antigo.items() if k in ('provisorio', 'aviso')}   # avisos escritos à mão ficam
co['conjuntos'][f'regional_{BIOMA}'] = dict(c, metodo=f'hierárquico: inclinações nacionais + desvio do bioma com ridge λ={LAM}', n_sitios=ns, n_medicoes=nm, **extra)
if BIOMA not in ('Pampa', 'Cerrado'):   # Pampa = equação original da Eliana; Cerrado = mediana por classe da base Fogo FAPESP
    co['por_bioma'][BIOMA] = f'regional_{BIOMA}'
json.dump(co, open(f, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
