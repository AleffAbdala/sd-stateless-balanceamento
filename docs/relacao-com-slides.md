# Relação entre implementação e slides

As referências abaixo usam **o número da página do PDF, começando em 1**, porque a numeração impressa nos slides se repete em alguns arquivos.

| Fonte fornecida | Páginas PDF | Conceito | Aplicação no projeto |
|---|---:|---|---|
| `Sistemas_Distribuidos_Unidade_I_Capitulo_1_FACOM_v2 (2).pdf` | 5, 16-17 | Acesso, transparência, abertura e escalabilidade | Endpoint único, protocolo HTTP/JSON e comparação de capacidade com 1/3/2 processos |
| `Sistemas_Distribuidos_Unidade_I_Capitulo_2_FACOM (1).pdf` | 20-21 | Réplicas, balanceamento e interação cliente-servidor | Cliente envia requisição, balanceador seleciona instância e recebe resposta |
| Mesmo capítulo 2 | 26-27 | Centralização lógica e implantação distribuída | Um ponto de entrada em :8080 para três PIDs de aplicação |
| `Sistemas_Distribuidos_Unidade_I_Capitulo_3_FACOM.pdf` | 60-63 | Stateless, stateful e camadas de estado | Requisições completas, sem sessão local; TCP e métricas não confundidos com sessão |
| Mesmo capítulo 3 | 66 | Afinidade e balanceamento | Não há sticky session; qualquer instância responde à operação |
| Mesmo capítulo 3 | 67 | Recuperação, retry e idempotência | Falha real de processo, retry limitado a GET e cálculo puro |
| Mesmo capítulo 3 | 68-69 | Consistência e trade-offs | Limites explícitos: não há escrita compartilhada; replicar processamento não resolve consistência de dados |
| `Sistemas_Distribuídos - Modelos de Consitência.pdf` | 5-8 | Replicação, confiabilidade e desempenho | Discussão da diferença entre réplicas do serviço e cópias de dados mutáveis |
| `Sistemas_Distribuídos - Consitência_Global - Sincronização.pdf` | 5-10, 18-20 | Relógios físicos/lógicos e sincronização | Latência medida por relógio monotônico local; timestamps de log não estabelecem causalidade global |

Os slides fundamentam a arquitetura e a discussão. **O Round Robin, o painel e o protocolo experimental são decisões de implementação para atender à ficha**, não são apresentados como trechos de código extraídos dos slides.

A lista `LISTA_SISTEMAS_DISTRIBUÍDOS_02_CLOCK_SINC.pdf` contém exercícios de sincronização de relógios. Ela foi identificada no material, mas resolver esses exercícios não integra o tema da ficha. Não foi inserida uma sincronização artificial entre workers, pois eles não trocam estado de negócio nem exigem ordenação global.

## Decisões coerentes com as aulas

1. O endpoint lógico esconde a seleção física. Para observar o laboratório, `X-Instance-Id` revela deliberadamente a réplica usada.
2. O serviço executa uma operação completa por requisição e não depende de afinidade de cliente.
3. As três instâncias são processos reais; a demonstração local não equivale a três computadores independentes.
4. A falha de uma réplica permite redirecionamento, mas o balanceador e o host continuam como pontos de falha comuns.
5. Retry não prova exatamente uma execução. Uma extensão com efeitos colaterais exigiria deduplicação/idempotência e armazenamento apropriado.
6. `performance.now()` mede intervalos no próprio cliente. Não se subtraem horários de máquinas distintas para calcular latência.
