import json,math
from pathlib import Path
from playwright.sync_api import sync_playwright
from build_portable import build
ROOT=Path(__file__).resolve().parent

def main():
    html=build().read_text()
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1100,'height':850});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(html,wait_until='load');page.wait_for_function('window.previewLab && previewLab.snapshot().frames>5',timeout=15000)
        state=lambda:page.evaluate('previewLab.snapshot()')
        def hold(keys,ms):
            for k in keys:page.keyboard.down(k)
            page.wait_for_timeout(ms)
            sample=state()
            for k in keys:page.keyboard.up(k)
            return sample
        def reset():page.keyboard.press('r');page.wait_for_timeout(120);page.evaluate('previewLab.clearMetrics()')
        headings=[]
        for name,keys in [('S',['s']),('SE',['s','d']),('E',['d']),('NE',['w','d']),('N',['w']),('NW',['w','a']),('W',['a']),('SW',['s','a'])]:
            reset();hold(keys,650);s=state();assert s['head']==name,(name,s['head']);assert math.hypot(*s['root'])>5;headings.append({'head':name,'mode':s['mode'],'rejected':s['rejected']})
        results=[]
        for enabled in [False,True]:
            if state()['mesh']!=enabled:page.keyboard.press('m')
            reset();walk=hold(['s'],1600);page.screenshot(path=str(ROOT/('walk-mesh.png' if enabled else 'walk-static.png')));run=hold(['Shift','s'],2200);page.screenshot(path=str(ROOT/('run-mesh.png' if enabled else 'run-static.png')));page.wait_for_timeout(1000);stop=state()
            assert walk['speed']>30 and run['speed']>58 and stop['speed']<.5,(walk['speed'],run['speed'],stop['speed'])
            assert stop['rejected']==0,stop['rejected'];assert stop['samples']>100
            if enabled:assert stop['rigFrames']>100 and stop['stancePairs']>50 and stop['maxDrift']<1e-7 and stop['air']>0,(stop['rigFrames'],stop['stancePairs'],stop['maxDrift'],stop['air'])
            results.append({k:stop[k] for k in ['mesh','samples','fps','p95','drawP95','maxGap','rigFrames','folds','air','stancePairs','maxDrift','rejected']})
        assert not errors,errors
        report={'browser':browser.version,'headings':headings,'benchmarks':results,'errors':errors};(ROOT/'browser-evidence.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2));browser.close()
if __name__=='__main__':main()
