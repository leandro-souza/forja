import math, os, sys
INK, DECK, CHALK, STEEL, AMBER, MINT = '#0f1b2d', '#17263c', '#eef2f7', '#9db0ca', '#ffb020', '#3dd6b0'
def rounded(points, radii):
    n, d = len(points), []
    for i, (x, y) in enumerate(points):
        (px, py), (nx, ny), r = points[i - 1], points[(i + 1) % n], radii[i]
        a, b = (px - x, py - y), (nx - x, ny - y)
        la, lb = math.hypot(*a), math.hypot(*b)
        r = min(r, la / 2, lb / 2)
        sx, sy = x + a[0] / la * r, y + a[1] / la * r
        ex, ey = x + b[0] / lb * r, y + b[1] / lb * r
        sweep = 1 if a[0] * b[1] - a[1] * b[0] < 0 else 0
        d.append(f"{'M' if i == 0 else 'L'}{sx:.2f} {sy:.2f}A{r:g} {r:g} 0 0 {sweep} {ex:.2f} {ey:.2f}")
    return ''.join(d) + 'Z'
BLOCK = f'<rect fill="{MINT}" x="108" y="216" width="132" height="72" rx="16"/>'
F_NOW = rounded([(0,0),(240,0),(240,72),(72,72),(72,108),(192,108),(192,180),(72,180),(72,288),(0,288)], [16,16,16,8,8,16,16,8,16,16])

def opt_atual():
    return f'<path fill="{AMBER}" d="{F_NOW}"/>{BLOCK}', (0, 0, 240, 288)

def opt_a():  # F atleta: cabeça, braço à frente (punho), joelho elevado sobre o bloco
    body = rounded([(0,0),(240,0),(240,72),(72,72),(72,108),(192,108),(192,180),(72,180),(72,288),(0,288)], [16,36,36,8,8,36,36,8,16,16])
    return f'<circle fill="{AMBER}" cx="40" cy="-54" r="38"/><path fill="{AMBER}" d="{body}"/>{BLOCK}', (0, -92, 240, 380)

def opt_b():  # F que flexiona: antebraço erguido com o punho fechado
    body = rounded([(0,0),(164,0),(164,-64),(240,-64),(240,72),(72,72),(72,108),(192,108),(192,180),(72,180),(72,288),(0,288)], [16,10,38,38,30,8,8,36,36,8,16,16])
    fist = f'<rect fill="{AMBER}" x="156" y="-104" width="92" height="76" rx="30"/>'
    return f'<circle fill="{AMBER}" cx="40" cy="-54" r="38"/>{fist}<path fill="{AMBER}" d="{body}"/>{BLOCK}', (0, -104, 248, 392)

def opt_c():  # atleta de frente (duplo bíceps) com o F no peito
    torso = rounded([(64,104),(256,104),(214,300),(106,300)], [34,34,14,14])
    neck = rounded([(134,60),(186,60),(206,112),(114,112)], [6,6,6,6])
    arm = lambda s: f'<path d="M{160+s*82} 132 L{160+s*142} 150 L{160+s*136} 62" fill="none" stroke="{AMBER}" stroke-width="52" stroke-linecap="round" stroke-linejoin="round"/><ellipse fill="{AMBER}" cx="{160+s*112}" cy="120" rx="36" ry="24" transform="rotate({s*16} {160+s*112} 120)"/><circle fill="{AMBER}" cx="{160+s*136}" cy="50" r="31"/>'
    k = 0.40
    mark = f'<g transform="translate({160-120*k:.1f} {196-144*k:.1f}) scale({k})"><path fill="{INK}" d="{F_NOW}"/>{BLOCK}</g>'
    return f'<circle fill="{AMBER}" cx="160" cy="38" r="36"/><path fill="{AMBER}" d="{neck}"/>{arm(-1)}{arm(1)}<path fill="{AMBER}" d="{torso}"/>{mark}', (-10, 0, 340, 300)

def tile(inner, box, size=512, fill=0.64, radius=116, px=None, dy=0):
    x, y, w, h = box
    k = size * fill / max(w, h)
    ox, oy = (size - w * k) / 2 - x * k, (size - h * k) / 2 - y * k + dy
    dims = f' width="{px}" height="{px}"' if px else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}"{dims}><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d3050"/><stop offset="1" stop-color="{INK}"/></linearGradient></defs>'
            f'<rect width="{size}" height="{size}" rx="{radius}" fill="url(#g)"/><g transform="translate({ox:.2f} {oy:.2f}) scale({k:.4f})">{inner}</g></svg>')

OPTS = {'atual': opt_atual, 'A': opt_a, 'B': opt_b, 'C': opt_c}
if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    FONT = '/home/claude/forja/frontend/node_modules/@fontsource'
    css = f'''@font-face{{font-family:"BC";font-weight:700;src:url("file://{FONT}/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2")}}@font-face{{font-family:"B";font-weight:500;src:url("file://{FONT}/barlow/files/barlow-latin-500-normal.woff2")}}
*{{margin:0;box-sizing:border-box}}body{{background:{INK};color:{CHALK};font-family:"B";width:1080px;padding:40px}}.g{{display:grid;grid-template-columns:repeat(4,1fr);gap:22px}}.c{{background:{DECK};border-radius:22px;padding:22px;text-align:center}}h3{{font-family:"BC";font-size:30px;margin:14px 0 4px}}p{{font-size:17px;color:{STEEL};line-height:1.35}}.s{{display:flex;gap:12px;justify-content:center;align-items:flex-end;margin-top:14px}}svg{{display:block;margin:0 auto}}'''
    names = {'atual': ('Atual', 'O F com o bloco verde.'), 'A': ('A', 'O F vira atleta: cabeça, braço à frente e joelho elevado.'), 'B': ('B', 'O F flexiona: antebraço erguido com o punho fechado.'), 'C': ('C', 'Atleta de frente em duplo bíceps, com o F no peito.')}
    cards = ''
    for k, fn in OPTS.items():
        inner, box = fn()
        cards += f'<div class="c">{tile(inner, box, px=200)}<div class="s">{tile(inner, box, px=72)}{tile(inner, box, px=44)}{tile(inner, box, px=28)}</div><h3>{names[k][0]}</h3><p>{names[k][1]}</p></div>'
    html = f'<!doctype html><meta charset="utf-8"><style>{css}</style><div class="g">{cards}</div>'
    open('sheet.html', 'w', encoding='utf-8').write(html)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
        pg = b.new_page(viewport={'width': 1080, 'height': 500}, device_scale_factor=1.5)
        pg.goto('file:///tmp/icone/sheet.html'); pg.wait_for_timeout(400); pg.screenshot(path=sys.argv[1] if len(sys.argv) > 1 else 'sheet.png', full_page=True); b.close()
