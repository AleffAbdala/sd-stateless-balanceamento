# Servidores Stateless com Balanceamento de Carga

Trabalho de Sistemas Distribuídos — UFU / Faculdade de Computação.  
Professor: Dr. Diego Nunes Molinos · Avaliação: 18/12/2026.

Repositório: [AleffAbdala/sd-stateless-balanceamento](https://github.com/AleffAbdala/sd-stateless-balanceamento).

Entrega: relatório técnico e link do GitHub na tarefa do **Teams até 18/12/2026**. Conforme o comunicado do professor, a apresentação foi dispensada e suas notas serão redistribuídas entre o relatório e o artefato de software.

O projeto executa três servidores HTTP em processos separados e um balanceador Round Robin. Cada requisição contém os dados necessários para ser atendida por qualquer instância, sem sessão local. Quando um servidor falha, o balanceador encaminha as próximas chamadas aos demais.

## Executar

Requisito: **Node.js 22 ou superior**. A aplicação usa apenas módulos nativos; não exige instalar pacotes.

```sh
npm start
```

Abra **http://localhost:8080**. O balanceador usa a porta 8080 e as instâncias usam 3001, 3002 e 3003. Deixe o terminal aberto e encerre com `Ctrl+C`.

## Demonstrar a distribuição e uma falha

1. No painel, envie 12 requisições. A distribuição esperada é A/B/C = **4/4/4**.
2. Desligue B pelo botão **Desligar**. O processo é encerrado de verdade.
3. Aguarde B ficar offline e repita: A/B/C = **6/0/6**.
4. Inicie B, aguarde online e repita: A/B/C = **4/4/4**.

O [guia da apresentação](http://localhost:8080/presentation) reúne arquitetura, resultados e sequência da demonstração. A alternativa pelo terminal é `npm run demo`.

## Testar e medir

```sh
npm run check        # sintaxe
npm test             # 13 testes de comportamento e integração
npm run demo         # distribuição, falha, recuperação e HTTP 503
npm run benchmark    # throughput e latência com 1, 2 e 3 instâncias
```

O benchmark inicia seu próprio cluster em portas livres. Mede cinco rodadas de 240 chamadas por cenário, concorrência 24 e aquecimento de 36 chamadas. Também encerra B durante uma carga de 600 chamadas e verifica sua recuperação.

Os resultados ficam em [results/benchmark.csv](results/benchmark.csv) e [results/benchmark.json](results/benchmark.json). Uma nova execução substitui esses arquivos; [atualize o relatório](docs/gerar-relatorio.md) se for usar as novas medições.

## Resultados incluídos

<!-- RESUMO:INICIO -->
| Instâncias disponíveis | Throughput médio (req/s) | Média dos p95 (ms) | Erros / chamadas |
|---|---:|---:|---:|
| 1 | 106,6 | 243,9 | 0 / 1.200 |
| 2 | 212,9 | 125,7 | 0 / 1.200 |
| 3 | 321,7 | 84,3 | 0 / 1.200 |

Medições de 03/12/2026. Na rodada de falha durante tráfego, houve 600 sucessos em 600 chamadas, 0 erros e 8 chamadas com outra tentativa. Os parâmetros e a análise estão no relatório.
<!-- RESUMO:FIM -->

**Escopo da medição:** todos os processos rodam no mesmo computador. Cada instância simula I/O de 30 ms, com até quatro operações simultâneas. Os resultados descrevem essa carga; não são um benchmark de CPU ou de máquinas independentes.

## Implementação

```text
Cliente → balanceador :8080 → A :3001
                           → B :3002
                           → C :3003
```

- [src/worker.js](src/worker.js): API sem sessão local e limite de concorrência por instância.
- [src/balancer.js](src/balancer.js): Round Robin, verificações de saúde, timeout, retry e métricas.
- [src/cluster.js](src/cluster.js): inicia, encerra e reinicia os processos.
- `public/`: painel e guia de apresentação; `tests/` e `scripts/`: testes e experimentos.

O balanceador consulta `/health` a cada 500 ms. Falhas de conexão, timeout de 1.200 ms ou respostas 5xx retiram a instância da seleção. Uma verificação bem-sucedida permite sua volta. GET e o cálculo puro permitem retry; POST arbitrário não é repetido automaticamente.

## Exemplos de API

```powershell
Invoke-RestMethod http://localhost:8080/api/info
Invoke-RestMethod 'http://localhost:8080/api/work?input=ufu'
Invoke-RestMethod http://localhost:8080/api/calculate -Method Post -ContentType 'application/json' -Body '{"operation":"sum","values":[10,20,30]}'
Invoke-RestMethod http://localhost:8080/metrics
```

`/api/info` identifica o processo; `/api/work` simula I/O; `/api/calculate` aceita `sum`, `mean` e `max`. As respostas encaminhadas incluem `X-Instance-Id`, `X-Request-Id` e `X-Attempts`.

## Relatório e documentação

- [Relatório final em PDF](output/pdf/relatorio-tecnico.pdf), [Word editável](docs/relatorio-tecnico.docx) e [versão em Markdown](docs/relatorio-tecnico.md). O Word é a fonte principal da versão revisada.
- [Como entregar](docs/entrega.md): arquivos para o GitHub e para o professor.
- [Roteiro de apresentação](docs/roteiro-apresentacao.md) e [perguntas para a arguição](docs/arguicao.md).
- [Metodologia](docs/metodologia.md) e [relação com os slides](docs/relacao-com-slides.md).

Limites: o balanceador é único; os processos compartilham o host; não há banco de dados nem escrita compartilhada. A fila, as métricas e o TCP têm estado operacional, mas não armazenam sessão de cliente. O controle de processos é apenas para uso local.

A [verificação automática no GitHub](https://github.com/AleffAbdala/sd-stateless-balanceamento/actions) executa os testes com Node 22/24 em Linux/Windows.

## Integrantes

| Integrante | Matrícula |
|---|---|
| Aleff Arantes Abdala Azevedo | 12411BSI398 |
| Ana Roling Silvério | 12021BSI248 |
| Henrique Costa Fernandes de Sousa | 11821BSI263 |
| Pedro Henrique da Silva Oliveira | 12521BSI235 |
| Thiago dos Santos Duraes | 12411BSI339 |
