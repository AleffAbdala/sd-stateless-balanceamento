<!-- Conteúdo exportado de docs/relatorio-tecnico.docx. O Word é a fonte principal. -->

UNIVERSIDADE FEDERAL DE UBERLÂNDIA

FACULDADE DE COMPUTAÇÃO

ALEFF ARANTES ABDALA AZEVEDO

ANA ROLING SILVÉRIO

HENRIQUE COSTA FERNANDES DE SOUSA

PEDRO HENRIQUE DA SILVA OLIVEIRA

THIAGO DOS SANTOS DURAES

SERVIDORES STATELESS COM BALANCEAMENTO DE CARGA

Relatório técnico

Uberlândia - MG

2026

ALEFF ARANTES ABDALA AZEVEDO

ANA ROLING SILVÉRIO

HENRIQUE COSTA FERNANDES DE SOUSA

PEDRO HENRIQUE DA SILVA OLIVEIRA

THIAGO DOS SANTOS DURAES

SERVIDORES STATELESS COM BALANCEAMENTO DE CARGA

Relatório técnico apresentado à disciplina de Sistemas Distribuídos (FACOM32606) do curso de Bacharelado em Sistemas de Informação da Faculdade de Computação da Universidade Federal de Uberlândia, como requisito de avaliação do trabalho final.

Professor: Dr. Diego Nunes Molinos

Data da avaliação: 18 de dezembro de 2026

Repositório:
https://github.com/AleffAbdala/sd-stateless-balanceamento

| Integrante | Matrícula |
| --- | --- |
| Aleff Arantes Abdala Azevedo | 12411BSI398 |
| Ana Roling Silvério | 12021BSI248 |
| Henrique Costa Fernandes de Sousa | 11821BSI263 |
| Pedro Henrique da Silva Oliveira | 12521BSI235 |
| Thiago dos Santos Duraes | 12411BSI339 |

Uberlândia - MG

2026

RESUMO

Este trabalho apresenta a implementação e a avaliação de uma arquitetura com múltiplas instâncias de um servidor HTTP/REST sem sessão local (stateless) e um balanceador de carga com algoritmo Round Robin. O serviço foi executado em três processos independentes, e o balanceador distribui as requisições, verifica a saúde das instâncias e redireciona as chamadas quando uma delas falha. O experimento mediu vazão (throughput) e latência com uma, duas e três instâncias, em cinco rodadas de 240 chamadas por cenário, e observou o comportamento durante o encerramento e a recuperação de um processo. A vazão média foi de 106,6 requisições por segundo com uma instância, 212,9 com duas e 321,7 com três, o que corresponde a 3,02 vezes a vazão inicial, e a média dos percentis 95 de latência caiu de 243,9 ms para 84,3 ms. Na falha durante a carga, houve 600 sucessos em 600 chamadas, com 8 chamadas repetidas. Os resultados descrevem uma carga sintética de entrada e saída em um único computador e não devem ser extrapolados para outros cenários.

Palavras-chave: sistemas distribuídos; servidores stateless; balanceamento de carga; Round Robin; tolerância a falhas.

## 1 INTRODUÇÃO

### 1.1 Contexto e objetivos

Serviços acessados por muitos clientes costumam ser executados em várias instâncias idênticas, de modo que a falha de uma delas não interrompa o atendimento e que a capacidade total possa crescer com o número de réplicas. Para que isso funcione, as instâncias precisam ser intercambiáveis: se cada requisição trouxer tudo de que a operação necessita, qualquer instância pode atendê-la, e um balanceador de carga escolhe qual delas receberá cada chamada.

O objetivo geral deste trabalho é implementar e avaliar uma arquitetura com múltiplas instâncias de um servidor stateless atrás de um balanceador de carga. Os objetivos específicos são:

a) implementar um serviço HTTP/REST sem estado de sessão local;

b) executar três instâncias independentes, em processos distintos;

c) implementar um balanceador com o algoritmo Round Robin que distribua as requisições entre as instâncias;

