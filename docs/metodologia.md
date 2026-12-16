# Protocolo experimental

## Objetivo e hipóteses

Comparar a capacidade observada com uma, três e duas instâncias do mesmo serviço; verificar equilíbrio da distribuição; observar a continuidade do atendimento e a reintegração após falha de processo.

Hipótese: com demanda suficiente e capacidade por instância limitada, adicionar réplicas aumenta o throughput; a perda de uma das três reduz a capacidade total sem necessariamente interromper o serviço. Não se pressupõe ganho exatamente linear, nem disponibilidade perfeita em qualquer condição.

## Carga

`GET /api/work?input=orbit` espera 30 ms para simular I/O, com capacidade de 4 operações simultâneas por worker. Requisições adicionais aguardam uma fila FIFO. A fila é estado operacional e não guarda sessão do cliente. O resultado é uma transformação determinística do argumento.

O limite ideal de uma instância, desconsiderando sobrecarga, é aproximadamente `4 / 0,030 = 133,3 req/s`. Três instâncias teriam limite ideal de 400 req/s. Esses números são referências analíticas, não resultados experimentais. Granularidade de timers, encaminhamento HTTP, event loops e escalonamento do sistema afetam as medições.

## Execução

`npm run benchmark` abre portas locais livres, inicia três processos e o balanceador e os encerra no final. A escolha de portas livres tem uma pequena janela de corrida com processos externos; em caso de conflito, o script falha e pode ser repetido.

| Cenário | Instâncias | Aquecimento | Medição | Repetições |
|---|---|---:|---:|---:|
| uma | node-1 | 36 | 240 | 5 |
| tres | node-1, node-2, node-3 | 36 | 240 | 5 |
| duas | node-1, node-3 | 36 | 240 | 5 |
| falha_durante_carga | três inicialmente; kill de node-2 após pelo menos 60 conclusões | não adicional | 600 | 1 |
| recuperacao | três após reinício e probe | não adicional | 60 | 1 |

Concorrência dos cenários principais e da transição: 24 clientes fechados. Cada cliente envia a próxima requisição quando a anterior conclui. A recuperação usa concorrência 12. A ordem dos cenários é fixa; não há randomização ou inferência estatística causal. Para estudos mais rigorosos, alterne a ordem e repita em hosts independentes.

## Métricas e agregação

- **Throughput:** sucessos HTTP 200 divididos pelo tempo total da rodada em segundos.
- **Latência:** intervalo entre início e fim da chamada, medido por `performance.now()` no gerador. Inclui encaminhamento, fila e retries. Percentis usam todas as conclusões, inclusive erros, e o método nearest-rank: índice `ceil(p*n)-1`.
- **p95:** 95% das chamadas concluídas da rodada levam até esse tempo. Não se confunde com média.
- **Distribuição:** contagem de respostas 200 por `X-Instance-Id`, não contagem de tentativas.
- **Erros:** respostas diferentes de 200 ou falhas de transporte do cliente; não são descartados das contagens.
- **Resumo por cenário:** média e desvio padrão amostral (`n-1`) de throughput entre rodadas; p95 mostrado como média dos p95 das cinco rodadas, não como p95 global.
- **Speedup:** razão das médias de throughput, três instâncias/uma instância.
- **Eficiência relativa:** speedup/3; valor descritivo para essa configuração.

`results/benchmark.json` inclui ambiente, parâmetros, horário UTC e registro de cada requisição com sequência, início relativo, latência, status, instância e número de tentativas. `results/benchmark.csv` contém o resumo de cada rodada. O relatório usa esses arquivos, sem gerar valores aleatórios.

## Ameaças à validade

Todos os processos executam no mesmo Windows; cliente e balanceador compartilham o host. A carga é sintética de I/O, curta, sem escrita em banco e com entrada pequena. Antivírus, carga concorrente, timers, aquecimento, afinidade e escalonamento podem alterar os resultados. A ordem fixa permite efeito de aquecimento ao longo do experimento. Cinco repetições descrevem variação local; não demonstram desempenho universal.

O cliente tem timeout de 15 s e o upstream de 1,2 s por tentativa. Sob saturação extrema, o serviço pode produzir timeout por fila e voltar a ser considerado saudável pelo `/health`; o detector é simples, sem circuit breaker ou histerese. A transição de falha não demonstra tolerância a partições WAN, falha do balanceador ou queda física do host.
