# Silhueta original de atleta em duplo bíceps frontal, desenhada por pontos e suavizada (não é decalque de nenhuma imagem).
import sys
from gen import *

def spline(pts, tension=0.5):
    n = len(pts); d = f'M{pts[0][0]:.1f} {pts[0][1]:.1f}'
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) * tension / 3 * 1.0, p1[1] + (p2[1] - p0[1]) * tension / 3 * 1.0)
        c2 = (p2[0] - (p3[0] - p1[0]) * tension / 3 * 1.0, p2[1] - (p3[1] - p1[1]) * tension / 3 * 1.0)
        d += f'C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    return d + 'Z'

# metade direita do corpo (x a partir do centro), do pescoço até a cintura; y cresce para baixo
HALF = [
    (14, 76), (17, 98), (30, 109), (52, 114), (74, 118),  # pescoço (começa dentro da cabeça), trapézio, ombro
    (90, 104), (107, 101),                               # deltoide e sulco
    (127, 86), (143, 92), (151, 106),                    # pico do bíceps e dobra do cotovelo
    (147, 84), (143, 60), (142, 40),                     # antebraço interno
    (150, 22), (172, 14), (190, 24), (194, 44),          # punho fechado
    (190, 62), (197, 90), (198, 122),                    # antebraço externo
    (190, 148), (170, 166), (140, 176), (112, 182),      # cotovelo e tríceps
    (94, 190), (103, 212), (99, 238),                    # axila e dorsal
    (84, 272), (68, 304), (66, 330), (70, 348),          # cintura e quadril
]
def figure(cx=200, bottom=346):
    right = [(cx + x, y) for x, y in HALF]
    left = [(cx - x, y) for x, y in reversed(HALF)]
    pts = right + [(cx + 70, bottom + 40), (cx - 70, bottom + 40)] + left
    body = spline(pts, 0.5)
    head = f'<ellipse cx="{cx}" cy="64" rx="29" ry="36"/>'
    return f'<g fill="{AMBER}"><path d="{body}"/>{head}</g>', bottom

def opt_d(chest_f=True, base=True):
    fig, bottom = figure()
    clip = f'<clipPath id="cut"><rect x="0" y="0" width="400" height="{bottom}"/></clipPath>'
    k = 0.36
    mark = f'<g transform="translate({200-120*k:.1f} {198}) scale({k})"><path fill="{INK}" d="{F_NOW}"/><rect fill="{INK}" x="108" y="216" width="132" height="72" rx="16"/></g>' if chest_f else ''
    block = f'<rect fill="{MINT}" x="112" y="{bottom+14}" width="176" height="46" rx="14"/>' if base else ''
    h = bottom + (58 if base else 0)
    return f'<defs>{clip}</defs><g clip-path="url(#cut)">{fig}</g>{mark}{block}', (0, 12, 400, h - 12)

if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    FONT = '/home/claude/forja/frontend/node_modules/@fontsource'
    css = f'''@font-face{{font-family:"BC";font-weight:700;src:url("file://{FONT}/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2")}}@font-face{{font-family:"B";font-weight:500;src:url("file://{FONT}/barlow/files/barlow-latin-500-normal.woff2")}}
*{{margin:0;box-sizing:border-box}}body{{background:{INK};color:{CHALK};font-family:"B";width:1080px;padding:44px}}.g{{display:grid;grid-template-columns:1fr 1fr;gap:26px}}.c{{background:{DECK};border-radius:24px;padding:30px;text-align:center}}h3{{font-family:"BC";font-size:38px;margin:18px 0 6px}}p{{font-size:21px;color:{STEEL};line-height:1.4}}.s{{display:flex;gap:16px;justify-content:center;align-items:flex-end;margin-top:20px}}svg{{display:block;margin:0 auto}}'''
    d_in, d_box = opt_d(); a_in, a_box = opt_a()
    card = lambda inner, box, fill, t, d: f'<div class="c">{tile(inner, box, px=340, fill=fill)}<div class="s">{tile(inner, box, px=96, fill=fill)}{tile(inner, box, px=60, fill=fill)}{tile(inner, box, px=40, fill=fill)}</div><h3>{t}</h3><p>{d}</p></div>'
    html = f'<!doctype html><meta charset="utf-8"><style>{css}</style><div class="g">' + card(d_in, d_box, 0.72, 'Opção 1: atleta com o F', 'Silhueta em duplo bíceps, com o F no peito e o bloco verde como base.') + card(a_in, a_box, 0.64, 'Opção 2: o F vira atleta', 'O próprio F ganha cabeça, braço à frente e joelho elevado sobre o bloco verde.') + '</div>'
    open('final.html', 'w', encoding='utf-8').write(html)
    open('forja-icone-atleta.svg', 'w', encoding='utf-8').write(tile(d_in, d_box, fill=0.72) + '\n')
    open('forja-icone-f-atleta.svg', 'w', encoding='utf-8').write(tile(a_in, a_box, fill=0.64) + '\n')
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
        pg = b.new_page(viewport={'width': 1080, 'height': 500}, device_scale_factor=1.5); pg.goto('file:///tmp/icone/final.html'); pg.wait_for_timeout(400); pg.screenshot(path='forja-novos-icones.png', full_page=True)
        for name, (inner, box, fill) in {'forja-icone-atleta': (d_in, d_box, 0.72), 'forja-icone-f-atleta': (a_in, a_box, 0.64)}.items():
            pg2 = b.new_page(viewport={'width': 1024, 'height': 1024}); pg2.set_content(f'<body style="margin:0;background:transparent">{tile(inner, box, fill=fill, px=1024)}</body>'); pg2.wait_for_timeout(150); pg2.screenshot(path=name + '-1024.png', omit_background=True); pg2.close()
        b.close()