d) simular a falha de uma instância e redirecionar as requisições para as demais;

e) medir a vazão (throughput) e a latência com uma, duas e três instâncias e analisar o comportamento durante falhas.

A hipótese de trabalho é que, com demanda suficiente e capacidade limitada por instância, adicionar réplicas aumenta a vazão, e que a perda de uma das três instâncias reduz a capacidade total sem necessariamente interromper o serviço. Não se pressupõe ganho exatamente linear, nem disponibilidade perfeita em qualquer condição. O código, os testes e os dados brutos das medições estão disponíveis no repositório público do projeto, em https://github.com/AleffAbdala/sd-stateless-balanceamento (Azevedo et al., 2026).

### 1.2 Relação com a disciplina

O capítulo 1 da Unidade I trata dos objetivos dos sistemas distribuídos e da escalabilidade (Universidade Federal de Uberlândia, s.d.a, p. 5 e 16-17 do PDF), tema ao qual o experimento se refere ao variar o número de instâncias. O capítulo 2 apresenta a diferença entre um serviço logicamente centralizado e sua implantação em várias réplicas (Universidade Federal de Uberlândia, s.d.b, p. 26-27 do PDF). Neste projeto, o cliente acessa um único endereço e o balanceador escolhe o processo que executará a operação.

Conforme o capítulo 3 (Universidade Federal de Uberlândia, s.d.c, p. 60-63 do PDF), stateless significa que uma chamada não depende de sessão local criada por uma chamada anterior. Cada requisição traz seus argumentos completos. Por exemplo, a rota POST /api/calculate recebe a operação e a lista de valores e devolve o mesmo resultado em qualquer instância.

### 1.3 Escopo e organização do trabalho

As instâncias são processos distintos no mesmo computador. A replicação é do serviço, sem banco de dados ou escrita compartilhada. Não foi implementado um protocolo de consistência de dados; esse problema surgiria se o serviço passasse a alterar estado de negócio (Universidade Federal de Uberlândia, s.d.c, p. 68-69 do PDF; Molinos, s.d.a, p. 5-8 do PDF).

O restante do relatório está organizado assim: a Seção 2 reúne a fundamentação teórica; a Seção 3 descreve a implementação; a Seção 4, a metodologia de medição; as Seções 5 e 6 apresentam os resultados de desempenho e o comportamento durante a falha; a Seção 7 trata dos testes e da reprodução; e a Seção 8 traz as limitações, a conclusão e sugestões de continuidade.

## 2 FUNDAMENTAÇÃO TEÓRICA

### 2.1 Serviços stateless e réplicas

Uma API é stateless quando a instância não precisa guardar sessão local de cliente entre requisições. Cada chamada fornece o contexto necessário ou permite recuperá-lo de um serviço compartilhado (Universidade Federal de Uberlândia, s.d.c, p. 60-63 do PDF). É possível consultar um banco de dados; neste projeto, as operações de negócio são puras. Uma réplica pode ser substituída sem migrar sessão local.

A fila de execução, as métricas e as conexões TCP mantêm estado operacional. Isso não corresponde a guardar uma sessão de cliente. Os workers do projeto não utilizam cookies de sessão, afinidade de cliente ou um histórico local para executar a próxima operação.

### 2.2 Balanceamento de carga e Round Robin

O balanceador de carga oferece um endereço único aos clientes e distribui as chamadas entre as instâncias disponíveis. No algoritmo Round Robin, as instâncias são percorridas em ordem circular: a primeira chamada vai para A, a segunda para B, a terceira para C, a quarta novamente para A, e assim por diante. O algoritmo é simples e não mantém estado por cliente, mas equilibra apenas a quantidade de chamadas: não considera peso, duração das operações ou uso de CPU de cada instância.

### 2.3 Detecção de falhas e novas tentativas

O balanceador detecta falhas pela rota de saúde e pelos erros de encaminhamento. Uma nova tentativa exige operação idempotente ou deduplicação apropriada; neste projeto, GET e o cálculo puro são repetíveis. Essa política não garante execução exatamente uma vez (Universidade Federal de Uberlândia, s.d.c, p. 67 do PDF).

