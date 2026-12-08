from pathlib import Path
import base64,json
ROOT=Path(__file__).resolve().parent

def url(mime,data):return 'data:'+mime+';base64,'+base64.b64encode(data).decode('ascii')
def build():
    parent=ROOT.parent
    ik=parent/'projected-ik.mjs';loc=parent/'projected-locomotion.mjs'
    if not ik.exists(): ik=ROOT/ik.name;loc=ROOT/loc.name
    i=url('text/javascript',ik.read_bytes());l=url('text/javascript',loc.read_text().replace('./projected-ik.mjs',i).encode())
    r=url('text/javascript',(ROOT/'mesh-raster.mjs').read_bytes());lab=url('text/javascript',(ROOT/'skeletal-lab.mjs').read_text().replace('../projected-locomotion.mjs',l).replace('./mesh-raster.mjs',r).encode())
    assets={str(f.relative_to(ROOT)).replace('\\','/'):url('image/png',f.read_bytes()) for f in [ROOT/'source-S.png',*sorted((ROOT/'paired').glob('*.png')),*sorted((ROOT/'layers').glob('*.png'))]}
    html=(ROOT/'skeletal-preview.html').read_text().replace('./skeletal-lab.mjs',lab).replace('im.src=path;','im.src='+json.dumps(assets)+'[path];').replace("await (await fetch('landmarks.json')).json()",(ROOT/'landmarks.json').read_text())
    # Parenthesize the literal JSON so it is a valid const initializer.
    output=ROOT/'Ranger-Optimized-Lab.html';output.write_text(html);return output
if __name__=='__main__':print(build())
