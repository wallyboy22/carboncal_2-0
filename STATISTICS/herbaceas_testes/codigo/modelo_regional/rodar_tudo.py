"""Refaz tudo com um comando quando entrarem pontos novos (só leitura interativa no GEE, sem export):
  python rodar_tudo.py      # clima incremental + v0_3 por bioma + v0_4 + validação espacial e v0_5
Antes, os pontos novos precisam estar em ../privado/fracoes_pontos.csv (extrair_fracoes.py) e as bandas da seca em
npv_capim_seco/privado/pontos_seca.csv (npv_capim_seco/pontos_seca.py)."""
import subprocess, sys
from pathlib import Path
AQ = Path(__file__).resolve().parent; PY = sys.executable
passos = [['extrair_clima.py']] + [['regional_bioma.py', b, '0.1'] for b in ['Amazônia', 'Mata Atlântica', 'Caatinga', 'Pantanal', 'Pampa']] \
    + [['v0_4_eliana_brasil.py'], ['avaliar_espacial.py']]
for p in passos:
    print('>>>', ' '.join(p), flush=True)
    r = subprocess.run([PY, '-u', str(AQ / p[0])] + p[1:], cwd=AQ)
    if r.returncode:
        sys.exit(f'falhou: {p}')