### 2.4 Métricas de desempenho

A vazão é o número de respostas bem-sucedidas por unidade de tempo. A latência é o intervalo entre o início e a conclusão de uma chamada, medido no cliente. Como a média esconde caudas longas, usa-se também o percentil 95 (p95): pelo menos 95% das chamadas concluídas levam até esse tempo. A medição de intervalos com um único relógio local evita comparar relógios de máquinas diferentes (Molinos, s.d.b, p. 5-10 e 18-20 do PDF).

## 3 IMPLEMENTAÇÃO

### 3.1 Visão geral da arquitetura

A arquitetura é composta por um balanceador, na porta 8080, e três processos HTTP independentes, nas portas 3001, 3002 e 3003, com memórias separadas, conforme a Figura 1. A aplicação usa apenas módulos nativos do Node.js (Node.js, s.d.) e exige a versão 22 ou superior. O arquivo src/worker.js implementa a API; src/balancer.js encaminha as chamadas, verifica a saúde dos nós e agrega métricas; src/cluster.js inicia os três processos, permite encerrá-los e recriá-los durante a demonstração e hospeda o balanceador.

Figura 1 - Arquitetura do sistema: um balanceador e três instâncias

![Figura 1](../output/figures/arquitetura.png)

Fonte: Implementação do trabalho (2026).

### 3.2 Serviço stateless

A Tabela 1 distingue as rotas dos workers e as do balanceador. A rota /api/work simula uma espera de entrada e saída de 30 ms e é a usada nas medições. A rota /api/calculate recebe a operação e os valores na própria chamada; nenhuma operação de negócio depende de sessão local anterior.

Tabela 1 - Operações oferecidas pelo serviço

| Camada | Operação | Comportamento |
| --- | --- | --- |
| Worker | GET /api/info | Identifica a instância e o PID. |
| Worker | GET /api/work?input=ufu | Espera 30 ms e devolve a entrada em maiúsculas. |
| Worker | POST /api/calculate | Calcula soma, média ou máximo dos argumentos. |
| Worker e balanceador | GET /health | Informa saúde local; no balanceador, requer ao menos um nó disponível. |
| Balanceador | GET /metrics | Agrega métricas e estado das instâncias. |

Fonte: Elaborada pelos autores (2026).

Em cada worker, o limite de quatro operações simultâneas aplica-se à rota /api/work; as chamadas excedentes dessa rota aguardam em fila FIFO. As rotas de saúde, identificação e cálculo não usam essa fila. Trata-se de estado operacional, sem sessão de cliente. A Tabela 2 reúne os limites e as validações do serviço.

Tabela 2 - Limites e validações do serviço

| Item | Regra |
| --- | --- |
| Capacidade de /api/work | Quatro operações simultâneas por worker; excedentes em fila. |
| Parâmetro input | Até 512 caracteres; acima disso, HTTP 400. |
| Corpo de /api/calculate | sum, mean ou max; 1 a 1.000 números finitos; resultado finito. |
| Corpo JSON recebido | Até 64 KiB; excedentes retornam HTTP 413 no proxy e no worker. |
| JSON ou argumentos inválidos | HTTP 400. |
| Rota / método | Rota inexistente: 404. No balanceador, métodos além de GET/POST em /api/: 405. |
| Recebimento da requisição | Tempo limite configurado em 15 segundos. |

Fonte: Elaborada pelos autores (2026).

### 3.3 Balanceador Round Robin

O Quadro 1 apresenta o pseudocódigo da seleção de nós. A seleção e o avanço do cursor são síncronos, antes de qualquer await, de modo que duas chamadas simultâneas nunca recebem o mesmo passo do ciclo. Com todos os nós disponíveis, a ordem é A, B, C, A, B, C. Com B indisponível, o cursor passa a alternar A e C.

Quadro 1 - Pseudocódigo da seleção de nós no Round Robin

