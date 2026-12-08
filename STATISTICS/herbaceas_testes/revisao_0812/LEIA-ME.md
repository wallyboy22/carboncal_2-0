# Revisão de 08/12/2026: o teto das previsões, o peso do bioma e o raio da validação

Esta pasta responde a parte das perguntas abertas do `LEIA-ME.md` principal e explica o "teto" que aparece no gráfico de medido × previsto. Ela traz o roteiro do estudo de caso de Geoestatística Aplicada (validação do MapBiomas Fogo, UnB, 2026/2) para as herbáceas.

- Código: `codigo/revisao_0812.py`. Ao contrário dos outros scripts, este **roda como está**, só com `dados/pontos_bibliografia_aberta.csv` (502 medições, 45 sítios). A base Fogo FAPESP fica de fora.
- As previsões do CSV são dos modelos finais, não da validação cruzada. Servem para ver a **forma** do previsto (teto, compressão), não para medir o erro.

![tetos e variograma](figuras/tetos_e_variograma.png)

## Antes e depois desta revisão

| Tema | Antes | Depois |
|---|---|---|
| Teto no medido × previsto | Só o "teto de 3 t/ha" da v0_1 estava documentado, como detalhe da equação | São **três tetos de origens diferentes** (abaixo). Dois estão no código; o terceiro é estatístico |
| v0_1 Eliana original | Erra o nível fora do Pampa | Erra o nível **e** é cortada em 3 t/ha por um corte que **nós** introduzimos: 24 medições no teto, todas nas áreas da tese em Bagé (`tabelas/tetos.csv`; ver `ERRATA.md`) |
| GPP do LAPIG | −63% de viés (fórmula antiga) | O viés vem de um teto de ~2 t/ha (máximo de 1,99; 130 das 144 medições da Amazônia a menos de 3% do máximo). A fórmula trata um mês de fluxo como estoque. Mas é o produto que melhor **ordena** as medições (Spearman 0,51) |
| Calibrados (v0_2, v0_3) | "Não ordenam os sítios" | O motivo: o previsto quase não varia dentro do bioma. DP do ln por sítio de 0,10–0,19 contra 0,45–0,50 no campo (Amazônia, Cerrado, Pantanal). No Cerrado, o campo vai a 24,5 t/ha e a v0_2 para em 6,9 (`tabelas/compressao.csv`) |
| Peso do bioma | Implícito ("o espectral acrescenta o nível da região") | **ANOVA** do ln da mediana do sítio por bioma: F = 11,8, p < 10⁻⁶, **R² = 0,60**. Nas medições, o espectro da v0_2 leva o R² de 0,580 para 0,590 (`tabelas/anova_bioma.csv`) |
| Independência das medições | Tratada na validação (mediana do sítio) | 66% da variância do ln está entre sítios. O **ajuste** da v0_2 ainda é por medição: o F do espectro (12,4) está inflado por pseudorreplicação |
| Pergunta 2: raio de 150 km | "escolhido a olho" | **Variograma** do resíduo após o bioma: semivariância de 0,09–0,13 até 75 km e patamar de ~0,31–0,33 a partir de 150–300 km. O alcance fica em ~100–150 km e apoia o raio, mas a classe de 75–150 km tem só 5 pares (`tabelas/variograma.csv`) |
| Pergunta 6: reamostragem do IC90 | por sítio | Como os resíduos se parecem até ~150 km, reamostrar **por grupo espacial** (sugestão, não rodada) |
| Normalidade | não testada | Lilliefors nos resíduos em ln por sítio: D = 0,123, p = 0,085, não rejeita. O ln é a escala certa; em t/ha a distribuição é assimétrica |

## Os três tetos

