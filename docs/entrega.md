# O que entregar

## GitHub

Repositório publicado: [AleffAbdala/sd-stateless-balanceamento](https://github.com/AleffAbdala/sd-stateless-balanceamento). Os arquivos estão disponíveis diretamente no repositório.

Extraia **`output/entrega-sd.zip`** e publique o conteúdo extraído na raiz do repositório do grupo. Esse pacote contém código, testes, README, resultados, relatório e roteiro. Não envie apenas o ZIP como um arquivo dentro do repositório: o código precisa ficar navegável.

O pacote inclui código, testes, dados das medições, relatório, guia de apresentação e arquivos necessários para reproduzir os resultados. Os materiais auxiliares locais ficam fora da entrega.

Depois de publicar, confira se o README abre, se os links para o relatório e os dados funcionam e se a ação **Verificação** termina sem erros. Em outro computador com Node 22+, os comandos de reprodução são:

```sh
npm start
npm test
npm run demo
npm run benchmark
```

## Professor

Entregue o **relatório em `output/pdf/relatorio-tecnico.pdf`** e o **link do repositório**, conforme o canal definido na turma. Se o canal pedir um arquivo único, use `entrega-sd.zip`.

Para a apresentação, execute `npm start` e abra `/presentation` e o painel em duas abas. Use o [roteiro](roteiro-apresentacao.md) para ensaiar. O guia funciona localmente e pode ser impresso pelo navegador.

## Conferência pela ficha

| Critério | Peso | Onde verificar |
|---|---:|---|
| Relatório técnico | 35% | PDF: fundamento, arquitetura, método, análise de throughput/latência e falhas |
| Qualidade do GitHub | 15% | Código navegável, README, organização e CI |
| Reprodutibilidade | 15% | Node 22+, comandos documentados, parâmetros e dados brutos |
| Testes e exemplos | 15% | `npm test`, `npm run demo` e exemplos HTTP do README |
| Material da apresentação | 10% | `/presentation`, resultados visíveis e roteiro |
| Demonstração e arguição | 10% | Distribuição 4/4/4, falha 6/0/6, recuperação e explicação pelo grupo |

## Pendências do grupo

1. Conferir os nomes e preencher as matrículas na capa antes da submissão.
2. Conferir a verificação automática na aba Actions e compartilhar o link do repositório com o professor.
3. Ensaiar no computador da apresentação, inclusive o caso de falha e as perguntas de arguição.

As medições incluídas são de 03/12/2026. Se forem substituídas, atualize o relatório e o resumo da apresentação juntos. O gerador descrito em [gerar-relatorio.md](gerar-relatorio.md) atualiza os três.