```text
selecionar(previamente_tentados):
  repetir até N vezes:
    nó = anel[cursor]
    cursor = (cursor + 1) módulo N
    se nó está saudável e ainda não foi tentado:
      retornar nó
  retornar indisponível
```

Fonte: Elaborado pelos autores (2026).

### 3.4 Verificação de saúde, tempos limite e novas tentativas

O balanceador consulta a rota /health de cada instância a cada 500 ms, com tempo limite de até 400 ms. O encaminhamento tem tempo limite de 1.200 ms por tentativa. Erros de conexão, tempo limite esgotado ou respostas HTTP 5xx retiram o nó da seleção, e uma verificação de saúde bem-sucedida permite seu retorno. Respostas 4xx são erros do cliente e não removem a instância.

As rotas GET e POST /api/calculate permitem nova tentativa (retry) porque não alteram dados de negócio. Outras requisições POST não são repetidas automaticamente. Cada nó pode ser tentado uma única vez por chamada; sem instâncias utilizáveis, a resposta é HTTP 503 com o cabeçalho Retry-After.

### 3.5 Observabilidade e controle

As respostas encaminhadas pelo balanceador incluem os cabeçalhos X-Instance-Id (instância que atendeu), X-Request-Id (identificador da chamada), X-Attempts (número de tentativas) e X-Response-Time-Ms (tempo de resposta). A rota /metrics devolve o algoritmo em uso, o estado de cada nó, os contadores de requisições, sucessos, erros e novas tentativas, os percentis p50 e p95 e os últimos eventos de falha e recuperação.

Para a demonstração, o supervisor em src/cluster.js oferece controle local sobre os processos: desligar uma instância encerra o processo de fato, com o sinal SIGKILL, e ligá-la cria um novo processo. O painel web em http://localhost:8080 usa essas operações. O controle só funciona na demonstração local, escuta apenas o endereço de loopback e rejeita comandos originados em outros sites.

## 4 METODOLOGIA DE MEDIÇÃO

### 4.1 Carga de trabalho

O gerador de carga envia requisições GET /api/work?input=orbit ao balanceador. Cada worker simula uma espera de entrada e saída de 30 ms e atende até quatro operações simultâneas; as demais aguardam em fila. Assim, adicionar instâncias aumenta a capacidade concorrente disponível. Trata-se de carga sintética de entrada e saída, e não de um teste de CPU.

Como referência analítica, o limite ideal de uma instância, desconsiderando sobrecargas, é de aproximadamente 4 / 0,030 = 133,3 requisições por segundo; para três instâncias, 400. Esses valores não são resultados experimentais: granularidade de temporizadores, encaminhamento HTTP, laços de eventos e escalonamento do sistema operacional afetam as medições.

### 4.2 Cenários e parâmetros

Os cenários estáveis usam uma, duas e três instâncias, com 36 chamadas de aquecimento e 5 rodadas de 240 chamadas cada. Em seguida, uma rodada de 600 chamadas encerra a instância B durante a carga, e uma última rodada mede a recuperação. A Tabela 3 reúne os parâmetros e o ambiente do experimento.

Tabela 3 - Parâmetros e ambiente do experimento

| Parâmetro | Configuração |
| --- | --- |
| Cenários estáveis | Uma instância; duas instâncias (A e C); três instâncias. |
| Amostras | Cinco rodadas de 240 chamadas e 36 chamadas de aquecimento por cenário. |
| Concorrência | 24 clientes fechados: a próxima chamada é enviada após concluir a anterior. |
| Falha durante a carga | 600 chamadas; encerramento de B após pelo menos 60 conclusões. |
| Recuperação | Reinício de B; 60 chamadas com concorrência 12. |
| Ambiente | Node v24.15.0; win32/x64; 20 CPUs lógicas; 15,7 GiB de RAM. |
| Processador | 12th Gen Intel(R) Core(TM) i7-12650HX |
| Medição incluída | 03/12/2026, 11:26:40 (America/Sao_Paulo). |

