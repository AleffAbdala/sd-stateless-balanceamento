# Perguntas para a arguição

**Por que esse servidor é stateless se existe uma fila em memória?** A fila regula capacidade da instância. Não é um contexto de cliente necessário à próxima requisição. Cada operação contém seus argumentos completos. TCP também mantém estado sem tornar a API stateful, conforme capítulo 3, p. PDF 62-63.

**Por que não usar sticky sessions?** Não há sessão local a preservar. A afinidade limitaria a redistribuição e não resolveria perda do estado na falha. Ver capítulo 3, p. PDF 66.

**Round Robin é concorrente?** As chamadas de rede são concorrentes, mas a escolha do índice ocorre sincronamente no event loop. O cursor avança antes de qualquer `await`, evitando uma disputa assíncrona no mesmo processo do balanceador.

**E se B falhar depois do health check?** A tentativa pode falhar por conexão ou timeout. O balanceador marca B indisponível e tenta outro nó quando a operação permite retry. O probe é um detector imperfeito, não uma garantia de que o próximo acesso funcionará.

**Por que retry de POST pode ser perigoso?** A primeira execução pode ter produzido efeito antes de a resposta se perder. Repeti-la pode duplicar um pagamento. Aqui `/api/calculate` é uma função pura e pode ser repetida; um POST arbitrário não pode. Efeitos colaterais exigiriam chave de idempotência e deduplicação persistente.

**Há execução exatamente uma vez?** Não. O timeout deixa ambíguo se o servidor concluiu. A operação pura conserva o mesmo resultado, mas isso não prova uma única execução.

**O balanceador redireciona com HTTP 302?** Não. Ele é um proxy reverso: encaminha internamente a chamada e devolve a resposta. “Redirecionar” aqui descreve escolher outro upstream, sem expor uma mudança de URL ao cliente.

**Os três servidores são realmente independentes?** São três PIDs, cada um com memória e porta próprias. Compartilham o host físico e o sistema operacional. O teste verifica PIDs diferentes; não se afirma independência de host ou resistência à falha do computador inteiro.

**Por que três instâncias aumentam o throughput?** A carga tem capacidade de quatro operações simultâneas por réplica. Novas réplicas ampliam essa capacidade. Custos de encaminhamento e escalonamento impedem presumir ganho exatamente linear. A conclusão vale para a configuração medida.

**Por que simular 30 ms?** Para uma experiência curta e reproduzível de I/O com filas e capacidade por réplica. Não é uma medição de cálculo intensivo nem uma previsão de aplicação em produção.

**O que p95 significa?** Pelo método nearest-rank, pelo menos 95% das conclusões da amostra ficam até esse valor. A latência do cliente inclui fila e retries. O relatório informa a média dos p95 das rodadas, não o p95 global combinado.

**As métricas do painel são iguais às do relatório?** Não necessariamente. O painel mostra p95 do balanceador nas últimas 5.000 chamadas; a rodada do painel calcula o p95 no navegador. O benchmark usa um cliente Node separado e gera o conjunto usado no relatório. Todos indicam o escopo da medição.

**Qual é o modelo de consistência?** Não há dados de negócio mutáveis compartilhados; as operações são puras. Portanto, não se implementou consenso, consistência eventual ou replicação de banco. Replicar o executável não resolve consistência de futuras escritas.

**Por que não usar Lamport ou NTP entre os workers?** Não há ordenação causal compartilhada exigida pela operação. A latência é medida com relógio monotônico em um cliente, sem subtrair relógios remotos. Timestamps de logs ajudam a leitura, mas não estabelecem uma ordem causal global.

**O que acontece se todas as instâncias falham?** O balanceador retorna HTTP 503 e `Retry-After: 1`. Não fabrica resposta de sucesso.

**Qual é o maior limite de disponibilidade?** O balanceador é único e todos os processos locais compartilham um host. Uma evolução exigiria balanceadores redundantes, descoberta/configuração compartilhada e nós em máquinas diferentes.

**O projeto é seguro para publicar como serviço?** É um laboratório local. O supervisor escuta em loopback e bloqueia comandos com origem cruzada, mas não oferece autenticação de administração de produção. O Compose não disponibiliza o controle de processos pelo painel.
