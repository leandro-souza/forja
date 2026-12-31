import base64, json
from playwright.sync_api import sync_playwright
URL='http://127.0.0.1:8765/sub/dir/index.html'
WRAP = """
(() => { const orig = window.claude; const extra = %s;
  window.__d = { icon: null, opts: null, req: 0 };
  window.claude = Object.freeze({ use: (n) => n === 'desktop' ? Promise.resolve(extra()) : orig.use(n) }) })()
"""
INSTALL = "() => ({ install: { state: async () => 'available', request: async () => { window.__d.req++; return 'installed' } } })"
APPWIN = "() => ({ install: { state: async () => 'installed' }, os: { platform: async () => '%s' }, app: { dock: { setIcon: async (u) => { window.__d.icon = u; return { written: true } } } }, window: { setOptions: async (o) => { window.__d.opts = o; return { applied: 'now', reloading: false, options: o } } } })"
def onboard(pg):
    pg.goto(URL); pg.wait_for_selector('text=Avaliação inicial')
    pg.get_by_label('Nome').fill('Teste'); pg.get_by_label('Nascimento').fill('1983-05-10'); pg.get_by_label('Altura (cm)').fill('178'); pg.get_by_label('Peso (kg)').fill('86')
    pg.locator('button[type=submit]').click(); pg.wait_for_selector('nav')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    errs=[]
    def ctx_with(extra, w=390, h=844):
        c=b.new_context(viewport={'width':w,'height':h}, device_scale_factor=2, locale='pt-BR', timezone_id='America/Bahia')
        c.add_init_script(path='/tmp/e2e/mock.js'); c.add_init_script(WRAP % extra)
        pg=c.new_page(); pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None); pg.on('pageerror', lambda e: errs.append(str(e))); return c,pg
    # 1. no aplicativo do Claude para computador: oferta de instalação no Perfil
    c,pg=ctx_with(INSTALL, 460, 900); onboard(pg)
    pg.locator('nav').get_by_role('button', name='Perfil', exact=True).click(); pg.wait_for_selector('text=Forja no computador')
    pg.get_by_text('Forja no computador').scroll_into_view_if_needed(); pg.wait_for_timeout(300); pg.screenshot(path='d1-instalar.png')
    pg.get_by_role('button', name='Instalar como aplicativo').click(); pg.wait_for_selector('text=Instalação iniciada')
    print('pedido de instalação:', pg.evaluate('window.__d.req'), '| ícone aplicado fora da janela do app:', pg.evaluate('window.__d.icon'))
    c.close()
    # 2. na janela do aplicativo instalado: ícone e tamanho da janela
    for plat in ('darwin','win32'):
        c,pg=ctx_with(APPWIN % plat, 460, 900); onboard(pg); pg.wait_for_timeout(500)
        d=pg.evaluate('window.__d'); raw=base64.b64decode(d['icon'].split(',')[1]); open(f'd-icone-{plat}.png','wb').write(raw)
        pg.locator('nav').get_by_role('button', name='Perfil', exact=True).click(); pg.wait_for_selector('text=Cópia de segurança')
        print(plat, 'ícone', len(raw), 'bytes | janela', json.dumps(d['opts']), '| cartão de instalação dentro do app:', pg.get_by_text('Forja no computador').count())
        c.close()
    # 3. celular (sem desktop): nada aparece
    c=b.new_context(viewport={'width':390,'height':844}); c.add_init_script(path='/tmp/e2e/mock.js'); pg=c.new_page(); onboard(pg)
    pg.locator('nav').get_by_role('button', name='Perfil', exact=True).click(); pg.wait_for_selector('text=Cópia de segurança'); pg.wait_for_timeout(400)
    print('celular: cartão de instalação', pg.get_by_text('Forja no computador').count(), '| ERRS', errs)
    b.close()
