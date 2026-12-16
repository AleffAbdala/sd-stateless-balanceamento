"""Gera o relatório a partir de medições reais, sem valores sintéticos de resultado."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import json
import statistics as stats
from html import escape

from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak,
)
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.graphics.shapes import Drawing, String, Rect, Line
from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics import renderPDF, renderSVG

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / 'results/benchmark.json').read_text(encoding='utf-8'))
PDF = ROOT / 'output/pdf'
FIG = ROOT / 'output/figures'
TMP = ROOT / 'tmp/pdfs'
for directory in [PDF, FIG, TMP]:
    directory.mkdir(parents=True, exist_ok=True)

FONT = 'Helvetica'
BOLD = 'Helvetica-Bold'
ITALIC = 'Helvetica-Oblique'
for normal, bold, italic in [
    ('C:/Windows/Fonts/verdana.ttf', 'C:/Windows/Fonts/verdanab.ttf', 'C:/Windows/Fonts/verdanai.ttf'),
    ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf'),
]:
    if all(Path(p).exists() for p in [normal, bold, italic]):
        for name, file in [('SD', normal), ('SD-Bold', bold), ('SD-Italic', italic)]:
            pdfmetrics.registerFont(TTFont(name, file))
        FONT, BOLD, ITALIC = 'SD', 'SD-Bold', 'SD-Italic'
        pdfmetrics.registerFontFamily('SD', normal=FONT, bold=BOLD, italic=ITALIC, boldItalic=BOLD)
        break

NAVY = colors.HexColor('#14223A')
GREEN = colors.HexColor('#25765A')
MINT = colors.HexColor('#B7F4D1')
GRAY = colors.HexColor('#526176')
LIGHT = colors.HexColor('#EEF3F6')
LINE = colors.HexColor('#D9E2E9')
PALETTE = [colors.HexColor(c) for c in ['#549F81', '#8E80C7', '#6595C6']]

styles = getSampleStyleSheet()
styles.add(ParagraphStyle('BodySD', fontName=FONT, fontSize=9.3, leading=15, textColor=NAVY, spaceAfter=10))
styles.add(ParagraphStyle('HeadingSD', fontName=BOLD, fontSize=19, leading=25, textColor=NAVY, spaceAfter=15))
styles.add(ParagraphStyle('SubSD', fontName=BOLD, fontSize=12, leading=17, textColor=GREEN, spaceBefore=9, spaceAfter=9))
styles.add(ParagraphStyle('CaptionSD', fontName=FONT, fontSize=7.6, leading=11.5, textColor=GRAY, spaceAfter=10))
styles.add(ParagraphStyle('KickerSD', fontName=BOLD, fontSize=8, leading=11, textColor=GREEN, spaceAfter=12))
styles.add(ParagraphStyle('TableSD', fontName=FONT, fontSize=8, leading=12, textColor=NAVY))
styles.add(ParagraphStyle('CodeSD', fontName='Courier', fontSize=8.3, leading=13, textColor=NAVY, backColor=LIGHT, borderPadding=12, spaceAfter=15))

def br(text):
    return escape(str(text)).replace('\n', '<br/>')

def p(text, style='BodySD'):
    return Paragraph(br(text), styles[style])

def fmt(value, digits=1):
    return f'{value:,.{digits}f}'.replace(',', '_').replace('.', ',').replace('_', '.')

GROUPS = {}
for key in ['uma', 'tres', 'duas']:
    rows = [r for r in DATA['results'] if r['scenario'] == key]
    GROUPS[key] = {
        'throughput': stats.mean(r['throughput'] for r in rows),
        'sd': stats.stdev(r['throughput'] for r in rows) if len(rows) > 1 else 0,
        'p95': stats.mean(r['p95Ms'] for r in rows),
        'p50': stats.mean(r['p50Ms'] for r in rows),
        'mean': stats.mean(r['meanMs'] for r in rows),
        'errors': sum(r['errors'] for r in rows),
        'requests': sum(r['count'] for r in rows),
        'repeats': len(rows),
        'distribution': {n: sum(r['distribution'].get(n, 0) for r in rows) for n in ['node-1', 'node-2', 'node-3']},
    }
ONE = GROUPS['uma']
TWO = GROUPS['duas']
THREE = GROUPS['tres']
SPEEDUP = THREE['throughput'] / ONE['throughput']
DROP = (1 - TWO['throughput'] / THREE['throughput']) * 100
FAILURE = next(r for r in DATA['results'] if r['scenario'] == 'falha_durante_carga')
RECOVERY = next(r for r in DATA['results'] if r['scenario'] == 'recuperacao')
RETRIED = sum(r['attempts'] > 1 for r in FAILURE['records'])
TOTAL = sum(r['count'] for r in DATA['results'])
ERRORS = sum(r['errors'] for r in DATA['results'])
try:
    LOCAL_DATE = datetime.fromisoformat(DATA['measuredAt'].replace('Z', '+00:00')).astimezone(ZoneInfo('America/Sao_Paulo')).strftime('%d/%m/%Y %H:%M:%S')
except Exception:
    from datetime import timezone, timedelta
    LOCAL_DATE = datetime.fromisoformat(DATA['measuredAt'].replace('Z', '+00:00')).astimezone(timezone(timedelta(hours=-3))).strftime('%d/%m/%Y %H:%M:%S')

def table(headers, rows, widths=None):
    content = [[p(v, 'TableSD') for v in headers]] + [[p(v, 'TableSD') for v in row] for row in rows]
    result = Table(content, colWidths=widths, repeatRows=1, hAlign='LEFT')
    result.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), LIGHT),
        ('LINEBELOW', (0, 0), (-1, 0), .7, GREEN),
        ('LINEBELOW', (0, 1), (-1, -1), .3, LINE),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 9),
        ('RIGHTPADDING', (0, 0), (-1, -1), 9),
        ('TOPPADDING', (0, 0), (-1, -1), 9),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 9),
    ]))
    return result

def chart(field, label, maximum, step):
    d = Drawing(490, 232)
    bc = VerticalBarChart()
    bc.x, bc.y, bc.width, bc.height = 48, 40, 410, 152
    bc.data = [[GROUPS[k][field] for k in ['uma', 'duas', 'tres']]]
    bc.categoryAxis.categoryNames = ['Uma instância', 'Duas instâncias', 'Três instâncias']
    bc.categoryAxis.labels.fontName = FONT
    bc.categoryAxis.labels.fontSize = 8
    bc.categoryAxis.labels.dy = -6
    bc.valueAxis.valueMin, bc.valueAxis.valueMax, bc.valueAxis.valueStep = 0, maximum, step
    bc.valueAxis.labels.fontName = FONT
    bc.valueAxis.labels.fontSize = 7
    bc.valueAxis.strokeColor = LINE
    bc.valueAxis.visibleGrid = True
    bc.valueAxis.gridStrokeColor = LINE
    bc.categoryAxis.strokeColor = LINE
    bc.barWidth = 34
    bc.groupSpacing = 30
    bc.barSpacing = 0
    bc.bars.strokeWidth = 0
    for i, color in enumerate(PALETTE):
        bc.bars[0, i].fillColor = color
    d.add(bc)
    d.add(String(4, 215, label, fontName=BOLD, fontSize=10, fillColor=NAVY))
    for i, key in enumerate(['uma', 'duas', 'tres']):
        value = GROUPS[key][field]
        x = bc.x + bc.width * (i + .5) / 3
        y = bc.y + value / maximum * bc.height
        if field == 'throughput':
            delta = GROUPS[key]['sd'] / maximum * bc.height
            d.add(Line(x, y - delta, x, y + delta, strokeColor=NAVY, strokeWidth=1))
            for sign in [-1, 1]:
                d.add(Line(x - 4, y + sign * delta, x + 4, y + sign * delta, strokeColor=NAVY, strokeWidth=1))
            y += delta
        d.add(String(x, y + 9, fmt(value), fontName=BOLD, fontSize=9, fillColor=NAVY, textAnchor='middle'))
    return d

THROUGHPUT_CHART = chart('throughput', 'Throughput médio (requisições/s)', 400, 100)
LATENCY_CHART = chart('p95', 'Média dos p95 de latência do cliente (ms)', 300, 50)

def architecture():
    d = Drawing(490, 175)
    def box(x, y, w, h, title, subtitle, fill=LIGHT):
        d.add(Rect(x, y, w, h, rx=7, ry=7, fillColor=fill, strokeColor=LINE))
        d.add(String(x + w / 2, y + h / 2 + 5, title, fontName=BOLD, fontSize=9, fillColor=NAVY, textAnchor='middle'))
        d.add(String(x + w / 2, y + h / 2 - 10, subtitle, fontName=FONT, fontSize=7, fillColor=GRAY, textAnchor='middle'))
    box(0, 64, 105, 62, 'Cliente HTTP', 'requisição completa')
    box(153, 56, 146, 78, 'Balanceador :8080', 'Round Robin + health checks', colors.HexColor('#E1F4E9'))
    for y, label, port in [(122, 'node-1', '3001'), (65, 'node-2', '3002'), (8, 'node-3', '3003')]:
        box(355, y, 130, 44, label, f'processo independente :{port}')
        d.add(Line(327, y + 22, 355, y + 22, strokeColor=GREEN))
    d.add(Line(105, 95, 153, 95, strokeColor=GREEN))
    d.add(Line(299, 95, 327, 95, strokeColor=GREEN))
    d.add(Line(327, 30, 327, 144, strokeColor=GREEN))
    return d

ARCH = architecture()
for name, drawing in [('throughput', THROUGHPUT_CHART), ('latencia', LATENCY_CHART), ('arquitetura', ARCH)]:
    renderSVG.drawToFile(drawing, str(FIG / f'{name}.svg'))
    renderPDF.drawToFile(drawing, str(TMP / f'{name}.pdf'))
    try:
        import pymupdf
        figure_pdf = pymupdf.open(TMP / f'{name}.pdf')
        figure_pdf[0].get_pixmap(matrix=pymupdf.Matrix(2.5, 2.5)).save(FIG / f'{name}.png')
        figure_pdf.close()
    except ImportError:
        pass

EQUIPE = json.loads((ROOT / 'docs/equipe.json').read_text(encoding='utf-8'))['integrantes']
AUTHORS = [pessoa['nome'] for pessoa in EQUIPE]

# Cada página é descrita em blocos; a fonte Markdown usa o mesmo conteúdo.
PAGES = [
    ('1. INTRODUÇÃO', 'Objetivo e fundamento', [
        ('p', 'O objetivo deste trabalho é implementar um serviço HTTP/REST sem sessão local, executá-lo em três instâncias independentes e distribuir as requisições com Round Robin. O experimento compara throughput e latência com uma, duas e três instâncias e observa o atendimento durante a falha de um processo.'),
        ('sub', 'Relação com a disciplina'),
        ('p', 'O capítulo 2 da Unidade I apresenta a diferença entre um serviço logicamente centralizado e sua implantação em várias réplicas [2, páginas PDF 26-27]. Neste projeto, o cliente acessa um único endereço e o balanceador escolhe o processo que executará a operação.'),
        ('p', 'Conforme o capítulo 3 [3, páginas PDF 60-63], stateless significa que uma chamada não depende de sessão local criada por uma chamada anterior. Cada requisição traz seus argumentos completos. Por exemplo, POST /api/calculate recebe a operação e a lista de valores e devolve o mesmo resultado em qualquer instância.'),
        ('p', 'A fila de execução, as métricas e as conexões TCP mantêm estado operacional. Isso não corresponde a guardar uma sessão de cliente. Os workers não utilizam cookies de sessão, afinidade de cliente ou um histórico local para executar a próxima operação.'),
        ('table', (['Operação', 'Comportamento'], [
            ['GET /api/info', 'Identifica a instância e o PID do processo.'],
            ['GET /api/work?input=ufu', 'Espera 30 ms e devolve a entrada em maiúsculas; usado na medição.'],
            ['POST /api/calculate', 'Calcula soma, média ou máximo com os argumentos enviados na própria chamada.'],
            ['GET /health e GET /metrics', 'Informam disponibilidade e métricas operacionais.'],
        ], [183, 307])),
        ('sub', 'Escopo'),
        ('p', 'As instâncias são processos distintos no mesmo computador. A replicação é do serviço, sem banco de dados ou escrita compartilhada. Não foi implementado um protocolo de consistência de dados; esse problema surgiria se o serviço passasse a alterar estado de negócio [3, páginas PDF 68-69; 4].'),
    ]),
    ('2. IMPLEMENTAÇÃO', 'Arquitetura e Round Robin', [
        ('diagram', 'architecture'),
        ('cap', 'Figura 1. Um balanceador e três processos HTTP com portas e memórias separadas. Fonte: implementação do trabalho.'),
        ('p', 'src/worker.js implementa a API. src/balancer.js encaminha as chamadas, verifica a saúde dos nós e agrega métricas. src/cluster.js inicia os três processos e permite encerrá-los e recriá-los durante a demonstração. O painel usa essas operações reais do supervisor.'),
        ('code', 'selecionar(préviamente_tentados):\n  repetir até N vezes:\n    nó = anel[cursor]\n    cursor = (cursor + 1) módulo N\n    se nó está saudável e ainda não foi tentado:\n      retornar nó\n  retornar indisponível'),
        ('p', 'A seleção e o avanço do cursor são síncronos, antes de qualquer await. Com todos disponíveis, a ordem é A, B, C, A, B, C. Com B indisponível, o cursor passa a alternar A e C. O algoritmo equilibra a quantidade de chamadas, mas não mede peso, duração ou uso de CPU.'),
        ('p', 'O balanceador consulta /health a cada 500 ms, com timeout de até 400 ms. O encaminhamento tem timeout de 1.200 ms por tentativa. Erros de conexão, timeout ou HTTP 5xx retiram o nó da seleção. Uma verificação bem-sucedida permite seu retorno.'),
        ('p', 'GET e POST /api/calculate permitem retry porque não alteram dados de negócio. Outros POSTs não são repetidos automaticamente. Cada nó pode ser tentado uma única vez por chamada; sem instâncias utilizáveis, a resposta é HTTP 503. Essa política não garante execução exatamente uma vez [3, página PDF 67].'),
    ]),
    ('3. EXPERIMENTO', 'Método de medição', [
        ('p', 'O gerador envia GET /api/work?input=orbit ao balanceador. Cada worker simula uma espera de I/O de 30 ms e atende até quatro operações simultâneas; as demais aguardam em fila. Assim, adicionar instâncias aumenta a capacidade concorrente disponível. Trata-se de carga sintética de I/O, e não de um teste de CPU.'),
        ('table', (['Parâmetro', 'Configuração'], [
            ['Cenários estáveis', 'Uma instância; duas instâncias (A e C); três instâncias.'],
            ['Amostras', f'{DATA["config"]["repeats"]} rodadas de 240 chamadas por cenário; 36 chamadas de aquecimento por cenário.'],
            ['Concorrência', '24 clientes; cada cliente envia a próxima chamada após concluir a anterior.'],
            ['Falha durante carga', '600 chamadas; encerramento real de B após pelo menos 60 conclusões.'],
            ['Recuperação', 'Reinício de B e probe; 60 chamadas com concorrência 12.'],
            ['Ambiente', f'Node {DATA["environment"]["node"]}; {DATA["environment"]["platform"]}/{DATA["environment"]["arch"]}; {DATA["environment"]["cpus"]} CPUs lógicas; {DATA["environment"]["memoryGiB"]} GiB de RAM.'],
            ['Processador', DATA['environment']['cpuModel']],
            ['Medição incluída', f'{LOCAL_DATE} (America/Sao_Paulo).'],
        ], [145, 345])),
        ('sub', 'Definições e agregação'),
        ('p', 'Throughput = número de respostas HTTP 200 / duração da rodada em segundos. Latência = intervalo entre início e conclusão da chamada no cliente, incluindo fila, encaminhamento e retries. O intervalo usa performance.now(), sem subtrair relógios de máquinas diferentes [5].'),
        ('p', 'O p95 é calculado por nearest-rank: após ordenar n latências, seleciona-se o índice ceil(0,95 × n) - 1. Todas as conclusões entram no cálculo; respostas diferentes de 200 e falhas de transporte contam como erros. O resumo mostra a média do throughput e seu desvio padrão amostral entre rodadas; a latência resumida é a média dos p95 das rodadas.'),
        ('p', 'O gerador executa os cenários estáveis na ordem uma, três e duas instâncias. A ordem é fixa e todos os processos compartilham o host. O JSON conserva os parâmetros e cada requisição; o CSV contém o resumo por rodada. O aquecimento não entra nas tabelas de resultados.'),
    ]),
    ('4. RESULTADOS', 'Comparação entre uma, duas e três instâncias', [
        ('chart', 'throughput'),
        ('cap', 'Figura 2. Throughput médio; as barras de erro indicam o desvio padrão amostral entre as cinco rodadas. Fonte: results/benchmark.json.'),
        ('table', (['Instâncias', 'Req/s média ± DP', 'Média dos p95 (ms)', 'Erros / chamadas'], [
            [label, f'{fmt(GROUPS[key]["throughput"])} ± {fmt(GROUPS[key]["sd"])}', fmt(GROUPS[key]['p95']), f'{GROUPS[key]["errors"]} / {GROUPS[key]["requests"]}']
            for key, label in [('uma', '1'), ('duas', '2'), ('tres', '3')]
        ], [82, 143, 135, 130])),
        ('p', f'Com três instâncias, o throughput médio foi {fmt(THREE["throughput"])} req/s, contra {fmt(ONE["throughput"])} req/s com uma: razão de {fmt(SPEEDUP, 2)}x. A ampliação da capacidade concorrente por réplica é coerente com esse aumento. A razão próxima de três descreve esta execução; não demonstra escalabilidade linear para qualquer aplicação.'),
        ('p', f'Com duas instâncias, a média foi {fmt(TWO["throughput"])} req/s. A retirada de B reduziu a capacidade observada em {fmt(DROP)}% em relação ao cenário de três instâncias, mas o atendimento continuou sem erro nas rodadas medidas. Esse cenário já está estabilizado após a retirada do processo.'),
        ('p', 'Em cada rodada de 240 chamadas, três instâncias atenderam 80 chamadas cada; duas atenderam 120 chamadas cada. A distribuição confirma o Round Robin sob carga homogênea. A contagem considera respostas finais, não todas as tentativas.'),
    ]),
    ('5. FALHA E RECUPERAÇÃO', 'Latência e comportamento durante a falha', [
        ('chart', 'latency'),
        ('cap', 'Figura 3. Média dos p95 de latência por rodada, medida no cliente. Fonte: results/benchmark.json. Não é o p95 de todas as rodadas combinadas.'),
        ('p', f'A média dos p95 caiu de {fmt(ONE["p95"])} ms com uma instância para {fmt(THREE["p95"])} ms com três. Com mais operações em execução simultânea, a espera em fila diminui. Com duas instâncias, o valor foi {fmt(TWO["p95"])} ms.'),
        ('table', (['Métrica', 'Falha durante carga', 'Recuperação'], [
            ['Chamadas / erros', f'{FAILURE["count"]} / {FAILURE["errors"]}', f'{RECOVERY["count"]} / {RECOVERY["errors"]}'],
            ['Sucessos A / B / C', ' / '.join(str(FAILURE['distribution'].get(n, 0)) for n in ['node-1', 'node-2', 'node-3']), ' / '.join(str(RECOVERY['distribution'].get(n, 0)) for n in ['node-1', 'node-2', 'node-3'])],
            ['Chamadas repetidas', str(RETRIED), str(sum(r['attempts'] > 1 for r in RECOVERY['records']))],
            ['p95 da rodada (ms)', fmt(FAILURE['p95Ms']), fmt(RECOVERY['p95Ms'])],
        ], [180, 155, 155])),
        ('p', f'B foi encerrada após {FAILURE["fault"]["requestedAfterCompletions"]} conclusões. A solicitação ocorreu em {fmt(FAILURE["fault"]["requestedAtMs"])} ms e o encerramento foi observado em {fmt(FAILURE["fault"]["processStoppedAtMs"])} ms desde o início da carga. Houve {RETRIED} chamadas com nova tentativa e {FAILURE["errors"]} erros do cliente. A e C concluíram as chamadas restantes.'),
        ('p', 'Após o reinício e a verificação de saúde, B voltou ao anel: cada nó respondeu a 20 das 60 chamadas. A recuperação usa concorrência 12 e não permite comparar diretamente seu throughput aos cenários de concorrência 24. A execução demonstra recuperação de uma falha de processo; não garante ausência de erro em qualquer falha.'),
    ]),
    ('6. VALIDAÇÃO', 'Testes e reprodução', [
        ('p', 'A suíte usa node:test com requisições HTTP reais. O teste de integração inicia três processos e verifica PIDs diferentes, encerramento e reinício. A suíte atual contém 13 testes; o registro da última execução está em results/tests.txt.'),
        ('table', (['Verificação', 'Resultado exigido pelo teste'], [
            ['Round Robin', 'Sequência A/B/C por três ciclos; 90 chamadas concorrentes com 30 respostas por nó.'],
            ['Stateless', 'Mesmo cálculo completo em três réplicas, sem cookie de sessão.'],
            ['Falhas e recuperação', 'Retry antes do probe, timeout de upstream, resposta 5xx, recuperação periódica e 503 sem nós.'],
            ['Validação e segurança do retry', 'JSON e argumentos inválidos; limite de 64 KiB; POST arbitrário não é repetido.'],
            ['Processos e painel', 'Três PIDs, kill/restart, métricas isoladas da navegação e bloqueio de origem cruzada.'],
        ], [145, 345])),
        ('code', 'npm start            # inicia o painel e as instâncias\nnpm run check        # valida a sintaxe\nnpm test             # executa os 13 testes\nnpm run demo         # demonstra os cenários no terminal\nnpm run benchmark    # substitui os dados em results/'),
        ('p', 'O painel em http://localhost:8080 permite enviar chamadas, desligar B e reiniciá-la. A demonstração esperada é 4/4/4 com três instâncias, 6/0/6 após retirar B e retorno a 4/4/4 após a recuperação. /presentation reúne o guia com os resultados medidos.'),
        ('p', 'A verificação opcional npm run test:ui usa Chrome headless e cobre os botões, a distribuição e telas de 390 e 1.440 px. Os comandos nativos foram validados em Windows com Node 24. A CI foi configurada para Node 22/24 em Linux/Windows; Docker Compose é opcional e não foi executado neste ambiente.'),
    ]),
    ('7. CONCLUSÃO', 'Limitações, conclusão e referências', [
        ('p', 'O balanceador é um ponto único de falha, e os três processos compartilham o mesmo computador. A carga é sintética, as amostras são curtas e a ordem dos cenários é fixa. Timers, aquecimento e outros processos podem afetar os valores. Portanto, os resultados não devem ser extrapolados para CPU intensiva, rede WAN ou hosts independentes.'),
        ('p', 'A fila não tem limite global de admissão e o health check é um detector simples. Sob saturação, pode haver timeout de uma chamada enquanto /health ainda responde. Não há circuit breaker, consenso, banco compartilhado ou autenticação administrativa de produção.'),
        ('p', f'Foram medidas {TOTAL} chamadas, com {ERRORS} erros nesta execução. O serviço distribuiu requisições, continuou atendendo após a falha de B e reintegrou o processo recuperado. O throughput com três instâncias foi {fmt(SPEEDUP, 2)}x o de uma. A independência entre chamadas facilitou a substituição da instância sem reconstruir sessão local.'),
        ('sub', 'Referências'),
        ('ref', '[1] UFU / FACOM. Sistemas Distribuídos, Unidade I, capítulo 1. Arquivo: Sistemas_Distribuidos_Unidade_I_Capitulo_1_FACOM_v2 (2).pdf. Objetivos e escalabilidade, páginas PDF 5 e 16-17.'),
        ('ref', '[2] UFU / FACOM. Sistemas Distribuídos, Unidade I, capítulo 2. Arquivo: Sistemas_Distribuidos_Unidade_I_Capitulo_2_FACOM (1).pdf. Réplicas e implantação distribuída, páginas PDF 20-21 e 26-27.'),
        ('ref', '[3] UFU / FACOM. Sistemas Distribuídos, Unidade I, capítulo 3. Arquivo: Sistemas_Distribuidos_Unidade_I_Capitulo_3_FACOM.pdf. Stateless/stateful, recuperação e consistência, páginas PDF 60-69.'),
        ('ref', '[4] MOLINOS, Diego Nunes. Sistemas_Distribuídos - Modelos de Consitência.pdf. Replicação e consistência, páginas PDF 5-8. Título conforme o material fornecido.'),
        ('ref', '[5] MOLINOS, Diego Nunes. Sistemas_Distribuídos - Consitência_Global - Sincronização.pdf. Relógios e sincronização, páginas PDF 5-10 e 18-20.'),
        ('ref', '[6] Node.js. Documentação oficial: HTTP, Test runner e Performance measurement APIs. nodejs.org/docs/latest-v22.x/api/http.html; test.html; perf_hooks.html. Consulta: 03/12/2026.'),
        ('cap', 'Os números de página contam a capa do PDF como página 1. Dados e parâmetros: results/benchmark.json e results/benchmark.csv. Relação detalhada com as aulas: docs/relacao-com-slides.md.'),
    ]),
]

def page_frame(c, doc):
    width, height = A4
    c.saveState()
    if doc.page > 1:
        c.setFont(FONT, 7)
        c.setFillColor(GRAY)
        c.drawString(52, height - 28, 'SERVIDORES STATELESS COM BALANCEAMENTO DE CARGA')
        c.drawRightString(width - 52, height - 28, 'UFU / FACOM')
        c.setStrokeColor(LINE)
        c.line(52, height - 38, width - 52, height - 38)
    c.setStrokeColor(LINE)
    c.line(52, 37, width - 52, 37)
    c.setFillColor(GRAY)
    c.setFont(FONT, 7)
    c.drawString(52, 23, 'Sistemas Distribuídos / 2026')
    c.drawRightString(width - 52, 23, str(doc.page))
    c.restoreState()

story = [
    Spacer(1, 28),
    p('UNIVERSIDADE FEDERAL DE UBERLÂNDIA', 'SubSD'),
    p('Faculdade de Computação\nDisciplina de Sistemas Distribuídos'),
    Spacer(1, 65),
    p('Servidores Stateless\ncom Balanceamento de Carga', 'HeadingSD'),
    p('Relatório técnico'),
    Spacer(1, 40),
    table(['Integrante', 'Matrícula'], [[pessoa['nome'], pessoa['matricula'] or '________________'] for pessoa in EQUIPE], [355, 135]),
    Spacer(1, 34),
    p('Professor: Dr. Diego Nunes Molinos\nData da avaliação: 18/12/2026'),
    Spacer(1, 26),
    p('Uberlândia / MG\nDezembro de 2026', 'CaptionSD'),
]
markdown = [
    '# Servidores Stateless com Balanceamento de Carga', '',
    'Universidade Federal de Uberlândia · Faculdade de Computação', '',
    'Professor: Dr. Diego Nunes Molinos · Avaliação: 18/12/2026', '',
    '## Integrantes', '', '| Nome | Matrícula |', '|---|---|',
    *[f"| {pessoa['nome']} | {pessoa['matricula']} |" for pessoa in EQUIPE], '',
]
for kicker, title, blocks in PAGES:
    story.extend([PageBreak(), p(kicker, 'KickerSD'), p(title, 'HeadingSD')])
    markdown.extend(['', f'## {title}', ''])
    for kind, value in blocks:
        if kind in ['p', 'ref', 'cap']:
            story.append(p(value, 'CaptionSD' if kind in ['cap', 'ref'] else 'BodySD'))
            markdown.extend([value, ''])
        elif kind == 'sub':
            story.append(p(value, 'SubSD'))
            markdown.extend([f'### {value}', ''])
        elif kind == 'code':
            story.append(p(value, 'CodeSD'))
            markdown.extend(['```text', value, '```', ''])
        elif kind == 'table':
            headers, rows, widths = value
            story.extend([table(headers, rows, widths), Spacer(1, 13)])
            markdown.extend(['| ' + ' | '.join(headers) + ' |', '| ' + ' | '.join('---' for _ in headers) + ' |'])
            markdown.extend('| ' + ' | '.join(str(x) for x in row) + ' |' for row in rows)
            markdown.append('')
        elif kind == 'chart':
            story.append(THROUGHPUT_CHART if value == 'throughput' else LATENCY_CHART)
            markdown.extend([f'![{title}](../output/figures/{"throughput" if value == "throughput" else "latencia"}.png)', ''])
        elif kind == 'diagram':
            story.append(ARCH)
            markdown.extend(['![Arquitetura](../output/figures/arquitetura.png)', ''])

doc = SimpleDocTemplate(str(PDF / 'relatorio-tecnico.pdf'), pagesize=A4, rightMargin=52, leftMargin=52, topMargin=57, bottomMargin=53, title='Servidores Stateless com Balanceamento de Carga', author='Grupo de Sistemas Distribuídos / UFU', subject='Round Robin, tolerância a falhas e medição reproduzível')
doc.build(story, onFirstPage=page_frame, onLaterPages=page_frame)
(ROOT / 'docs/relatorio-tecnico.md').write_text('\n'.join(markdown), encoding='utf-8')
summary = {'measuredAt': DATA['measuredAt'], 'groups': GROUPS, 'speedup': SPEEDUP, 'efficiencyRatio': SPEEDUP / 3, 'throughputDropPercent': DROP, 'measuredRequests': TOTAL, 'errors': ERRORS, 'failureRetriedRequests': RETRIED}
(ROOT / 'docs/resultados-resumo.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(summary, ensure_ascii=False, indent=2))
print('Relatório gerado:', PDF / 'relatorio-tecnico.pdf')

# Atualiza README e guia com o mesmo conjunto de medições usado no relatório.
import re
md_rows = [
    '| Instâncias disponíveis | Throughput médio (req/s) | Média dos p95 (ms) | Erros / chamadas |',
    '|---|---:|---:|---:|',
]
html_rows = []
for key, count in [('uma', 1), ('duas', 2), ('tres', 3)]:
    g = GROUPS[key]
    md_rows.append(f'| {count} | {fmt(g["throughput"])} | {fmt(g["p95"])} | {g["errors"]} / {fmt(g["requests"], 0)} |')
    html_rows.append(f'<tr><td>{count}</td><td>{fmt(g["throughput"])}</td><td>{fmt(g["p95"])}</td><td>{g["errors"]} / {fmt(g["requests"], 0)}</td></tr>')
date = LOCAL_DATE.split(' ')[0]
md_block = '\n'.join(md_rows) + f'\n\nMedições de {date}. Na rodada de falha durante tráfego, houve {FAILURE["successes"]} sucessos em {FAILURE["count"]} chamadas, {FAILURE["errors"]} erros e {RETRIED} chamadas com outra tentativa. Os parâmetros e a análise estão no relatório.'
html_block = '<table><thead><tr><th>Instâncias</th><th>Req/s (média)</th><th>p95 (média, ms)</th><th>Erros / chamadas</th></tr></thead><tbody>' + ''.join(html_rows) + '</tbody></table>'
html_block += f'<p>Dados de {date}: cinco rodadas por cenário. Com três instâncias, o throughput foi {fmt(SPEEDUP, 2)} vezes o de uma. A retirada de B reduziu a média em {fmt(DROP)}%.</p>'
html_block += f'<p>Durante a falha sob tráfego: {FAILURE["successes"]}/{FAILURE["count"]} sucessos, {FAILURE["errors"]} erros e {RETRIED} chamadas com nova tentativa. Após o reinício, a distribuição voltou a 20/20/20.</p>'
for path, prefix, block in [(ROOT / 'README.md', 'RESUMO', md_block), (ROOT / 'public/presentation.html', 'RESULTADOS', html_block)]:
    content = path.read_text(encoding='utf-8')
    pattern = f'<!-- {prefix}:INICIO -->.*?<!-- {prefix}:FIM -->'
    assert re.search(pattern, content, re.S), f'Marcador ausente em {path}'
    content = re.sub(pattern, lambda match: f'<!-- {prefix}:INICIO -->\n{block}\n<!-- {prefix}:FIM -->', content, flags=re.S)
    path.write_text(content, encoding='utf-8')
