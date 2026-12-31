"""Gera os arquivos da marca Forja a partir de uma única geometria.

A marca é um F forjado de uma barra só, com o bloco verde como a carga que entra por último:
o símbolo da progressão. Tudo fica numa malha de 36 unidades: traços de 72, respiros de 36.
Uso: python3 brand/build.py  (a partir de frontend/). Precisa do Chrome e do Playwright para os PNG.
"""
import math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(HERE, '..', 'public')
INK, DECK, RAIL, CHALK, STEEL, AMBER, MINT = '#0f1b2d', '#17263c', '#223654', '#eef2f7', '#9db0ca', '#ffb020', '#3dd6b0'
W, H, T, GAP = 240, 288, 72, 36      # caixa do F, espessura do traço e respiro
ARM = 192                            # comprimento do braço do meio
R_OUT, R_IN = 16, 8                  # raios dos cantos externos e internos

def rounded(points, radii):
    """Caminho SVG de um polígono com cada canto arredondado pelo raio dado."""
    n, d = len(points), []
    for i, (x, y) in enumerate(points):
        (px, py), (nx, ny), r = points[i - 1], points[(i + 1) % n], radii[i]
        a, b = (px - x, py - y), (nx - x, ny - y)
        la, lb = math.hypot(*a), math.hypot(*b)
        sx, sy = x + a[0] / la * r, y + a[1] / la * r
        ex, ey = x + b[0] / lb * r, y + b[1] / lb * r
        sweep = 1 if a[0] * b[1] - a[1] * b[0] < 0 else 0
        d.append(f"{'M' if i == 0 else 'L'}{sx:g} {sy:g}A{r} {r} 0 0 {sweep} {ex:g} {ey:g}")
    return ''.join(d) + 'Z'

F_PATH = rounded(
    [(0, 0), (W, 0), (W, T), (T, T), (T, T + GAP), (ARM, T + GAP), (ARM, 2 * T + GAP), (T, 2 * T + GAP), (T, H), (0, H)],
    [R_OUT, R_OUT, R_OUT, R_IN, R_IN, R_OUT, R_OUT, R_IN, R_OUT, R_OUT])
BLOCK = dict(x=T + GAP, y=H - T, w=W - T - GAP, h=T, r=R_OUT)

def shapes(f=AMBER, block=MINT):
    b = BLOCK
    return f'<path fill="{f}" d="{F_PATH}"/><rect fill="{block}" x="{b["x"]}" y="{b["y"]}" width="{b["w"]}" height="{b["h"]}" rx="{b["r"]}"/>'

def mark(f=AMBER, block=MINT):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" aria-label="Forja">{shapes(f, block)}</svg>\n'

def icon(radius=116, px=None):
    """Ícone no quadro de 512 unidades. `radius` 0 dá o quadrado cheio; `px` fixa o tamanho de saída."""
    size = 512
    ox, oy = (size - W) / 2, (size - H) / 2
    dims = f' width="{px}" height="{px}"' if px else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}"{dims} role="img" aria-label="Forja">'
            f'<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d3050"/><stop offset="1" stop-color="{INK}"/></linearGradient></defs>'
            f'<rect width="{size}" height="{size}" rx="{radius}" fill="url(#g)"/><g transform="translate({ox:g} {oy:g})">{shapes()}</g></svg>\n')

# Ícone do aplicativo: a arte original do Forja, medida no icon-512.png da primeira versão (quadro de 512, fundo liso).
# O Leandro pediu em 31/12/2026 que o ícone seja exatamente esta arte; o símbolo dentro das telas segue o desenho refinado acima.
APP_ICON = dict(stem=(140, 115, 71, 283), top=(140, 115, 233, 67), mid=(140, 223, 175, 67), block=(256, 331, 117, 67), r=12)

def app_icon(radius=0, px=None, w=512, h=512):
    """Ícone original. `radius` arredonda o quadro (0 = quadrado cheio, como o iPhone espera); `w` x `h` permite uma capa larga com a arte no centro."""
    a = APP_ICON
    rect = lambda k, c: '<rect fill="%s" x="%d" y="%d" width="%d" height="%d" rx="%d"/>' % ((c,) + a[k] + (a['r'],))
    dims = f' width="{px}" height="{px * h // w}"' if px else ''
    k = h / 512
    art = f'<g transform="translate({(w - 512 * k) / 2:g} 0) scale({k:g})">{rect("stem", AMBER)}{rect("top", AMBER)}{rect("mid", AMBER)}{rect("block", MINT)}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"{dims} role="img" aria-label="Forja"><rect width="{w}" height="{h}" rx="{radius}" fill="{INK}"/>{art}</svg>\n'

def write(path, text):
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)

write(os.path.join(HERE, 'forja-simbolo.svg'), mark())
write(os.path.join(HERE, 'forja-simbolo-claro.svg'), mark(CHALK, CHALK))
write(os.path.join(HERE, 'forja-icone.svg'), icon())
write(os.path.join(HERE, 'forja-icone-aplicativo.svg'), app_icon())
write(os.path.join(PUBLIC, 'favicon.svg'), app_icon(116))
write(os.path.join(HERE, 'geometria.json'), '{"viewBox":"0 0 %d %d","f":"%s","block":{"x":%d,"y":%d,"width":%d,"height":%d,"rx":%d}}\n' % (W, H, F_PATH, BLOCK['x'], BLOCK['y'], BLOCK['w'], BLOCK['h'], BLOCK['r']))
print(F_PATH)
if '--svg-only' in sys.argv:
    sys.exit()

