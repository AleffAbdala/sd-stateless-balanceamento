"""Proteção contra a sobrescrita do relatório revisado pelo modelo antigo."""
raise SystemExit(
    'O gerador antigo foi desativado e nenhum arquivo foi alterado.\n'
    'A fonte oficial é docs/relatorio-tecnico.docx. Atualize os campos no Word '
    'e exporte para output/pdf/relatorio-tecnico.pdf.\n'
    'Para sincronizar o Markdown, execute scripts/export_word_markdown.py.\n'
    'Instruções: docs/gerar-relatorio.md.'
)
