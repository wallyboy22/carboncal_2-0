"""BAP herbáceo v1, pastagem LAPIG v3 e predição do GT Caatinga contra o campo, nos mesmos sítios e anos, ao lado da v0_0 e da v0_2.
Mesmas métricas de validar_justo.py (mediana por sítio, erro em ln, fator típico = exp(RMSE_ln), viés relativo).
Lê ../privado/pred_validacao.csv e ../privado/assets_campo_bap_lapig.csv (de extrair_bap_lapig.py).
Saída: tabelas/validacao_bap_lapig.csv (agregados; sítios só por bioma, sem coordenada)."""
from pathlib import Path
import numpy as np, pandas as pd
AQ = Path(__file__).resolve().parent; HB = AQ.parent
D = pd.read_csv(HB / 'privado/pred_validacao.csv'); A = pd.read_csv(HB / 'privado/assets_campo_bap_lapig.csv')
G = pd.read_csv(HB / 'privado/assets_campo_caatinga_gt.csv')[['lat', 'lon', 'ano', 'c_caat_gt']]   # de extrair_caatinga_gt.py
d = D[D.esquema == 'grupo_150km'].merge(A, on=['lat', 'lon', 'ano']).merge(G, on=['lat', 'lon', 'ano'], how='left')
d['GT Caatinga (IFN px30)'] = d.c_caat_gt / 0.47 * 1000
d['BAP herbáceo v1'] = d.c_bap_herb / 0.47 * 1000          # t C/ha -> kg/ha de biomassa
d['LAPIG v3 pastagem'] = d.c_lapig_v3 / 0.43 * 1000        # fração de carbono do próprio LAPIG
rows = []
for asset in ['BAP herbáceo v1', 'LAPIG v3 pastagem', 'GT Caatinga (IFN px30)']:
    sub = d[d[asset] > 0]
    for c in [asset, 'v0_0-mediana_bioma', 'v0_2-eliana_recal']:
        s = sub[sub[c] > 0].groupby('sitio_id').agg(y=('y', 'median'), p=(c, 'median'), bioma=('bioma', 'first'))
        e = np.log(s.p) - np.log(s.y); r = float(np.sqrt(np.mean(e ** 2)))
        rows.append(dict(subconjunto=f'pontos com {asset}', candidato=c, biomas=', '.join(f'{b} {n}' for b, n in s.bioma.value_counts().items()),
                         n_sitios=len(s), n_medicoes=int((sub[c] > 0).sum()), fator_tipico=round(np.exp(r), 2),
                         vies_rel_pct=round((np.exp(e.mean()) - 1) * 100), campo_mediana_kg_ha=round(s.y.median()), modelo_mediana_kg_ha=round(s.p.median())))
T = pd.DataFrame(rows); T.to_csv(AQ / 'tabelas/validacao_bap_lapig.csv', index=False)
print(T.to_string(index=False))
