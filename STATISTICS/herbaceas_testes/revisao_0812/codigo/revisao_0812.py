"""Revisão de 08/12/2026: de onde vem o teto das previsões, quanto o bioma explica e até onde os resíduos se parecem.

Roda só com os pontos abertos (dados/pontos_bibliografia_aberta.csv: 502 medições, 45 sítios); a base Fogo FAPESP fica fora.
As previsões do CSV são dos modelos finais (ajustados com todos os dados), não da validação cruzada: servem para ver a forma
do previsto (teto, compressão), não para medir o erro de validação.

Saídas (pasta revisao_0812/):
  tabelas/tetos.csv          previsão máxima de cada candidato e quantas medições ficam no teto
  tabelas/compressao.csv     desvio-padrão do ln medido × ln previsto (v0_2) por bioma, na mediana do sítio
  tabelas/anova_bioma.csv    ANOVA do ln da mediana do sítio por bioma; partição entre e dentro de sítios; F aninhado do espectro
  tabelas/variograma.csv     semivariância do resíduo (ln, após o bioma) por classe de distância entre sítios
  figuras/tetos_e_variograma.png
Uso: python revisao_0812.py   (pandas, numpy, scipy, statsmodels, matplotlib)
"""
from pathlib import Path
import numpy as np, pandas as pd, statsmodels.formula.api as smf
from statsmodels.stats.diagnostic import lilliefors
from scipy import stats
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt

AQ = Path(__file__).resolve().parent.parent; HT = AQ.parent
(AQ / 'tabelas').mkdir(exist_ok=True); (AQ / 'figuras').mkdir(exist_ok=True)
d = pd.read_csv(HT / 'dados/pontos_bibliografia_aberta.csv'); d['ly'] = np.log(d.bio_t_ha)

# 1. tetos: valor máximo previsto e medições encostadas nele
rows = []
for c, nome in [('v0_1_t_ha', 'v0_1 Eliana original'), ('lapig_t_ha', 'GPP do LAPIG'), ('v0_2_t_ha', 'v0_2 Eliana recalibrada'),
                ('v0_3_t_ha', 'v0_3 regional'), ('bapm_t_ha', 'BAP herbáceo')]:
    s = d[[c, 'bioma', 'bio_t_ha']].dropna(); mx = s[c].max()
    perto = s[s[c] >= 0.97 * mx]
    rows.append(dict(candidato=nome, n_medicoes=len(s), previsto_max_t_ha=round(mx, 2), campo_max_t_ha=round(s.bio_t_ha.max(), 2),
                     medicoes_a_3pct_do_max=len(perto), biomas_no_teto='; '.join(f'{k} {v}' for k, v in perto.bioma.value_counts().items()),
                     spearman_medicoes=round(s[c].corr(s.bio_t_ha, method='spearman'), 2)))
T = pd.DataFrame(rows); T.to_csv(AQ / 'tabelas/tetos.csv', index=False); print(T.to_string(index=False))

# 2. compressão: o previsto varia menos que o campo dentro do bioma
s = d.groupby('sitio_id').agg(ly=('ly', 'median'), bioma=('bioma', 'first'), lat=('lat', 'median'), lon=('lon', 'median'),
                              p2=('v0_2_t_ha', 'median')).reset_index()
rows = []
for b, g in s.groupby('bioma'):
    rows.append(dict(bioma=b, n_sitios=len(g), dp_ln_campo=round(g.ly.std(), 2), dp_ln_v0_2=round(np.log(g.p2).std(), 2),
                     campo_max_t_ha=round(d[d.bioma == b].bio_t_ha.max(), 2), v0_2_max_t_ha=round(d[d.bioma == b].v0_2_t_ha.max(), 2),
                     spearman_sitios=round(stats.spearmanr(g.p2, g.ly)[0], 2) if len(g) >= 4 else np.nan))
CP = pd.DataFrame(rows); CP.to_csv(AQ / 'tabelas/compressao.csv', index=False); print(CP.to_string(index=False))

