# Roteiro da apresentação

Tempo total sugerido: **10 a 12 minutos**. Abra o guia em `http://localhost:8080/presentation` e o painel em outra aba. A divisão abaixo é uma proposta de falas para o grupo, não uma atribuição de autoria do código.

| Integrante | Tempo | O que mostrar e explicar |
|---|---:|---|
| Davi Humberto Pena Chaves | 1 min | Objetivo da ficha; uma URL e três instâncias |
| Thiago dos Santos Duraes | 2 min | Stateless; exemplo do cálculo; diferença entre sessão e estado operacional |
| Pedro Henrique da Silva Oliveira | 2 min | Anel A/B/C, cursor, verificações de saúde e retry seguro |
| Aleff Arantes Abdala Azevedo | 3 min | Painel: 4/4/4, desligamento de B, 6/0/6, reinício e volta a 4/4/4 |
| Henrique Costa Fernandes de Sousa | 2 min | Método, tabela de resultados, throughput e p95 |
| Ana Roling Silvério | 1–2 min | Testes, limites e conclusão |

## Antes da apresentação

1. Conferir nomes e matrículas na capa.
2. Testar no computador que será usado: `npm test` e `npm run demo`.
3. Executar `npm start` e deixar o terminal aberto.
4. Abrir o guia, o painel e o PDF. Não é preciso internet.

## Demonstração principal

Envie 12 chamadas e mostre **4/4/4**. Desligue B e espere aparecer offline. Envie mais 12 e mostre **6/0/6**. Inicie B, espere online e repita: **4/4/4**. Explique que o botão encerra e recria um processo real e que não há sessão local para migrar.

Se o professor perguntar o que acontece quando todos falham, `npm run demo` inclui o caso **HTTP 503**. Se perguntar por uma falha no meio do tráfego, mostre o cenário `falha_durante_carga` em `results/benchmark.json`: B é encerrada enquanto o gerador ainda envia chamadas.

## Como explicar os resultados

A tabela e os gráficos devem ser lidos junto com os parâmetros: espera de I/O de 30 ms, quatro operações simultâneas por instância, 240 chamadas por rodada, concorrência 24 e cinco rodadas por cenário.

Throughput é o número de sucessos por segundo. O p95 descreve a cauda da latência; a tabela usa a média dos p95 das rodadas. A maior capacidade concorrente reduz a fila. Não atribuam esse ganho a um teste de CPU ou a três máquinas físicas.

Os dados incluídos são de 03/12/2026. Se rodarem o benchmark novamente, os valores podem mudar. Para usar os novos valores na apresentação, atualizem também o relatório com `scripts/generate_report.py`.

## O que todos devem conseguir responder

- Por que o serviço é stateless apesar de existir uma fila em memória?
- Onde o cursor avança no código do balanceador?
- Como uma falha é detectada antes do próximo health check?
- Por que GET e um cálculo puro podem ser repetidos, mas um pagamento exigiria outro cuidado?
- Qual é a diferença entre o cenário com duas instâncias e a falha durante o tráfego?
- O que acontece se o balanceador ou o computador inteiro falhar?

As respostas de estudo estão em [arguicao.md](arguicao.md). Ensaiem abrindo `src/balancer.js`, `src/worker.js` e o JSON de medição, para relacionar a explicação à implementação.

## Se houver problema na hora

Use `npm run demo` no terminal e o relatório em PDF. Ele escolhe portas livres. Se apenas a porta 8080 estiver ocupada, no PowerShell execute `$env:PORT='8081'; npm start` e abra `http://localhost:8081`; as portas 3001–3003 ainda precisam estar livres.
