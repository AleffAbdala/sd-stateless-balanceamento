# Atualização do relatório revisado

A fonte principal é [relatorio-tecnico.docx](relatorio-tecnico.docx). O [PDF final](../output/pdf/relatorio-tecnico.pdf) e o [Markdown](relatorio-tecnico.md) devem corresponder a esse Word.

**O modelo antigo de `scripts/generate_report.py` foi desativado.** Executar esse comando agora apenas mostra uma orientação e encerra, sem sobrescrever o PDF, o Word, o Markdown ou os resultados.

## Editar texto, participantes ou matrículas

1. Edite `docs/relatorio-tecnico.docx` e, para os participantes, mantenha `docs/equipe.json` e a tabela do README consistentes.
2. Atualize o sumário, os campos das listas e a paginação no Word. No Windows, selecione tudo e pressione F9; no sumário, escolha atualizar o índice inteiro.
3. Exporte o Word para `output/pdf/relatorio-tecnico.pdf`.
4. Confira visualmente as páginas, em especial sumário, tabelas e figuras.

Para sincronizar o Markdown com o conteúdo do Word, instale as dependências editoriais e execute:

```sh
python -m pip install -r scripts/requirements-docs.txt
python scripts/export_word_markdown.py
```

Esse exportador altera apenas `docs/relatorio-tecnico.md`. Ele não gera outro modelo de relatório nem altera o PDF.

## Alterar as medições

`npm run benchmark` substitui os arquivos de `results/`. Ele não atualiza automaticamente o relatório revisado. Caso use novas medições, confira e atualize as tabelas, os gráficos e a análise no Word antes de exportar novamente o PDF.

Os resultados incluídos na entrega são os de 03/12/2026. A versão final conserva esses dados, com registros por requisição no JSON e por rodada no CSV. Resultados adicionais só devem entrar no relatório acompanhados dos respectivos registros.

O aplicativo, os testes e o benchmark continuam exigindo apenas Node.js 22+. O Python é uma ferramenta editorial opcional para o Markdown e para a conferência do PDF.
