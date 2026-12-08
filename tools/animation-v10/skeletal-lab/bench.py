from playwright.sync_api import sync_playwright
from pathlib import Path
import json
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=b.new_page(viewport={'width':1100,'height':850});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(Path('Ranger-Optimized-Lab.html').read_text());page.wait_for_function('window.previewLab && previewLab.snapshot().frames>5',timeout=15000);results=[]
 for n,fast in [(1,False),(1,True),(1,True),(1,False),(2,False),(2,True),(5,True),(10,True)]:
  page.keyboard.press('r');page.evaluate('([n,f])=>previewLab.configure(n,f)',[n,fast]);page.wait_for_timeout(200);page.evaluate('previewLab.clearMetrics()');page.keyboard.down('s');page.wait_for_timeout(800);page.keyboard.down('Shift');page.wait_for_timeout(1000);page.keyboard.up('Shift');page.keyboard.up('s');page.wait_for_timeout(350);s=page.evaluate('previewLab.snapshot()');r={k:s[k] for k in ['count','fast','samples','fps','p95','drawP95','maxGap','rigFrames','folds','rejected','stancePairs','maxDrift','air']};results.append(r);print(r,flush=True);page.screenshot(path=f'bench-{n}-{fast}-{len(results)}.png')
 print('errors',errors);Path('bench.json').write_text(json.dumps({'browser':b.version,'results':results,'errors':errors},indent=2));b.close()