Fonte: Elaborada pelos autores (2026).

### 4.3 Definições e agregação

A vazão é o número de respostas HTTP 200 dividido pela duração da rodada, em segundos. A latência é o intervalo entre o início e a conclusão da chamada no cliente, incluindo fila, encaminhamento e novas tentativas, medido com a função performance.now(). A distribuição conta as respostas finais por instância, e não todas as tentativas. Respostas diferentes de 200 e falhas de transporte contam como erros e não são descartadas.

O p95 é calculado pelo método nearest-rank: após ordenar as n latências, seleciona-se o índice ceil(0,95 × n) - 1. Todas as conclusões da rodada entram no cálculo. O resumo mostra a média da vazão e seu desvio padrão amostral (n - 1) entre as rodadas; a latência resumida é a média dos p95 das rodadas, e não o p95 global. O arquivo JSON conserva os parâmetros e cada requisição, com sequência, início relativo, latência, status, instância e número de tentativas; o CSV contém o resumo por rodada.

### 4.4 Ameaças à validade

Todos os processos executam no mesmo computador, e cliente e balanceador compartilham o host. A carga é sintética, curta, sem escrita em banco de dados e com entrada pequena. Antivírus, outros processos, temporizadores e escalonamento podem alterar os resultados. Os cenários são executados em ordem fixa (uma, três e duas instâncias), o que permite efeito de aquecimento ao longo do experimento, e não há inferência estatística causal. Cinco repetições descrevem a variação local, mas não demonstram desempenho universal. Para estudos mais rigorosos, recomenda-se alternar a ordem e repetir em máquinas independentes.

## 5 RESULTADOS DE DESEMPENHO

### 5.1 Vazão com uma, duas e três instâncias

A Figura 2 e a Tabela 4 mostram a vazão média e a média dos p95 de latência para cada cenário. Com três instâncias, a vazão média foi 321,7 req/s, contra 106,6 req/s com uma: razão de 3,02 vezes, a eficiência relativa calculada como speedup/3 é de aproximadamente 100,6%, valor descritivo sujeito à variação entre rodadas. A ampliação da capacidade concorrente por réplica é coerente com esse aumento. A razão próxima de três descreve esta execução e não demonstra escalabilidade linear para qualquer aplicação.

Figura 2 - Vazão média por número de instâncias (barras de erro: desvio padrão amostral)

![Figura 2](../output/figures/throughput.png)

Fonte: Dados da pesquisa (results/benchmark.json).

Tabela 4 - Vazão, latência e erros por número de instâncias

| Inst. | Vazão média ± DP (req/s) | Fração do limite ideal | Média dos p95 (ms) | Erros / chamadas |
| --- | --- | --- | --- | --- |
| 1 | 106,6 ± 1,1 | 80,0% | 243,9 | 0 / 1.200 |
| 2 | 212,9 ± 2,6 | 79,9% | 125,7 | 0 / 1.200 |
| 3 | 321,7 ± 13,1 | 80,4% | 84,3 | 0 / 1.200 |

Fonte: Dados da pesquisa (results/benchmark.json); limite ideal de 4 / 0,030 req/s por instância.

Em relação ao limite analítico da Seção 4.1, a vazão observada ficou em torno de 80% do ideal nos três cenários, valores compatíveis com uma sobrecarga relativa semelhante, embora o experimento não isole suas causas. Com duas instâncias, a média foi 212,9 req/s. A retirada de B reduziu a capacidade observada em 33,8% em relação ao cenário de três instâncias, mas o atendimento continuou sem erro nas rodadas medidas. Esse cenário já está estabilizado após a retirada do processo.

### 5.2 Distribuição das requisições

Cada rodada estável de 240 chamadas retornou A/B/C = 80/80/80 com três instâncias e 120/0/120 com duas. A Tabela 5 mostra todas as rodadas; a distribuição conta respostas finais, não todas as tentativas.

Tabela 5 - Resultados de cada rodada do benchmark

