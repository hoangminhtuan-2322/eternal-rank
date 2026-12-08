from playwright.sync_api import sync_playwright
from pathlib import Path
import json,math
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=b.new_page(viewport={'width':1100,'height':850});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(Path('Ranger-Optimized-Lab.html').read_text());page.wait_for_function('window.previewLab && previewLab.snapshot().frames>5',timeout=15000)
 state=lambda:page.evaluate('previewLab.snapshot()')
 page.evaluate('previewLab.configure(1,true)');headings=[]
 for name,keys in [('S',['s']),('SE',['s','d']),('E',['d']),('NE',['w','d']),('N',['w']),('NW',['w','a']),('W',['a']),('SW',['s','a'])]:
  page.keyboard.press('r');page.evaluate('previewLab.clearMetrics()')
  for k in keys:page.keyboard.down(k)
  page.wait_for_timeout(650);s=state()
  for k in keys:page.keyboard.up(k)
  assert s['head']==name and math.hypot(*s['root'])>5 and s['rejected']==0,(name,s['head']);headings.append(name)
 results=[]
 for n,fast in [(5,False),(5,True),(10,False),(10,True)]:
  page.keyboard.press('r');page.evaluate('([n,f])=>previewLab.configure(n,f)',[n,fast]);page.wait_for_timeout(200);page.evaluate('previewLab.clearMetrics()');page.keyboard.down('s');page.wait_for_timeout(800);page.keyboard.down('Shift');page.wait_for_timeout(1000);page.keyboard.up('Shift');page.keyboard.up('s');page.wait_for_timeout(350);s=state();r={k:s[k] for k in ['count','fast','samples','fps','p95','drawP95','maxGap','rigFrames','folds','rejected','stancePairs','maxDrift','air']};results.append(r);print(r,flush=True)
 assert not errors,errors
 Path('verify.json').write_text(json.dumps({'headings':headings,'results':results,'errors':errors},indent=2));b.close()
