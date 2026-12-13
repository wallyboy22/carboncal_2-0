"""Coeficientes da v2 experimental: forma da Eliana ln(bio)=a_bioma + b·red + c·swir1 + d·swir2 (média da estação),
MQO com intercepto por bioma, em todos os dados de campo (30/11: 599 medições, 52 sítios; antes 543 em 45). Correção de smearing no intercepto.
Saída: ../coeficientes_v2.json (sem pontos; só coeficientes e faixas agregadas)."""
import json
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.linear_model import LinearRegression
HB = Path(__file__).resolve().parent.parent
P = pd.read_csv(HB / 'privado/fracoes_pontos.csv')
P = P[P.bio_kg_ha.gt(0) & P.red_est.notna() & P.bioma.ne('fora do Brasil')].reset_index(drop=True)
ELI = ['red_est', 'swir1_est', 'swir2_est']
B = sorted(P.bioma.unique()); ref = 'Cerrado'
D = pd.get_dummies(P.bioma).astype(float)[[b for b in B if b != ref]]
X = pd.concat([P[ELI], D], axis=1); ly = np.log(P.bio_kg_ha)
m = LinearRegression().fit(X, ly)
res = ly - m.predict(X); sm = float(np.mean(np.exp(res)))
coef = dict(zip(X.columns, m.coef_))
conj = {}
for b in B:
    a0 = m.intercept_ + coef.get(b, 0.0) + np.log(sm)
    conj['eliana_rec_' + b] = {'a0': round(float(a0), 4), 'red': round(float(coef['red_est']), 4),
                              'swir1': round(float(coef['swir1_est']), 4), 'swir2': round(float(coef['swir2_est']), 4)}
q = P.groupby('bioma').bio_kg_ha.quantile([.02, .5, .98]).unstack().round(0)
print('smearing', round(sm, 3)); print(json.dumps(conj, ensure_ascii=False, indent=1)); print(q)
print('faixa total p1/p99', P.bio_kg_ha.quantile([.01, .99]).round(0).tolist())
for b in B:
    s = P[P.bioma == b]; c = conj['eliana_rec_' + b]
    p = np.exp(c['a0'] + c['red'] * s.red_est + c['swir1'] * s.swir1_est + c['swir2'] * s.swir2_est)
    print(f"{b:15s} n={len(s):3d} mediana campo {s.bio_kg_ha.median():6.0f} previsto {p.median():6.0f} p2-p98 prev {p.quantile(.02):6.0f}-{p.quantile(.98):6.0f}")
out = {'versao': 'eliana_recalibrada_bioma_v2exp', 'forma': 'ln_linear',
       'fonte': f'Forma de Fonseca (Eliana, UFRGS) recalibrada por MQO com intercepto por bioma em {len(P)} medições de campo '
                '(bibliografia aberta + base Fogo FAPESP, Alessandra Fidelis, Unesp, dado inédito, uso autorizado); '
                'smearing de Duan no intercepto; covariáveis = média da estação das bandas Landsat harmonizadas',
       'smearing': round(sm, 4), 'conjuntos': {**conj, 'fonseca_pampa': {'a0': 5.8195, 'red': 26.1616, 'swir1': 21.6240, 'swir2': -48.9521}},
       'por_bioma': {b: ('fonseca_pampa' if b == 'Pampa' else 'eliana_rec_' + b) for b in B}}
json.dump(out, open(HB / 'coeficientes_v2.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
