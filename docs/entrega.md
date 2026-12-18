# Entrega do trabalho

Prazo informado na ficha: **18/12/2026**.

## Arquivos para entregar

- Repositório: [AleffAbdala/sd-stateless-balanceamento](https://github.com/AleffAbdala/sd-stateless-balanceamento).
- Relatório final: [PDF](../output/pdf/relatorio-tecnico.pdf).
- Fonte editável: [Word](relatorio-tecnico.docx), acompanhada da [versão Markdown](relatorio-tecnico.md).
- Evidências das medições: [CSV](../results/benchmark.csv) e [JSON com registros individuais](../results/benchmark.json).

O README explica como executar e reproduzir os cenários. O código fica navegável no próprio repositório; não é necessário enviar um ZIP para consultar o trabalho. Use o canal de submissão definido pelo professor para entregar o link e o PDF.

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

## Critérios técnicos da ficha

| Critério | Peso original | Evidência |
|---|---:|---|
| Relatório técnico | 35% | PDF e Word com fundamento, implementação, método, resultados e limitações |
| Qualidade do GitHub | 15% | README, código organizado e verificação automática |
| Reprodutibilidade | 15% | Comandos, ambiente, parâmetros e dados brutos |
| Testes e exemplos | 15% | Suíte automatizada, demonstração pelo terminal e exemplos HTTP |

Os pesos acima foram transcritos sem redistribuição; os critérios técnicos somam 80% da ficha original.