1. **Corte no código da v0_1, introduzido por nós.** Em `codigo/decisao_0212/validar_candidatos.py`, `eliana_original` termina em `np.minimum(..., 3000)` (3 t/ha ≈ 1,41 t C/ha), com um `clip` do ln entre ln(10) e ln(4500). **O código GEE da Eliana não tem esse corte** (conferido nos scripts v00 e v01 do Pantanal, que preservam a expressão original do Pampa). O corte também entra na v0_3, que usa a mesma função no Pampa. As 24 medições presas em 3,00 são as áreas da tese em Bagé (out/2002), onde o campo mede 0,45–1,78 t/ha: o corte escondia uma falha da nossa réplica da equação. Ver `ERRATA.md`.
2. **Fluxo tratado como estoque no LAPIG.** *GPP × fator × 30/365* é um mês de produção. A GPP satura quando a cobertura fecha (fAPAR → 1), então o "estoque" para em ~2 t/ha. A biomassa em pé acumula material morto de vários anos (mediana de 54% de morta nos pontos com essa separação), e nada disso cabe em um mês de fluxo.
3. **Teto da forma da equação nos calibrados.** A forma ln B = a + b·vermelho + c·SWIR1 + d·SWIR2, com bandas limitadas, só varia cerca de ±30% em torno do nível do bioma. No MQO, a variância do previsto é R² × a variância do observado. Sem sinal espectral dentro do bioma, a previsão cola no intercepto. Duas causas físicas reforçam isso:
   - saturação óptica: o Landsat vê o topo do dossel, e o capim morto se parece com o solo no vermelho e no NIR;
   - platô biológico: a curva pós-fogo satura em Bmax = 4,9 t/ha em 2,6 anos, porque o material morto cai para a serapilheira, que fica fora de "em pé". No Cerrado aberto, tempo desde o fogo ≤ 2 anos contra > 2 anos não difere (Mann-Whitney p = 0,27).

**Ponto de método a fechar:** se cada fonte incluiu a serapilheira e a parte viva no total. A releitura de 08/12 já achou rótulos assim. Vale uma coluna `inclui_serapilheira` na base, e a Mata Atlântica (13,7 t/ha) é a primeira a conferir.

## Do estudo de caso do Fogo para as herbáceas

| Fogo | Herbáceas | Estado |
|---|---|---|
| ANOVA por bioma (F = 13,75) | ANOVA do ln da mediana do sítio (F = 11,8; R² = 0,60) | feito aqui |
| Teste de corridas: erros em blocos | Variograma do resíduo | feito aqui |
| Superfície de tendência: lat/lon perdem força com o bioma | Igual: lat/lon pioram o erro em 29% a 52% (já no relatório) | já existia |
| t pareado entre produtos, por cena | t pareado ou Wilcoxon do \|erro ln\| por sítio entre candidatos, em vez de só bootstrap | a fazer (precisa das previsões da validação, em `privado/`) |
| χ² da referência corrigida (comissão de 20,8% → 15,9%) | Erro antes e depois de corrigir os rótulos da releitura de 08/12 | a fazer |
| Faixa de correção da área queimada | Faixa de incerteza dos 91–127 Mt C | a fazer |

## Propostas que saem daqui

1. Ajustar com **modelo misto** `ln B ~ espectro + (1|bioma) + (1|sítio)`, ou pelo menos com peso igual por sítio. Responde às perguntas 1 e 5.
2. Usar um **Duan por bioma** (pergunta 4): a variância do ln vai de 0,46 a 0,97 entre biomas, e o Duan entra direto nos Mt C.
3. Fixar **uma** métrica no critério (pergunta 9): o fator em ln, não o RMSE em kg/ha.
4. Testar se o espectro prevê a parte **viva** melhor que o total (161 medições com a viva). Se prever, o teto 3 é, na maior parte, palha morta que o satélite não vê.
5. Trocar o 30/365 por um **balanço de acúmulo** zerado no ano de fogo do MapBiomas Fogo: estoqueₜ = estoqueₜ₋₁·(1 − k) + NPPₜ.
6. Rodar a v0_3 **sem o Pampa** à parte: lá ela usa a equação calibrada nas mesmas estâncias da validação.
