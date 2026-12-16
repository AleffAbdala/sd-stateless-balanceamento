# Servidores Stateless com Balanceamento de Carga

Universidade Federal de Uberlândia · Faculdade de Computação

Professor: Dr. Diego Nunes Molinos · Avaliação: 18/12/2026

## Integrantes

| Nome | Matrícula |
|---|---|
| Davi Humberto Pena Chaves |  |
| Thiago dos Santos Duraes |  |
| Pedro Henrique da Silva Oliveira |  |
| Aleff Arantes Abdala Azevedo |  |
| Henrique Costa Fernandes de Sousa |  |
| Ana Roling Silvério |  |


## Objetivo e fundamento

O objetivo deste trabalho é implementar um serviço HTTP/REST sem sessão local, executá-lo em três instâncias independentes e distribuir as requisições com Round Robin. O experimento compara throughput e latência com uma, duas e três instâncias e observa o atendimento durante a falha de um processo.

### Relação com a disciplina

O capítulo 2 da Unidade I apresenta a diferença entre um serviço logicamente centralizado e sua implantação em várias réplicas [2, páginas PDF 26-27]. Neste projeto, o cliente acessa um único endereço e o balanceador escolhe o processo que executará a operação.

Conforme o capítulo 3 [3, páginas PDF 60-63], stateless significa que uma chamada não depende de sessão local criada por uma chamada anterior. Cada requisição traz seus argumentos completos. Por exemplo, POST /api/calculate recebe a operação e a lista de valores e devolve o mesmo resultado em qualquer instância.

A fila de execução, as métricas e as conexões TCP mantêm estado operacional. Isso não corresponde a guardar uma sessão de cliente. Os workers não utilizam cookies de sessão, afinidade de cliente ou um histórico local para executar a próxima operação.

| Operação | Comportamento |
| --- | --- |
| GET /api/info | Identifica a instância e o PID do processo. |
| GET /api/work?input=ufu | Espera 30 ms e devolve a entrada em maiúsculas; usado na medição. |
| POST /api/calculate | Calcula soma, média ou máximo com os argumentos enviados na própria chamada. |
| GET /health e GET /metrics | Informam disponibilidade e métricas operacionais. |

### Escopo

As instâncias são processos distintos no mesmo computador. A replicação é do serviço, sem banco de dados ou escrita compartilhada. Não foi implementado um protocolo de consistência de dados; esse problema surgiria se o serviço passasse a alterar estado de negócio [3, páginas PDF 68-69; 4].


## Arquitetura e Round Robin

![Arquitetura](../output/figures/arquitetura.png)

Figura 1. Um balanceador e três processos HTTP com portas e memórias separadas. Fonte: implementação do trabalho.

src/worker.js implementa a API. src/balancer.js encaminha as chamadas, verifica a saúde dos nós e agrega métricas. src/cluster.js inicia os três processos e permite encerrá-los e recriá-los durante a demonstração. O painel usa essas operações reais do supervisor.

```text
selecionar(préviamente_tentados):
  repetir até N vezes:
    nó = anel[cursor]
    cursor = (cursor + 1) módulo N
    se nó está saudável e ainda não foi tentado:
      retornar nó
  retornar indisponível
```

A seleção e o avanço do cursor são síncronos, antes de qualquer await. Com todos disponíveis, a ordem é A, B, C, A, B, C. Com B indisponível, o cursor passa a alternar A e C. O algoritmo equilibra a quantidade de chamadas, mas não mede peso, duração ou uso de CPU.

O balanceador consulta /health a cada 500 ms, com timeout de até 400 ms. O encaminhamento tem timeout de 1.200 ms por tentativa. Erros de conexão, timeout ou HTTP 5xx retiram o nó da seleção. Uma verificação bem-sucedida permite seu retorno.

GET e POST /api/calculate permitem retry porque não alteram dados de negócio. Outros POSTs não são repetidos automaticamente. Cada nó pode ser tentado uma única vez por chamada; sem instâncias utilizáveis, a resposta é HTTP 503. Essa política não garante execução exatamente uma vez [3, página PDF 67].


## Método de medição

O gerador envia GET /api/work?input=orbit ao balanceador. Cada worker simula uma espera de I/O de 30 ms e atende até quatro operações simultâneas; as demais aguardam em fila. Assim, adicionar instâncias aumenta a capacidade concorrente disponível. Trata-se de carga sintética de I/O, e não de um teste de CPU.