| Cenário | Rod. | Vazão (req/s) | Média (ms) | p50 (ms) | p95 (ms) | p99 (ms) | A / B / C |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 instância | 1 | 107,7 | 212,8 | 222,2 | 236,0 | 239,5 | 240 / 0 / 0 |
| 1 instância | 2 | 105,0 | 216,6 | 224,7 | 249,0 | 253,7 | 240 / 0 / 0 |
| 1 instância | 3 | 106,8 | 216,0 | 224,8 | 240,1 | 253,4 | 240 / 0 / 0 |
| 1 instância | 4 | 106,2 | 216,3 | 223,0 | 243,8 | 245,9 | 240 / 0 / 0 |
| 1 instância | 5 | 107,5 | 213,7 | 217,2 | 250,4 | 250,8 | 240 / 0 / 0 |
| 2 instâncias | 1 | 208,9 | 110,0 | 111,3 | 129,2 | 136,6 | 120 / 0 / 120 |
| 2 instâncias | 2 | 213,9 | 107,8 | 106,5 | 126,3 | 126,9 | 120 / 0 / 120 |
| 2 instâncias | 3 | 215,5 | 107,5 | 110,9 | 119,0 | 120,5 | 120 / 0 / 120 |
| 2 instâncias | 4 | 211,8 | 109,9 | 110,6 | 126,2 | 131,6 | 120 / 0 / 120 |
| 2 instâncias | 5 | 214,6 | 108,2 | 107,6 | 127,7 | 129,8 | 120 / 0 / 120 |
| 3 instâncias | 1 | 309,1 | 75,8 | 77,4 | 87,0 | 96,5 | 80 / 80 / 80 |
| 3 instâncias | 2 | 337,3 | 69,2 | 70,4 | 76,7 | 80,4 | 80 / 80 / 80 |
| 3 instâncias | 3 | 308,3 | 75,2 | 76,9 | 88,0 | 89,2 | 80 / 80 / 80 |
| 3 instâncias | 4 | 322,3 | 72,7 | 73,3 | 84,7 | 92,0 | 80 / 80 / 80 |
| 3 instâncias | 5 | 331,7 | 70,7 | 71,0 | 85,0 | 86,3 | 80 / 80 / 80 |
| Falha | 1 | 214,4 | 109,2 | 110,3 | 147,7 | 166,1 | 290 / 20 / 290 |
| Recuperação | 1 | 337,7 | 35,5 | 34,7 | 38,9 | 39,1 | 20 / 20 / 20 |

Fonte: Dados da pesquisa (results/benchmark.csv).

### 5.3 Latência

A média dos p95 caiu de 243,9 ms com uma instância para 125,7 ms com duas e 84,3 ms com três (Figura 3), acompanhando a redução da espera em fila.

Figura 3 - Média dos p95 de latência por rodada, medida no cliente

![Figura 3](../output/figures/latencia.png)

Fonte: Dados da pesquisa (results/benchmark.json).

## 6 FALHA E RECUPERAÇÃO

### 6.1 Falha durante a carga

Para simular a falha, o experimento envia 600 chamadas com concorrência 24 e, depois de pelo menos 60 conclusões, encerra de fato o processo da instância B. A solicitação ocorreu em 188,3 ms e o encerramento foi observado em 196,0 ms desde o início da carga. Houve 8 chamadas com nova tentativa e nenhum erro do cliente: as chamadas que chegaram a B antes da detecção foram repetidas de forma transparente em A ou C, e as instâncias A e C concluíram as chamadas restantes. A Tabela 6 resume a rodada.

### 6.2 Recuperação

Após o reinício do processo e a verificação de saúde, B voltou ao anel: cada nó respondeu a 20 das 60 chamadas. A recuperação usa concorrência 12 e não permite comparar diretamente sua vazão aos cenários de concorrência 24. A execução demonstra a recuperação de uma falha de processo, mas não garante ausência de erro em qualquer falha.

Tabela 6 - Falha durante a carga e recuperação

