from playwright.sync_api import sync_playwright
URL='http://127.0.0.1:8765/sub/dir/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    # abertura: banco lento para capturar a tela de carregamento
    ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, locale='pt-BR', timezone_id='America/Bahia')
    ctx.add_init_script("window.claude={use:()=>new Promise(()=>{})}")
    pg=ctx.new_page(); pg.goto(URL); pg.wait_for_selector('text=Abrindo seus dados'); pg.wait_for_timeout(350); pg.screenshot(path='b1-abertura.png'); ctx.close()
    ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, locale='pt-BR', timezone_id='America/Bahia')
    ctx.add_init_script(path='/tmp/e2e/mock.js'); pg=ctx.new_page(); errs=[]
    pg.on('console', lambda m: errs.append(m.text) if m.type=='error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('response', lambda r: errs.append(f'HTTP {r.status} {r.url}') if r.status>=400 else None)
    pg.goto(URL); pg.wait_for_selector('text=Avaliação inicial'); pg.wait_for_timeout(300); pg.screenshot(path='b2-avaliacao.png')
    pg.get_by_label('Nome').fill('Leandro Teste'); pg.get_by_label('Nascimento').fill('1983-05-10'); pg.get_by_label('Altura (cm)').fill('178'); pg.get_by_label('Peso (kg)').fill('86')
    pg.locator('button[type=submit]').click(); pg.wait_for_selector('nav'); pg.wait_for_timeout(700); pg.screenshot(path='b3-inicio.png')
    pg.locator('nav').get_by_role('button', name='Evolução', exact=True).click(); pg.wait_for_timeout(600); pg.screenshot(path='b4-evolucao.png', full_page=True)
    print('favicon', pg.evaluate("fetch('./favicon.svg').then(r=>r.status)"), 'thumb', pg.evaluate("fetch('./thumb.png').then(r=>r.status)"), 'ERRS', errs)
    b.close()