| Parâmetro | Configuração |
| --- | --- |
| Cenários estáveis | Uma instância; duas instâncias (A e C); três instâncias. |
| Amostras | 5 rodadas de 240 chamadas por cenário; 36 chamadas de aquecimento por cenário. |
| Concorrência | 24 clientes; cada cliente envia a próxima chamada após concluir a anterior. |
| Falha durante carga | 600 chamadas; encerramento real de B após pelo menos 60 conclusões. |
| Recuperação | Reinício de B e probe; 60 chamadas com concorrência 12. |
| Ambiente | Node v24.15.0; win32/x64; 20 CPUs lógicas; 15.7 GiB de RAM. |
| Processador | 12th Gen Intel(R) Core(TM) i7-12650HX |
| Medição incluída | 03/12/2026 11:26:40 (America/Sao_Paulo). |

### Definições e agregação

Throughput = número de respostas HTTP 200 / duração da rodada em segundos. Latência = intervalo entre início e conclusão da chamada no cliente, incluindo fila, encaminhamento e retries. O intervalo usa performance.now(), sem subtrair relógios de máquinas diferentes [5].

O p95 é calculado por nearest-rank: após ordenar n latências, seleciona-se o índice ceil(0,95 × n) - 1. Todas as conclusões entram no cálculo; respostas diferentes de 200 e falhas de transporte contam como erros. O resumo mostra a média do throughput e seu desvio padrão amostral entre rodadas; a latência resumida é a média dos p95 das rodadas.

O gerador executa os cenários estáveis na ordem uma, três e duas instâncias. A ordem é fixa e todos os processos compartilham o host. O JSON conserva os parâmetros e cada requisição; o CSV contém o resumo por rodada. O aquecimento não entra nas tabelas de resultados.


## Comparação entre uma, duas e três instâncias

![Comparação entre uma, duas e três instâncias](../output/figures/throughput.png)

Figura 2. Throughput médio; as barras de erro indicam o desvio padrão amostral entre as cinco rodadas. Fonte: results/benchmark.json.

| Instâncias | Req/s média ± DP | Média dos p95 (ms) | Erros / chamadas |
| --- | --- | --- | --- |
| 1 | 106,6 ± 1,1 | 243,9 | 0 / 1200 |
| 2 | 212,9 ± 2,6 | 125,7 | 0 / 1200 |
| 3 | 321,7 ± 13,1 | 84,3 | 0 / 1200 |

Com três instâncias, o throughput médio foi 321,7 req/s, contra 106,6 req/s com uma: razão de 3,02x. A ampliação da capacidade concorrente por réplica é coerente com esse aumento. A razão próxima de três descreve esta execução; não demonstra escalabilidade linear para qualquer aplicação.

Com duas instâncias, a média foi 212,9 req/s. A retirada de B reduziu a capacidade observada em 33,8% em relação ao cenário de três instâncias, mas o atendimento continuou sem erro nas rodadas medidas. Esse cenário já está estabilizado após a retirada do processo.

Em cada rodada de 240 chamadas, três instâncias atenderam 80 chamadas cada; duas atenderam 120 chamadas cada. A distribuição confirma o Round Robin sob carga homogênea. A contagem considera respostas finais, não todas as tentativas.


## Latência e comportamento durante a falha

![Latência e comportamento durante a falha](../output/figures/latencia.png)

Figura 3. Média dos p95 de latência por rodada, medida no cliente. Fonte: results/benchmark.json. Não é o p95 de todas as rodadas combinadas.

A média dos p95 caiu de 243,9 ms com uma instância para 84,3 ms com três. Com mais operações em execução simultânea, a espera em fila diminui. Com duas instâncias, o valor foi 125,7 ms.

| Métrica | Falha durante carga | Recuperação |
| --- | --- | --- |
| Chamadas / erros | 600 / 0 | 60 / 0 |
| Sucessos A / B / C | 290 / 20 / 290 | 20 / 20 / 20 |
| Chamadas repetidas | 8 | 0 |
| p95 da rodada (ms) | 147,7 | 38,9 |

B foi encerrada após 60 conclusões. A solicitação ocorreu em 188,3 ms e o encerramento foi observado em 196,0 ms desde o início da carga. Houve 8 chamadas com nova tentativa e 0 erros do cliente. A e C concluíram as chamadas restantes.