| Métrica | Falha durante a carga | Recuperação |
| --- | --- | --- |
| Chamadas / erros | 600 / 0 | 60 / 0 |
| Sucessos A / B / C | 290 / 20 / 290 | 20 / 20 / 20 |
| Chamadas repetidas | 8 | 0 |
| p95 da rodada (ms) | 147,7 | 38,9 |

Fonte: Dados da pesquisa (results/benchmark.json).

### 6.3 Demonstração interativa

O painel permite reproduzir a falha de forma visual. Com as três instâncias ativas, o envio de 12 requisições distribui as respostas em A/B/C = 4/4/4. Desligando B, o processo é encerrado de verdade e, depois que B aparece como indisponível, uma nova rodada resulta em 6/0/6. Ao reiniciar B e aguardar sua volta, a distribuição retorna a 4/4/4. Se todas as instâncias forem encerradas, as chamadas recebem HTTP 503.

## 7 VALIDAÇÃO E REPRODUÇÃO

### 7.1 Testes automatizados

A suíte usa o módulo node:test com requisições HTTP reais. O teste de integração inicia três processos e verifica PIDs diferentes, encerramento e reinício. A suíte contém 13 testes; o registro da última execução está em results/tests.txt. A Tabela 7 resume o que cada grupo de verificações exige.

Tabela 7 - Verificações automatizadas e resultado exigido

| Verificação | Resultado exigido pelo teste |
| --- | --- |
| Round Robin | Sequência A/B/C por três ciclos; 90 chamadas concorrentes com 30 respostas por nó. |
| Stateless | Mesmo cálculo completo em três réplicas, sem cookie de sessão. |
| Falhas e recuperação | Retry antes do probe, timeout de upstream, 5xx, recuperação periódica e 503 sem nós. |
| Validação e segurança do retry | JSON e argumentos inválidos; limite de 64 KiB; POST arbitrário não é repetido; 4xx não remove réplica. |
| Processos e painel | Três PIDs, encerramento e reinício, métricas separadas da navegação e bloqueio de origem cruzada. |

Fonte: Elaborada pelos autores (2026).

### 7.2 Integração contínua e organização do repositório

O repositório contém uma ação de verificação no GitHub, que executa a checagem de sintaxe e os testes com Node.js 22 e 24, em Linux e Windows, a cada push e pull request. O Quadro 2 mostra a organização dos diretórios.

Quadro 2 - Organização do repositório

```text
src/        API, balanceador e supervisor
public/     painel web e guia da aplicação
scripts/    benchmark, carga e verificações
tests/      testes de comportamento e integração
results/    dados brutos e registro dos testes
docs/       relatório editável e metodologia
output/     relatório em PDF e figuras
.github/    verificação automática
```

Fonte: Elaborado pelos autores (2026).

### 7.3 Reprodução

O Quadro 3 lista os comandos de reprodução, que exigem Node.js 22 ou superior e nenhuma dependência externa. O benchmark inicia o próprio aglomerado em portas livres, e os resultados substituem os arquivos em results/. A verificação opcional npm run test:ui usa o Chrome sem interface gráfica e cobre os botões, a distribuição e telas de 390 e 1.440 px. Os comandos nativos foram validados em Windows com Node 24, e os testes de sintaxe e de comportamento também passaram no GitHub com Node 22 e 24, em Linux e Windows.

Quadro 3 - Comandos de execução, teste e medição

```text
npm start            # inicia o painel e as instâncias
npm run check        # valida a sintaxe
npm test             # executa os 13 testes
npm run demo         # demonstra os cenários no terminal
npm run benchmark    # substitui os dados em results/
```

Fonte: Elaborado pelos autores (2026).

Com o painel em execução, o Quadro 4 mostra exemplos de chamadas ao balanceador, no formato do PowerShell. A rota /api/info identifica o processo que atendeu; /api/work simula a espera de entrada e saída; /api/calculate recebe a operação e os valores na própria chamada; e /metrics apresenta as métricas do balanceador.

Quadro 4 - Exemplos de chamadas ao balanceador

