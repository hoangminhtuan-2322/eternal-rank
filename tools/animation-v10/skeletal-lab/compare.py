from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image,ImageDraw
import base64,io,json,numpy as np
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=b.new_page(viewport={'width':1100,'height':850});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(Path('Ranger-Optimized-Lab.html').read_text());page.wait_for_function('window.previewLab && previewLab.snapshot().frames>5',timeout=15000)
 def img(s):return Image.open(io.BytesIO(base64.b64decode(s.split(',')[1]))).convert('RGBA')
 rows=[];out=Image.new('RGB',(512,4*410),'#25352d');d=ImageDraw.Draw(out)
 page.keyboard.down('s')
 for i in range(4):
  if i==2:page.keyboard.down('Shift')
  page.wait_for_timeout(330);q=page.evaluate('previewLab.comparePose()');assert q['mode']=='skeletal-S';a,c=img(q['oldLimb']),img(q['nextLimb']);x=np.array(a).astype(float);y=np.array(c).astype(float);pa=x.copy();pb=y.copy();pa[:,:,:3]*=pa[:,:,3:4]/255;pb[:,:,:3]*=pb[:,:,3:4]/255;union=(x[:,:,3]>0)|(y[:,:,3]>0);rows.append({'meanPremultipliedRGBAError':float(np.abs(pa-pb)[union].mean()),'oldOpaque':int((x[:,:,3]>=128).sum()),'newOpaque':int((y[:,:,3]>=128).sum()),'union':int(union.sum())});out.paste(a,(0,i*410),a);out.paste(c,(256,i*410),c);d.text((4,i*410+390),'Canvas clip - same pose',fill='white');d.text((260,i*410+390),'Raster - same pose',fill='white')
 page.keyboard.up('Shift');page.keyboard.up('s');out.save('matched-review.png');print(rows);print('errors',errors);Path('quality.json').write_text(json.dumps({'poses':rows,'errors':errors},indent=2));b.close()
