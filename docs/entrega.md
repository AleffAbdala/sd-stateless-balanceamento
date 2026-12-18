# Entrega do trabalho

Entrega obrigatória até **18/12/2026**, na tarefa disponibilizada no **Teams**.

Conforme o comunicado do professor Diego Molinos, não haverá apresentação. A avaliação será feita pelo relatório técnico e pela qualidade do artefato de software no GitHub. As notas de apresentação serão redistribuídas entre esses itens; o comunicado não informa os novos percentuais.

## Arquivos para entregar

- Repositório: [AleffAbdala/sd-stateless-balanceamento](https://github.com/AleffAbdala/sd-stateless-balanceamento).
- Relatório final: [PDF](../output/pdf/relatorio-tecnico.pdf).
- Fonte editável: [Word](relatorio-tecnico.docx), acompanhada da [versão Markdown](relatorio-tecnico.md).
- Evidências das medições: [CSV](../results/benchmark.csv) e [JSON com registros individuais](../results/benchmark.json).

O README explica como executar e reproduzir os cenários. O código fica navegável no próprio repositório; não é necessário enviar um ZIP para consultar o trabalho. Anexe o relatório final e inclua o link do repositório na tarefa do Teams. Publicar no GitHub não substitui a submissão no Teams.

## Conferência final

1. Verificar se nomes e matrículas coincidem entre Word, PDF, Markdown, `docs/equipe.json` e README.
2. Abrir o PDF pelo link do README e conferir a paginação do sumário e das listas.
3. Conferir a aprovação dos testes na aba Actions do GitHub.
4. Para reprodução local, usar Node.js 22+ e os comandos abaixo.

```sh
npm start
npm test
npm run demo
npm run benchmark
```

O benchmark substitui os dados locais em `results/`. Não execute o gerador antigo para atualizar o relatório: siga [gerar-relatorio.md](gerar-relatorio.md).

## Evidências para a avaliação

| Item | Evidência |
|---|---|
| Relatório técnico | PDF e Word com fundamento, implementação, método, resultados e limitações |
| Qualidade do GitHub | README, código organizado e verificação automática |
| Reprodutibilidade do artefato | Comandos, ambiente, parâmetros e dados brutos |
| Testes e exemplos do artefato | Suíte automatizada, demonstração pelo terminal e exemplos HTTP |

Os materiais de apresentação existentes são auxiliares. A dispensa da apresentação não elimina os requisitos do projeto: serviço HTTP/REST sem sessão local, três instâncias independentes, Round Robin, falha com redirecionamento e análise de throughput e latência com uma, duas e três instâncias.
