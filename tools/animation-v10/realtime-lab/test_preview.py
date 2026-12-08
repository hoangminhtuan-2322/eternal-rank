"""Local isolated browser smoke and paired frame cadence measurements."""
from pathlib import Path
import base64, json, math
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent
def portable_html():
    html=(ROOT/'realtime-preview.html').read_text()
    assets={str(f.relative_to(ROOT)): 'data:image/png;base64,'+base64.b64encode(f.read_bytes()).decode('ascii') for f in sorted([*ROOT.glob('paired/*.png'),ROOT/'bow-placeholder.png',ROOT/'visible-hand-mask.png'])}
    return html.replace('im.src=path;', 'im.src='+json.dumps(assets)+'[path];',1)

def main():
    html=portable_html()
    (ROOT/'Ranger-Lab.html').write_text(html)
    with sync_playwright() as p:
            browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1100,'height':850});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.set_content(html,wait_until='load');page.wait_for_function('window.previewLab && previewLab.snapshot().frames > 5',timeout=15000)
            state=lambda:page.evaluate('previewLab.snapshot()')
            def hold(keys,ms):
                for k in keys:page.keyboard.down(k)
                page.wait_for_timeout(ms)
                for k in keys:page.keyboard.up(k)
            headings=[]
            for heading,keys in [('S',['s']),('SE',['s','d']),('E',['d']),('NE',['w','d']),('N',['w']),('NW',['w','a']),('W',['a']),('SW',['s','a'])]:
                page.keyboard.press('r');hold(keys,180);s=state();assert s['head']==heading,(heading,s);assert math.hypot(s['x'],s['z'])>5;headings.append(heading)
            page.keyboard.press('r');hold(['s'],700);walk=state();page.wait_for_timeout(500);stop=state();assert math.hypot(stop['vx'],stop['vz'])<1;assert stop['z']>walk['z'];assert stop['order'].index('actor')>stop['order'].index('tree2');assert abs(stop['z']-stop['cz'])<8
            page.keyboard.press('r');hold(['Shift','s'],700);run=state();assert run['z']>walk['z']*1.2,(walk,run)
            page.keyboard.press('r');page.wait_for_timeout(100);assert state()['gearVisible'];page.keyboard.press('b');assert not state()['gearVisible'];page.keyboard.press('b');hold(['d'],180);assert not state()['gearVisible']
            results=[]
            for enabled in [False,True]:
                if state()['mesh']!=enabled:page.keyboard.press('m')
                page.keyboard.press('r');page.wait_for_timeout(150);page.evaluate('previewLab.clearMetrics()');hold(['d'],1000);hold(['s'],1000);hold(['a'],1000);hold(['w'],1000);m=state();assert m['samples']>=100 and m['fps']>0 and m['p95']>0;results.append({k:m[k] for k in ['mesh','samples','fps','p95','drawP95']});page.screenshot(path=str(ROOT/('mesh-on.png' if enabled else 'mesh-off.png')))
            page.keyboard.press('r');page.wait_for_timeout(200);page.screenshot(path=str(ROOT/'preview.png'));assert not errors,errors
            report={'headings':headings,'walkDistance':walk['z'],'runDistance':run['z'],'stopSpeed':math.hypot(stop['vx'],stop['vz']),'cameraError':abs(stop['z']-stop['cz']),'benchmarks':results,'errors':errors,'browser':browser.version};print(json.dumps(report,indent=2));(ROOT/'browser-evidence.json').write_text(json.dumps(report,indent=2)+'\n');browser.close()

if __name__=='__main__':main()
