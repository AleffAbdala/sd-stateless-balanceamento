"""Renderiza todas as páginas e uma folha de contato para revisão visual."""
from pathlib import Path
import pymupdf
from PIL import Image, ImageOps, ImageDraw

root = Path(__file__).resolve().parents[1]
out = root / 'tmp/pdf-review'
out.mkdir(parents=True, exist_ok=True)
pdf = pymupdf.open(root / 'output/pdf/relatorio-tecnico.pdf')
thumbs = []
for index, page in enumerate(pdf):
    pix = page.get_pixmap(matrix=pymupdf.Matrix(1.4, 1.4))
    file = out / f'page-{index+1:02d}.png'
    pix.save(file)
    im = Image.open(file).convert('RGB')
    im.thumbnail((298, 423))
    thumb = Image.new('RGB', (322, 458), '#dce1e6')
    thumb.paste(im, ((322-im.width)//2, 12))
    ImageDraw.Draw(thumb).text((13, 439), f'Página {index+1}', fill='#24374e')
    thumbs.append(thumb)
cols = 4
rows = (len(thumbs)+cols-1)//cols
contact = Image.new('RGB', (cols*322, rows*458), 'white')
for index, thumb in enumerate(thumbs):
    contact.paste(thumb, ((index % cols)*322, (index//cols)*458))
contact.save(out / 'contact-sheet.png')
print('Páginas:', len(pdf))
for i, page in enumerate(pdf):
    print(i+1, len(page.get_text()), 'caracteres')
print(out / 'contact-sheet.png')
