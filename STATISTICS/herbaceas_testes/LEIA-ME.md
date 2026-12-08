# Testes estatísticos da biomassa herbácea: material para revisão

Esta pasta reúne o que usamos para escolher o mapa de biomassa herbácea (capim vivo e morto, em pé) dos campos nativos do Brasil no MapBiomas Carbono. Pedimos **críticas e sugestões sobre os testes estatísticos**: o desenho da validação, as métricas, os modelos e o que faltou testar. Comentários podem ir direto no PR, linha a linha.

O resumo para ler primeiro é o `relatorio.html`. Baixe e abra no navegador: ele tem o achado principal, o gráfico do erro por bioma, os testes explicados, os candidatos, as limitações e dez perguntas abertas.

**Revisão de 08/12/2026:** a pasta `revisao_0812/` explica o teto das previsões (três origens: um corte de 3 t/ha que **nós** introduzimos na réplica da v0_1, e que também pega a v0_3 no Pampa; o 30/365 do LAPIG; e a forma log-linear dos calibrados), testa o peso do bioma (ANOVA, R² = 0,60) e traz o variograma que apoia o raio de 150 km. Tem uma tabela de antes e depois e roda só com os pontos abertos.

## O achado, em três linhas

- Os três candidatos calibrados com dados de campo (v0_0, v0_2, v0_3) empatam. Com grupos de sítios a até 150 km deixados de fora, o fator de erro típico fica entre 2,14 e 2,38.
- Nenhum candidato ordena os sítios: o Spearman fica entre 0,36 e 0,49 no total e perto de zero dentro do Cerrado. Hoje um modelo espectral acrescenta à constante só o nível de cada região.
- A equação original, calibrada no Pampa, e os produtos prontos ficam de 3 a 10 vezes abaixo do campo fora do Pampa.

## Dados

599 medições de biomassa aérea herbácea em pé, em 52 sítios dos 6 biomas. Elas vêm da bibliografia aberta, de dados abertos e da base do projeto Fogo FAPESP (Alessandra Fidelis, Unesp).

| Bioma | Sítios | Medições |
|---|---:|---:|
| Cerrado | 31 | 271 |
| Amazônia | 5 | 145 |
| Pantanal | 4 | 83 |
| Pampa | 4 | 62 |
| Mata Atlântica | 2 | 20 |
| Caatinga | 6 | 18 |

**O que está aqui e o que não está.**

- `dados/pontos_bibliografia_aberta.csv` traz as 502 medições da bibliografia e dos dados abertos, em t/ha de matéria seca. Para cada uma, há:
  - local, data, total, viva e morta;
  - a previsão de cada candidato no ponto (`v0_0_t_ha` a `v0_3_t_ha`, `lapig_t_ha`, `bapm_t_ha`).
- Essas previsões são dos modelos finais, ajustados com todos os dados. Não são as previsões da validação cruzada.
- As 97 medições da base Fogo FAPESP não estão aqui ponto a ponto. Elas entram nos números agregados das tabelas.
- Também ficam fora as tabelas intermediárias por ponto: bandas Landsat, frações de mistura, clima e previsões de cada dobra. Por isso os scripts não rodam como estão. Eles estão aqui para mostrar exatamente o que foi feito.
- A base está em revisão. Uma releitura completa dos trabalhos, em 08/12/2026, achou rótulos a corrigir: tempo desde o fogo, datas, tratamento e se a parte viva entra no total. Os valores de total conferidos batem com as fontes. A correção ainda não está nestes números.

## Como os testes são feitos

| Teste | Onde está no código |
|---|---|
| Validação às cegas por grupos de 150 km: agrupamento hierárquico de ligação simples cortado em 150 km, ou seja, um sítio entra no grupo se estiver a até 150 km de qualquer outro do grupo (o grupo pode encadear e ficar maior que 150 km); cada grupo sai inteiro | `codigo/decisao_0212/validar_candidatos.py`, `codigo/modelo_regional/avaliar_espacial.py` |
| Validação deixando um sítio de fora, e uma célula de 1° de fora | mesmos scripts, variável do esquema |
| Reajuste de todo candidato calibrado em cada dobra, só com os sítios de treino | `validar_candidatos.py` |
| Erro pela mediana do sítio: RMSE em t/ha e RMSE em ln | `codigo/decisao_0212/validar_justo.py` |
| Fator de erro típico, exp(RMSE em ln), por bioma, e total com peso igual por bioma | `validar_justo.py` |
| Viés relativo e Spearman entre sítios | `validar_justo.py` |
| Piso de ruído (variação entre medições do mesmo sítio) | `validar_justo.py`, saída `tabelas/piso_ruido.csv` |
| Correção de Duan (1983) na volta do ln para t/ha | `codigo/modelo_regional/coef_v2.py`, `v0_4_eliana_brasil.py` |
| Ridge (λ = 0,1) no desvio do bioma em relação às inclinações nacionais (v0_3) | `codigo/modelo_regional/regional_bioma.py` |
| Seleção de variáveis refeita em cada dobra (seleção aninhada) | `v0_4_eliana_brasil.py` |
| Critério fixado antes de rodar: ganho ≥ 10%, IC90 do ganho sem zero (reamostragem de sítios: 2.000 neste script, 4.000 no exercício do Cerrado), nenhum bioma com viés pior que +0,5 t C/ha | `codigo/decisao_0212/criterio_v05.py`, saída `tabelas/criterio_v05.csv`. Atenção: o critério usa o RMSE em kg/ha, não o fator típico, e a tabela é da rodada com 45 sítios |
| Produtos prontos (GPP do LAPIG, BAP, equações das equipes) comparados nos mesmos pontos | `validar_justo.py`, `validar_bap_lapig.py` |

