import json, re, datetime
from playwright.sync_api import sync_playwright
URL='http://127.0.0.1:8765/sub/dir/index.html'
errs=[]; bad=[]
def db(page): return json.loads(page.evaluate("localStorage.getItem('__mockdb')||'{}'"))
def health(d): return {k:v for k,v in d.items() if k.startswith('health/')}
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ')+name, str(extra)[:260])
    if not cond: bad.append(name)
tab=lambda page,name: page.locator('nav').get_by_role('button', name=name, exact=True).click()
seg=lambda page,name: page.get_by_role('button', name=name, exact=True).first.click()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, locale='pt-BR', timezone_id='America/Bahia')
    ctx.add_init_script(path='/tmp/e2e/mock.js')
    page=ctx.new_page()
    page.on('console', lambda m: errs.append(m.text) if m.type=='error' else None)
    page.on('pageerror', lambda e: errs.append('PAGEERROR '+str(e)))
    page.on('response', lambda r: errs.append(f'HTTP {r.status} {r.url}') if r.status>=400 else None)
    page.goto(URL); page.wait_for_selector('text=Avaliação inicial')
    page.get_by_label('Nome').fill('Leandro Teste'); page.get_by_label('Nascimento').fill('1983-05-10'); page.get_by_label('Altura (cm)').fill('178'); page.get_by_label('Peso (kg)').fill('86')
    page.locator('button[type=submit]').click(); page.wait_for_selector('nav'); page.wait_for_selector('text=Prontidão de hoje')
    check('início mostra o cartão de prontidão pedindo check-in', page.get_by_text('Faça o check-in de hoje').count()==1)
    today=page.evaluate("(()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`})()")
    tid='health/'+today.replace('-','')
    tab(page,'Saúde'); page.wait_for_selector('text=Check-in de hoje')
    check('rota simples da aba', page.evaluate('location.hash')=='#saude')
    page.wait_for_timeout(300); page.screenshot(path='h1-vazio.png', full_page=True)
    # check-in
    page.get_by_role('group', name='Energia').get_by_role('button', name='4').click(); page.wait_for_timeout(250)
    page.get_by_role('group', name='Dor muscular').get_by_role('button', name='2').click(); page.wait_for_timeout(250)
    page.get_by_role('group', name='Estresse').get_by_role('button', name='2').click(); page.wait_for_selector('text=Treino normal')
    d=db(page); check('check-in gravado em um documento por dia', d.get(tid,{}).get('energy')==4 and d[tid]['soreness']==2 and d[tid]['stress']==2 and len(health(d))==1, d.get(tid))
    check('prontidão só com check-in: 75', page.get_by_role('img', name='Prontidão: 75 de 100').count()==1)
    # importação por capturas de tela
    page.get_by_role('button', name='Atualizar dados').first.click(); page.wait_for_selector('text=Enviar capturas de tela')
    page.locator('input[type=file]').set_input_files(['/tmp/e2e/prato.jpg','/tmp/e2e/prato.jpg'])
    page.wait_for_selector('text=Conferir dados'); page.wait_for_timeout(300); page.screenshot(path='h2-conferir.png')
    calls=page.evaluate('window.__calls.sample'); check('IA recebeu as 2 imagens', len(calls)==1 and len(calls[0]['images'])==2, calls)
    check('dia futuro descartado e observação mostrada', page.get_by_role('dialog').locator('input[type=checkbox]').count()==2 and page.get_by_text('médias da semana').count()==1)
    page.get_by_role('dialog').get_by_role('button', name='Salvar').click(); page.wait_for_selector('text=Pronto para treinar forte, text=Treino normal >> nth=0', timeout=8000) if False else page.wait_for_timeout(900)
    d=db(page); h=health(d); t=d[tid]
    check('importação gravou 2 dias e manteve o check-in', len(h)==2 and t['energy']==4 and t['rhr']==56 and t['hrv']==63 and t['sleep']['minutes']==428 and t['sleep']['start']=='22:35' and t['steps']==3120 and set(t['sources'])=={'manual','foto'}, t)
    seg(page,'Sono'); page.wait_for_selector('text=Última noite')
    check('última noite com duração e pontuação', page.get_by_text('7 h 08').count()>=1 and page.get_by_text('das 22:35 às 06:05').count()==1)
    check('rotina de sono para treino às 7h', page.get_by_text('21:30').count()==1 and page.get_by_text('05:45').count()==1 and page.get_by_text('13:30').count()==1)
    page.wait_for_timeout(300); page.screenshot(path='h3-sono.png', full_page=True)
    # meta de sono
    page.get_by_role('button', name='Ajustar').click(); page.get_by_role('button', name='Aumentar a meta').click(); page.get_by_role('button', name='Salvar meta').click(); page.wait_for_timeout(600)
    d=db(page); check('meta de sono gravada no perfil e rotina recalculada', d['profile/main'].get('sleepGoalMin')==495 and page.get_by_text('21:15').count()==1, d['profile/main'].get('sleepGoalMin'))
    # registro manual de anteontem
    page.get_by_role('button', name='Digitar').click(); page.wait_for_selector('text=Registrar dados')
    two=(datetime.date.fromisoformat(today)-datetime.timedelta(days=2)).isoformat()
    page.get_by_label('Dia em que você acordou').fill(two); page.get_by_label('Deitou às').fill('22:10'); page.get_by_label('Acordou às').fill('06:00'); page.get_by_label('Acordado (min)').fill('20'); page.get_by_label('Repouso (bpm)').fill('57'); page.get_by_label('SpO₂ (%)').fill('96,5')
    page.get_by_role('button', name='Salvar dados').click(); page.wait_for_timeout(700)
    d=db(page); m=d.get('health/'+two.replace('-',''),{})
    check('registro manual calcula o sono pelos horários', m.get('rhr')==57 and m.get('spo2')==96.5 and m['sleep']['start']=='22:10' and m['sleep']['awakeMin']==20 and len(health(d))==3, m)
    seg(page,'Sinais'); page.wait_for_selector('text=Frequência cardíaca em repouso'); page.wait_for_timeout(400); page.screenshot(path='h4-sinais.png', full_page=True)
    check('gráficos de sinais com 3 dias', page.locator('.recharts-wrapper').count()>=3, page.locator('.recharts-wrapper').count())
    # excluir um registro
    page.get_by_role('button', name='Excluir').last.click(); page.wait_for_selector('text=Os dados de sono e de saúde deste dia serão apagados'); page.get_by_role('dialog').get_by_role('button', name='Excluir').click(); page.wait_for_timeout(600)
    check('exclusão do registro com confirmação', len(health(db(page)))==2)
    # texto colado
    seg(page,'Hoje'); page.get_by_role('button', name='Atualizar dados').first.click(); page.get_by_label('Ou cole aqui o texto com os dados').fill('Sono 7 h 08, repouso 56 bpm'); page.get_by_role('button', name='Ler o texto').click(); page.wait_for_selector('text=Conferir dados')
    c=page.evaluate('window.__calls.sample'); check('texto colado vai para a IA sem imagem', len(c)==2 and c[1]['images']==[], c[1])
    page.get_by_role('dialog').get_by_role('button', name='Voltar').click(); page.get_by_role('button', name='Fechar').click()
    # erro da IA
    page.evaluate("window.__sampleError='rate_limited'"); page.get_by_role('button', name='Atualizar dados').first.click(); page.get_by_label('Ou cole aqui o texto com os dados').fill('x'); page.get_by_role('button', name='Ler o texto').click()
    page.wait_for_selector('text=limite de uso do Claude'); check('erro de limite da IA explicado', True); page.get_by_role('button', name='Fechar').click(); page.evaluate("window.__sampleError=null")
    # cópia de segurança inclui saúde
    page.get_by_role('button', name='Perfil', exact=True).click(); page.get_by_role('button', name='Baixar cópia').click(); page.wait_for_selector('text=Cópia de segurança salva')
    bk=json.loads(page.evaluate('window.__calls.downloads')[0]['data']); check('cópia de segurança inclui sono e saúde', len(bk['health'])==2 and bk['health'][-1]['date']==today)
    open('/tmp/e2e/bk-health.json','w').write(json.dumps(bk))
    # histórico de 21 dias com fadiga nos últimos 3: alertas, bases e prontidão baixa
    s=db(page)
    for i in range(1,22):
        day=(datetime.date.fromisoformat(today)-datetime.timedelta(days=i)).isoformat(); tired=i<=2
        s['health/'+day.replace('-','')]={'id':int(day.replace('-','')),'date':day,'sleep':{'start':'00:40' if tired else '22:0%d'%(i%6),'end':'05:50','minutes':305 if tired else 450+(i%4)*5,'inBedMin':320 if tired else 475,'deepMin':None if tired else 80,'remMin':None if tired else 100},'rhr':66 if tired else 56+i%3,'hrv':44 if tired else 62+i%5,'spo2':97,'steps':6000+i*150,'activeKcal':520+i*10,'sources':['foto'],'updatedAt':'2026-12-30T09:00:00Z'}
    s[tid]={'id':int(today.replace('-','')),'date':today,'sleep':{'start':'01:10','end':'05:55','minutes':270,'inBedMin':285},'rhr':67,'hrv':43,'spo2':96,'steps':2100,'activeKcal':150,'energy':2,'soreness':4,'stress':4,'sources':['foto','manual'],'updatedAt':'2026-12-31T09:00:00Z'}
    page.evaluate("s=>localStorage.setItem('__mockdb',JSON.stringify(s))", s)
    page.goto(URL+'#saude'); page.reload(); page.wait_for_selector('text=Dia de recuperar'); page.wait_for_timeout(500); page.screenshot(path='h5-hoje-fadiga.png', full_page=True)
    check('fadiga: prontidão baixa e 3 alertas', page.get_by_text('Três noites seguidas').count()==1 and page.get_by_text('acima da sua base há 3 dias').count()==1 and page.get_by_text('20% abaixo da sua base').count()==1)
    seg(page,'Sono'); page.wait_for_timeout(500); page.screenshot(path='h6-sono-hist.png', full_page=True)
    seg(page,'Sinais'); page.wait_for_timeout(500); page.screenshot(path='h7-sinais-hist.png', full_page=True)
    check('gasto medido pelo relógio comparado à dieta', page.get_by_text('Gasto medido pelo relógio').count()==1)
    tab(page,'Início'); page.wait_for_selector('text=Dia de recuperar'); page.wait_for_timeout(300); page.screenshot(path='h8-inicio.png')
    check('início mostra a prontidão e o sono', page.get_by_text('Sono: 4 h 30').count()==1)
    tab(page,'Treino'); page.get_by_role('button', name='Começar o treino de hoje').click(); page.wait_for_selector('[aria-label="Tempo total de treino"]'); page.wait_for_selector('text=Prontidão de hoje:')
    check('treino avisa quando a prontidão está baixa', page.get_by_text('Troque por um treino leve').count()==1); page.screenshot(path='h9-treino.png')
    # restaurar a cópia com saúde
    page.goto(URL+'#perfil'); page.wait_for_selector('text=Cópia de segurança'); page.locator('input[type=file]').set_input_files('/tmp/e2e/bk-health.json')
    page.wait_for_selector('text=Restaurar substitui'); page.get_by_role('dialog').get_by_role('button', name='Restaurar').click(); page.wait_for_selector('text=Cópia restaurada', timeout=30000)
    check('restauração traz os dias de saúde e apaga as sobras', len(health(db(page)))==2 and page.get_by_text('2 dias de sono e saúde').count()==1, page.locator('text=Cópia restaurada').inner_text())
    check('perfil abre pelo botão do topo e fica marcado', page.get_by_role('button', name='Perfil', exact=True).get_attribute('aria-current')=='page')
    b.close()
print('ERRS', errs); print('FALHAS', bad)