```text
Invoke-RestMethod http://localhost:8080/api/info
Invoke-RestMethod 'http://localhost:8080/api/work?input=ufu'
Invoke-RestMethod http://localhost:8080/api/calculate `
  -Method Post `
  -ContentType 'application/json' `
  -Body '{"operation":"sum","values":[10,20,30]}'
Invoke-RestMethod http://localhost:8080/metrics
```

Fonte: Elaborado pelos autores (2026).

## 8 CONSIDERAÇÕES FINAIS

### 8.1 Limitações

O balanceador é um ponto único de falha, e os três processos compartilham o mesmo computador. A carga é sintética, as amostras são curtas e a ordem dos cenários é fixa. Temporizadores, aquecimento e outros processos podem afetar os valores. Portanto, os resultados não devem ser extrapolados para CPU intensiva, rede de longa distância ou hosts independentes.

A fila não tem limite global de admissão e a verificação de saúde é um detector simples. Sob saturação, pode haver tempo limite de uma chamada enquanto a rota /health ainda responde. Não há circuit breaker, consenso, banco compartilhado ou autenticação administrativa de produção. O controle de processos serve apenas ao uso local.

### 8.2 Conclusão

Foram medidas 4.260 chamadas, com nenhum erro nesta execução. O serviço distribuiu as requisições, continuou atendendo após a falha de B e reintegrou o processo recuperado. A vazão com três instâncias foi 3,02 vezes a de uma, e a média dos p95 de latência caiu de 243,9 ms para 84,3 ms. A independência entre as chamadas facilitou a substituição da instância sem reconstruir sessão local. Os objetivos do trabalho foram atendidos: há um serviço sem sessão, três instâncias independentes, um balanceador Round Robin, simulação de falha com redirecionamento e medição de vazão e latência com uma, duas e três instâncias.

### 8.3 Trabalhos futuros

Como continuidade, sugere-se: executar as instâncias em máquinas independentes; alternar a ordem dos cenários e ampliar as repetições; comparar o Round Robin com algoritmos que considerem a carga atual de cada instância; replicar o balanceador para eliminar o ponto único de falha; e incluir um disjuntor (circuit breaker) e um limite de admissão na fila, para tratar a saturação.

## REFERÊNCIAS

AZEVEDO, Aleff Arantes Abdala et al. Servidores stateless com balanceamento de carga: repositório do projeto. [S. l.]: GitHub, 2026. Disponível em: https://github.com/AleffAbdala/sd-stateless-balanceamento. Acesso em: 17 dez. 2026.

MOLINOS, Diego Nunes. Sistemas distribuídos: modelos de consistência. Uberlândia: Universidade Federal de Uberlândia, [s.d.a]. Material didático em PDF.

MOLINOS, Diego Nunes. Sistemas distribuídos: consistência global e sincronização. Uberlândia: Universidade Federal de Uberlândia, [s.d.b]. Material didático em PDF.

NODE.JS. Documentação oficial: HTTP, Test runner e Performance measurement APIs. [S. l.]: OpenJS Foundation, [s.d.]. Disponível em: https://nodejs.org/docs/latest-v22.x/api/http.html; https://nodejs.org/docs/latest-v22.x/api/test.html; https://nodejs.org/docs/latest-v22.x/api/perf_hooks.html. Acesso em: 3 dez. 2026.

UNIVERSIDADE FEDERAL DE UBERLÂNDIA. Faculdade de Computação. Sistemas distribuídos: Unidade I, capítulo 1. Uberlândia: UFU, [s.d.a]. Material didático em PDF.

UNIVERSIDADE FEDERAL DE UBERLÂNDIA. Faculdade de Computação. Sistemas distribuídos: Unidade I, capítulo 2. Uberlândia: UFU, [s.d.b]. Material didático em PDF.

UNIVERSIDADE FEDERAL DE UBERLÂNDIA. Faculdade de Computação. Sistemas distribuídos: Unidade I, capítulo 3. Uberlândia: UFU, [s.d.c]. Material didático em PDF.