Carbono = biomassa × 0,47. As covariáveis são a média da estação das bandas Landsat harmonizadas, no pixel de 30 m que contém o sítio.

## Candidatos

- **v0_0 mediana do bioma:** constante por bioma (`coeficientes/constantes_v0.json`).
- **v0_1 Eliana original:** equação de Fonseca (2004), calibrada no Pampa: ln B = 5,82 + 26,16·red + 21,62·swir1 − 48,95·swir2. O código original não tem teto; a nossa réplica tinha um corte em 3 t/ha, retirado da interpretação (ver `revisao_0812/LEIA-ME.md`).
- **v0_2 Eliana recalibrada:** a mesma forma, por mínimos quadrados com as 599 medições, inclinação única e intercepto por bioma, Duan 1,15 (`coeficientes/coeficientes_v2.json`). **É a escolhida em 02/12/2026** para Amazônia, Caatinga, Cerrado e Mata Atlântica.
- **v0_3 regional:** por bioma, com ridge (`coeficientes/coeficientes_v0_3.json`).
- **v0_4 Eliana Brasil:** uma equação só, sem termo de bioma, com seleção de variáveis.
- **Produtos prontos:** GPP do LAPIG, herbáceo da BAP e réplicas da equação original feitas pelas equipes de bioma.

## Tabelas (todas agregadas por bioma ou por subconjunto)

| Arquivo | O que tem |
|---|---|
| `tabelas/validacao_relativa.csv` | Fator típico, viés relativo e Spearman, por esquema, candidato e bioma |
| `tabelas/validacao_todos_esquemas.csv` | RMSE e viés em kg/ha, por esquema, candidato e bioma |
| `tabelas/piso_ruido.csv` | Piso de ruído por bioma |
| `tabelas/validacao_mesmos_pontos.csv` | Produtos prontos × calibrados nos mesmos pontos |
| `tabelas/validacao_assets.csv` | Produtos prontos por bioma |
| `tabelas/validacao_bap_lapig.csv` | BAP, pastagem do LAPIG e predição do GT Caatinga |
| `tabelas/criterio_v05.csv` | Modelos novos contra o critério fixado antes |

Atenção: algumas tabelas antigas estão em kg/ha (a unidade de trabalho na época). Para t/ha, divida por 1.000.

## Perguntas abertas

1. A mediana do sítio é a unidade certa, ou um modelo misto com efeito aleatório de sítio seria melhor para ajustar e validar?
2. O raio de 150 km foi escolhido a olho, e a ligação simples deixa grupos encadearem. Vale definir o raio pelo variograma dos resíduos, usar ligação completa, ou mostrar uma faixa de raios? *(08/12: o variograma do resíduo dá alcance de ~100–150 km; ver `revisao_0812/`.)*
3. Peso igual por bioma faz sentido com 2 sítios na Mata Atlântica?
4. O fator de Duan deveria ser por bioma, já que a variância dos resíduos muda muito entre biomas?
5. Com 2 a 6 sítios por bioma, um ridge com λ fixo é aceitável, ou um modelo hierárquico bayesiano seria mais honesto?
6. A reamostragem do IC90 deveria ser por grupo espacial em vez de por sítio, já que o Pampa tem só 2 grupos?
7. Como tratar a época da coleta? A maioria é do pico da estação ou de antes de queimas.
8. O piso de ruído mistura variação espacial, de data e de método. É uma comparação justa com o erro do modelo?
9. Com cerca de dez tentativas, ainda há risco de escolher o vencedor por acaso? E o critério de entrada deveria usar o fator típico em vez do RMSE em kg/ha, para ficar coerente com a métrica principal?
10. Que teste faltou? Por exemplo, deixar de fora um trabalho inteiro, ou ver se o erro muda com a fisionomia.

## Referências de método

- Duan, N. (1983). Smearing estimate: a nonparametric retransformation method. *J. Am. Stat. Assoc.* 78: 605–610.
- Fonseca, E. L. (2004). Tese de doutorado, INPE.