# 3. quanto o bioma explica (como a ANOVA do estudo de caso do Fogo) e o que o espectro acrescenta
m = smf.ols('ly ~ C(bioma)', s).fit()
w = d.groupby('sitio_id').ly.var().mean(); bvar = s.ly.var()
d['spec'] = np.log(d.v0_2_t_ha)
m0 = smf.ols('ly ~ C(bioma)', d).fit(); m1 = smf.ols('ly ~ C(bioma) + spec', d).fit(); fa = m1.compare_f_test(m0)
L = lilliefors(m.resid)
A = pd.DataFrame([
    dict(teste='ANOVA ln(mediana do sítio) ~ bioma', n=len(s), estatistica=f'F = {m.fvalue:.2f}', p=f'{m.f_pvalue:.1e}', R2=round(m.rsquared, 2)),
    dict(teste='Lilliefors nos resíduos da ANOVA', n=len(s), estatistica=f'D = {L[0]:.3f}', p=f'{L[1]:.3f}', R2=np.nan),
    dict(teste='variância do ln entre sítios / dentro do sítio', n=len(d), estatistica=f'{bvar:.2f} / {w:.2f}', p='', R2=round(bvar / (bvar + w), 2)),
    dict(teste='medições: bioma vs bioma + espectro da v0_2 (F aninhado; inflado por pseudorreplicação)', n=len(d),
         estatistica=f'F = {fa[0]:.1f}', p=f'{fa[1]:.1e}', R2=f'{m0.rsquared:.3f} → {m1.rsquared:.3f}')])
A.to_csv(AQ / 'tabelas/anova_bioma.csv', index=False); print(A.to_string(index=False))

# 4. variograma do resíduo após o bioma (o raio de 150 km tem apoio?)
e = (s.ly - s.groupby('bioma').ly.transform('mean')).values
la, lo = np.radians(s.lat.values), np.radians(s.lon.values)
D = 6371 * 2 * np.arcsin(np.sqrt(np.sin((la[:, None] - la) / 2) ** 2 + np.cos(la[:, None]) * np.cos(la) * np.sin((lo[:, None] - lo) / 2) ** 2))
G = 0.5 * (e[:, None] - e) ** 2; iu = np.triu_indices(len(s), 1)
bins = [0, 25, 75, 150, 300, 600, 1200, 4000]; rows = []
for l, h in zip(bins[:-1], bins[1:]):
    k = (D[iu] >= l) & (D[iu] < h)
    rows.append(dict(km_de=l, km_ate=h, pares=int(k.sum()), semivariancia=round(float(G[iu][k].mean()), 3) if k.any() else np.nan))
V = pd.DataFrame(rows); V['variancia_total'] = round(float(e.var(ddof=1)), 3)
V.to_csv(AQ / 'tabelas/variograma.csv', index=False); print(V.to_string(index=False))

# figura
fig, ax = plt.subplots(1, 4, figsize=(17, 4.4))
for a, (c, t, cap) in zip(ax[:3], [('v0_1_t_ha', 'v0_1 Eliana original\nteto explícito: min(…, 3000 kg/ha)', 3.0),
                                   ('lapig_t_ha', 'GPP do LAPIG\nteto: GPP × fator × 30/365', 2.0),
                                   ('v0_2_t_ha', 'v0_2 Eliana recalibrada\nsem corte: compressão (regressão à média)', None)]):
    k = d[c].notna()
    for b, g in d[k].groupby('bioma'): a.scatter(g[c], g.bio_t_ha, s=10, alpha=.6, label=b)
    a.set_xscale('log'); a.set_yscale('log'); a.plot([.05, 30], [.05, 30], 'k--', lw=.8)
    if cap: a.axvline(cap, color='crimson', lw=1.5)
    a.set_xlim(.05, 30); a.set_ylim(.02, 30); a.set_xlabel('previsto (t/ha)'); a.set_ylabel('medido em campo (t/ha)'); a.set_title(t, fontsize=10)
ax[0].legend(fontsize=7)
ax[3].plot((V.km_de + V.km_ate) / 2, V.semivariancia, 'o-')
for _, r in V.iterrows(): ax[3].annotate(str(r.pares), ((r.km_de + r.km_ate) / 2, r.semivariancia), fontsize=7, xytext=(3, 3), textcoords='offset points')
ax[3].axhline(V.variancia_total[0], ls=':', c='gray'); ax[3].axvline(150, c='crimson', lw=1)
ax[3].set_xscale('log'); ax[3].set_xlabel('distância entre sítios (km)'); ax[3].set_ylabel('semivariância do resíduo (ln)')
ax[3].set_title(f'Variograma do resíduo após o bioma\n({len(s)} sítios abertos; nº de pares nos pontos)', fontsize=10)
plt.tight_layout(); plt.savefig(AQ / 'figuras/tetos_e_variograma.png', dpi=130)
