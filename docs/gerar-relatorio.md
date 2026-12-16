# Atualizar o relatório após novas medições

O sistema, os testes e o benchmark usam somente módulos nativos do Node. A geração do PDF é uma etapa editorial separada, feita em Python 3.11+.

```sh
python -m venv .venv
```

Ative o ambiente virtual pelo procedimento da sua plataforma e instale:

```sh
python -m pip install -r scripts/requirements-docs.txt
npm run benchmark
python scripts/generate_report.py
```

O gerador lê `results/benchmark.json` e produz `docs/relatorio-tecnico.md`, `docs/resultados-resumo.json`, gráficos em `output/figures/` e `output/pdf/relatorio-tecnico.pdf`. Também atualiza a tabela do README e os resultados em `/presentation`. A geração não executa o benchmark automaticamente.

Os nomes e as matrículas da capa ficam em `docs/equipe.json`. Preencha as matrículas nesse arquivo e rode o gerador para atualizar o PDF e a fonte Markdown juntos.

O PDF usa a fonte Verdana do Windows quando disponível e DejaVu Sans em Linux. Se nenhuma existir, usa Helvetica. Os dados e fontes estão explicitados no relatório. `scripts/render_report.py` produz imagens de conferência em `tmp/pdf-review/`; a revisão visual deve ser refeita após mudanças de conteúdo.

Os arquivos de `results/` incluídos registram a execução local do projeto. A execução da aplicação usa apenas Node.js; o Python é necessário somente para gerar novamente o relatório.
