"""Exporta o conteúdo editável do Word sem substituir o PDF ou as medições."""
from pathlib import Path
from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph

ROOT = Path(__file__).resolve().parents[1]
source = ROOT / 'docs/relatorio-tecnico.docx'
target = ROOT / 'docs/relatorio-tecnico.md'
doc = Document(source)
out = ['<!-- Conteúdo exportado de docs/relatorio-tecnico.docx. O Word é a fonte principal. -->', '']
chapter = 0
section = 0
image = 0
figures = ['arquitetura.png', 'throughput.png', 'latencia.png']

def cell_text(cell):
    return cell.text.strip().replace('|', '\\|').replace('\n', '<br>')

for element in doc.element.body:
    if element.tag.endswith('}p'):
        paragraph = Paragraph(element, doc)
        text = paragraph.text.strip()
        style = paragraph.style.name.lower() if paragraph.style else ''
        if style.startswith(('toc ', 'contents ', 'índice')):
            continue
        if element.xpath('.//a:blip'):
            if image < len(figures):
                out.extend([f'![Figura {image + 1}](../output/figures/{figures[image]})', ''])
                image += 1
            continue
        if not text:
            continue
        if style in ['heading 1', 'título 1']:
            if text.upper() == 'REFERÊNCIAS':
                out.extend(['## REFERÊNCIAS', ''])
            else:
                chapter += 1
                section = 0
                out.extend([f'## {chapter} {text}', ''])
        elif style in ['heading 2', 'título 2']:
            section += 1
            out.extend([f'### {chapter}.{section} {text}', ''])
        elif text not in ['LISTA DE FIGURAS', 'LISTA DE TABELAS', 'LISTA DE QUADROS', 'SUMÁRIO'] and not element.xpath('.//w:instrText[contains(., "PAGEREF")]'):
            out.extend([text, ''])
    elif element.tag.endswith('}tbl'):
        table = Table(element, doc)
        if len(table.columns) == 1:
            out.extend(['```text', '\n'.join(row.cells[0].text for row in table.rows).strip(), '```', ''])
        else:
            rows = [[cell_text(cell) for cell in row.cells] for row in table.rows]
            if rows:
                out.append('| ' + ' | '.join(rows[0]) + ' |')
                out.append('| ' + ' | '.join('---' for _ in rows[0]) + ' |')
                out.extend('| ' + ' | '.join(row) + ' |' for row in rows[1:])
                out.append('')

target.write_text('\n'.join(out), encoding='utf-8')
print(f'Markdown atualizado a partir do Word: {target}')
