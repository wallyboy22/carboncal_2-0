# Código do explorador de biomassa

Fonte da página publicada em `docs/explorador-biomassa/`. Esta pasta não é servida pelo site.

- `pagina.html`: modelo da página. `montar_v2.py` embute os dados e gera `index.html` e `comparacao/index.html`.
- `mapas_thumbs.py`: gera as miniaturas de mapa (getThumbURL do Earth Engine, só leitura) em `mapas/<camada>/<recorte>_<ano>.png` e o `mapas/indice.json`.
  - Recortes: `BR`, `b<código IBGE do bioma>`, `uf-<UF>` e, nos estados com mais de um bioma, `b<código>-uf-<UF>` (bioma × estado, máscara por paint + updateMask).
  - `python mapas_thumbs.py tudo [camada ...]` e `python mapas_thumbs.py pares [--contar] [--anos=2024] [camada ...]`.

Os scripts dependem de módulos e caminhos do ambiente local de processamento (inicialização do Earth Engine e integração do carbono); estão aqui para registro e revisão.
