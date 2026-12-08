"""Tabela de modelagem comum (v0_4, v0_5 e validação espacial): medições com bandas, índices, frações com sombra
(GV Souza, NPV capim seco e Solo local do Cerrado, fixos para o Brasil) em 3 compostos (est, seca, minnbr) e clima.
Sítio = célula de 0,1° por fonte (base Fogo FAPESP: nome do sítio), como nas rodadas anteriores."""
import sys
from pathlib import Path
import numpy as np, pandas as pd
AQ = Path(__file__).resolve().parent; HB = AQ.parent; NC = HB.parent / 'npv_capim_seco'
sys.path.insert(0, str(NC)); import sma
CLIMA = ['chuva_12m', 'meses_secos_12m', 'def_12m', 'chuva_clim', 'meses_secos_clim', 'def_clim']


def montar():
    P = pd.read_csv(NC / 'privado/pontos_seca.csv')
    P = P[P.bio_kg_ha.gt(0) & P.red_est.notna() & P.bioma.ne('fora do Brasil')].reset_index(drop=True)
    P['sitio_id'] = np.where(P.base == 'fogo_fapesp', 'FF:' + P.sitio.astype(str),
                             P.fonte.astype(str) + ':' + (P.lat / 0.1).round().astype(int).astype(str) + ':' + (P.lon / 0.1).round().astype(int).astype(str))
    # mesma área de estudo publicada por mais de uma fonte: soma ao sítio que já existe (Nhumirim, sede da fazenda)
    P['sitio_id'] = P.sitio_id.replace({k: 'PAN_CRISPIM2021_CT114_NHUMIRIM:-191:-566' for k in
                                        ['PAN_SANTOS2002_BP27_NHUMIRIM:-191:-566', 'PAN_CRISPIM2017_DOC148_NHUMIRIM:-191:-566']})
    B = pd.read_csv(NC / 'tabelas/bundles.csv')
    rep = lambda cl: B[(B.classe == cl) & (B.bioma == 'Cerrado')].iloc[0][['rep_' + b for b in sma.NB]].values.astype(float)
    E = np.array([sma.SOUZA['GV'], rep('NPV'), rep('Soil')])
    espec = []
    for c in ['est', 'seca', 'minnbr']:
        X = P[[f'{b}_{c}' for b in sma.NB]].values.astype(float)
        espec += [f'{b}_{c}' for b in sma.NB]
        I = sma.indices(X)
        for k in ['ndvi', 'nbr', 'ndti', 's1s2']:
            P[f'{k}_{c}'] = I[k].values; espec.append(f'{k}_{c}')
        F, sh, r = sma.unmix(np.nan_to_num(X, nan=np.nanmedian(X, 0)), E, 'restrita')
        for j, k in enumerate(['gv', 'npv', 'soil']):
            P[f'{k}_{c}'] = F[:, j]; espec.append(f'{k}_{c}')
        P[f'sombra_{c}'] = sh; espec.append(f'sombra_{c}')
    C = pd.read_csv(HB / 'privado/clima_pontos.csv')
    P[['ano', 'mes']] = P[['ano', 'mes']].astype(int)
    P = P.merge(C, on=['lat', 'lon', 'ano', 'mes'], how='left')
    for c in espec + CLIMA:
        P[c] = P[c].replace([np.inf, -np.inf], np.nan).fillna(P[c].median())
    return P, espec, list(CLIMA)