Após o reinício e a verificação de saúde, B voltou ao anel: cada nó respondeu a 20 das 60 chamadas. A recuperação usa concorrência 12 e não permite comparar diretamente seu throughput aos cenários de concorrência 24. A execução demonstra recuperação de uma falha de processo; não garante ausência de erro em qualquer falha.


## Testes e reprodução

A suíte usa node:test com requisições HTTP reais. O teste de integração inicia três processos e verifica PIDs diferentes, encerramento e reinício. A suíte atual contém 13 testes; o registro da última execução está em results/tests.txt.

| Verificação | Resultado exigido pelo teste |
| --- | --- |
| Round Robin | Sequência A/B/C por três ciclos; 90 chamadas concorrentes com 30 respostas por nó. |
| Stateless | Mesmo cálculo completo em três réplicas, sem cookie de sessão. |
| Falhas e recuperação | Retry antes do probe, timeout de upstream, resposta 5xx, recuperação periódica e 503 sem nós. |
| Validação e segurança do retry | JSON e argumentos inválidos; limite de 64 KiB; POST arbitrário não é repetido. |
| Processos e painel | Três PIDs, kill/restart, métricas isoladas da navegação e bloqueio de origem cruzada. |

```text
npm start            # inicia o painel e as instâncias
npm run check        # valida a sintaxe
npm test             # executa os 13 testes
npm run demo         # demonstra os cenários no terminal
npm run benchmark    # substitui os dados em results/
```

O painel em http://localhost:8080 permite enviar chamadas, desligar B e reiniciá-la. A demonstração esperada é 4/4/4 com três instâncias, 6/0/6 após retirar B e retorno a 4/4/4 após a recuperação. /presentation reúne o guia com os resultados medidos.

A verificação opcional npm run test:ui usa Chrome headless e cobre os botões, a distribuição e telas de 390 e 1.440 px. Os comandos nativos foram validados em Windows com Node 24. A CI foi configurada para Node 22/24 em Linux/Windows; Docker Compose é opcional e não foi executado neste ambiente.


## Limitações, conclusão e referências

O balanceador é um ponto único de falha, e os três processos compartilham o mesmo computador. A carga é sintética, as amostras são curtas e a ordem dos cenários é fixa. Timers, aquecimento e outros processos podem afetar os valores. Portanto, os resultados não devem ser extrapolados para CPU intensiva, rede WAN ou hosts independentes.

A fila não tem limite global de admissão e o health check é um detector simples. Sob saturação, pode haver timeout de uma chamada enquanto /health ainda responde. Não há circuit breaker, consenso, banco compartilhado ou autenticação administrativa de produção.

Foram medidas 4260 chamadas, com 0 erros nesta execução. O serviço distribuiu requisições, continuou atendendo após a falha de B e reintegrou o processo recuperado. O throughput com três instâncias foi 3,02x o de uma. A independência entre chamadas facilitou a substituição da instância sem reconstruir sessão local.

### Referências

[1] UFU / FACOM. Sistemas Distribuídos, Unidade I, capítulo 1. Arquivo: Sistemas_Distribuidos_Unidade_I_Capitulo_1_FACOM_v2 (2).pdf. Objetivos e escalabilidade, páginas PDF 5 e 16-17.

[2] UFU / FACOM. Sistemas Distribuídos, Unidade I, capítulo 2. Arquivo: Sistemas_Distribuidos_Unidade_I_Capitulo_2_FACOM (1).pdf. Réplicas e implantação distribuída, páginas PDF 20-21 e 26-27.

[3] UFU / FACOM. Sistemas Distribuídos, Unidade I, capítulo 3. Arquivo: Sistemas_Distribuidos_Unidade_I_Capitulo_3_FACOM.pdf. Stateless/stateful, recuperação e consistência, páginas PDF 60-69.

[4] MOLINOS, Diego Nunes. Sistemas_Distribuídos - Modelos de Consitência.pdf. Replicação e consistência, páginas PDF 5-8. Título conforme o material fornecido.

[5] MOLINOS, Diego Nunes. Sistemas_Distribuídos - Consitência_Global - Sincronização.pdf. Relógios e sincronização, páginas PDF 5-10 e 18-20.

[6] Node.js. Documentação oficial: HTTP, Test runner e Performance measurement APIs. nodejs.org/docs/latest-v22.x/api/http.html; test.html; perf_hooks.html. Consulta: 03/12/2026.

Os números de página contam a capa do PDF como página 1. Dados e parâmetros: results/benchmark.json e results/benchmark.csv. Relação detalhada com as aulas: docs/relacao-com-slides.md.