from playwright.sync_api import sync_playwright
FONT = os.path.abspath(os.path.join(HERE, '..', 'node_modules', '@fontsource'))
CSS = f'''@font-face{{font-family:"BC";font-weight:700;src:url("file://{FONT}/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2")}}
@font-face{{font-family:"B";font-weight:500;src:url("file://{FONT}/barlow/files/barlow-latin-500-normal.woff2")}}
*{{margin:0;box-sizing:border-box}}body{{background:{INK};color:{CHALK};font-family:"B"}}.w{{font-family:"BC";font-weight:700;letter-spacing:.01em;line-height:1}}'''
inline = lambda h, f=AMBER, b=MINT: f'<svg viewBox="0 0 {W} {H}" height="{h}" width="{h * W / H:g}">{shapes(f, b)}</svg>'

# Capa do cartão no Claude: o ícone original no centro de um fundo liso, para funcionar como ícone em qualquer recorte
thumb = f'<style>*{{margin:0}}svg{{display:block}}</style>{app_icon(0, 1200, 1200, 630)}'

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
    def shot(html, w, h, out, scale=1, transparent=False):
        page = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=scale)
        tmp = os.path.join(HERE, '_tmp.html'); write(tmp, '<!doctype html><meta charset="utf-8">' + html)
        page.goto('file://' + tmp); page.wait_for_timeout(300); page.evaluate('document.fonts.ready')
        page.screenshot(path=out, omit_background=transparent); page.close(); os.remove(tmp)
    shot(f'<style>*{{margin:0}}svg{{display:block}}</style>{app_icon(0, 192)}', 192, 192, os.path.join(PUBLIC, 'icon-192.png'))
    shot(f'<style>*{{margin:0}}svg{{display:block}}</style>{app_icon(0, 1024)}', 1024, 1024, os.path.join(HERE, 'forja-icone-aplicativo-1024.png'))
    # Ícone que o iPhone usa em "Adicionar à Tela de Início": quadrado cheio, sem transparência (o sistema arredonda os cantos)
    shot(f'<style>*{{margin:0}}svg{{display:block}}</style>{app_icon(0, 180)}', 180, 180, os.path.join(PUBLIC, 'apple-touch-icon.png'))
    shot(thumb, 1200, 630, os.path.join(PUBLIC, 'thumb.png'))
    if '--sheet' in sys.argv:
        before = sys.argv[sys.argv.index('--sheet') + 1]
        ic = lambda s: icon(px=s)
        sw = lambda c, n: f'<div style="flex:1"><div style="height:64px;border-radius:14px;background:{c};border:1px solid #2e4566"></div><div style="font-size:19px;margin-top:8px">{n}</div><div style="font-size:16px;color:{STEEL}">{c}</div></div>'
        sheet = f'''<style>{CSS}body{{width:1080px;padding:56px}}h2{{font-family:"BC";font-weight:700;font-size:30px;color:{STEEL};margin:44px 0 18px}}h2:first-child{{margin-top:0}}
.card{{background:{DECK};border-radius:24px;padding:36px}}.row{{display:flex;gap:28px;align-items:center}}.cap{{font-size:19px;color:{STEEL};margin-top:12px;text-align:center}}</style>
<h2>Antes e depois</h2>
<div class="card row" style="justify-content:space-around"><div><img src="file://{before}" style="width:240px;height:240px;object-fit:cover;object-position:50% 34%;border-radius:20px;display:block"><div class="cap">Ícone anterior</div></div>
<div style="font-size:56px;color:{STEEL}">→</div><div>{ic(240)}<div class="cap">Ícone refinado</div></div></div>
<h2>Marca com nome</h2>
<div class="card row" style="justify-content:center;gap:26px">{inline(120)}<div class="w" style="font-size:118px;margin-top:-8px">Forja</div></div>
<h2>Construção</h2>
<div class="card row" style="gap:44px"><svg viewBox="-18 -18 {W + 36} {H + 36}" width="250">
{''.join(f'<line x1="{x}" y1="-18" x2="{x}" y2="{H + 18}" stroke="#2e4566" stroke-width="1"/>' for x in range(0, W + 1, 36))}
{''.join(f'<line x1="-18" y1="{y}" x2="{W + 18}" y2="{y}" stroke="#2e4566" stroke-width="1"/>' for y in range(0, H + 1, 36))}{shapes()}</svg>
<div style="font-size:23px;line-height:1.5;color:{CHALK}">Traços com a mesma espessura e respiros iguais, numa malha única.<br>O bloco verde alinha com a base e com a borda direita do F: é a carga que entra por último, o símbolo da progressão.<br><span style="color:{STEEL}">Cantos externos com o mesmo raio em todas as peças.</span></div></div>
<h2>Tamanhos pequenos e versão de uma cor</h2>
<div class="card row" style="justify-content:space-around">{ic(96)}{ic(64)}{ic(40)}{ic(24)}<div class="row" style="gap:12px">{inline(40, CHALK, CHALK)}<div class="w" style="font-size:40px">Forja</div></div>
<div class="row" style="gap:12px;background:{CHALK};padding:18px 22px;border-radius:16px">{inline(40, INK, INK)}<div class="w" style="font-size:40px;color:{INK}">Forja</div></div></div>
<h2>Cores</h2>
<div class="card row">{sw(INK, "Azul-noite")}{sw(AMBER, "Âmbar")}{sw(MINT, "Verde-menta")}{sw(CHALK, "Giz")}{sw(STEEL, "Aço")}</div>'''
        page = b.new_page(viewport={'width': 1080, 'height': 800}, device_scale_factor=1.5)
        tmp = os.path.join(HERE, '_tmp.html'); write(tmp, '<!doctype html><meta charset="utf-8">' + sheet)
        page.goto('file://' + tmp); page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(HERE, 'forja-marca.png'), full_page=True); page.close(); os.remove(tmp)
    b.close()
