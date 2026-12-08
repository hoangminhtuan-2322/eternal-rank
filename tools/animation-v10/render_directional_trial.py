"""Reproduce the offline Ranger pilot from the specific 4x2 concept sheet.
Visible sole/wrist marks are manually estimated on that sheet only.
"""
import argparse, hashlib, json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from directional_preview import HEADINGS, normalize_view, register_visible_pair, select_heading, composite_equipment

MARKS={'S':[[90,369],[165,369]],'SE':[[126,369],[193,351]],'E':[[132,369],[155,348]],'NE':[[80,351],[132,368]],'N':[[93,372],[164,372]],'NW':[[129,371],[187,352]],'W':[[129,371],[109,350]],'SW':[[65,352],[128,371]]}


def trial_bow():
    # Original procedural placeholder, separate texture. Not final equipment art.
    scale=3; gear=Image.new('RGBA',(256*scale,384*scale));d=ImageDraw.Draw(gear)
    pts=[]
    for y in np.linspace(124,256,120):
        x=68+29*((y-190)/66)**2
        pts.append((round(x*scale),round(y*scale)))
    d.line(pts,fill='#352419',width=7*scale);d.line(pts,fill='#946839',width=4*scale);d.line(pts,fill='#d6b875',width=scale)
    d.line([(97*scale,124*scale),(97*scale,256*scale)],fill='#d8d2b8',width=scale)
    d.line([(68*scale,181*scale),(68*scale,199*scale)],fill='#3f2b20',width=6*scale)
    return gear.resize((256,384),Image.Resampling.LANCZOS)


def main(sheet,out):
    out.mkdir(parents=True,exist_ok=True);(out/'views').mkdir(exist_ok=True);(out/'paired').mkdir(exist_ok=True)
    source_hash=hashlib.sha256(Path(sheet).read_bytes()).hexdigest()
    if source_hash!='220e22aceff03f22e6edb5bccfad15b05672f8f5ec9183eb329b5b57bc7142fc':raise ValueError('wrong source sheet for registered marks')
    im=Image.open(sheet);w,h=im.size
    if (w,h)!=(1774,887):raise ValueError('wrong source sheet dimensions')
    old={};new={};report={};seen=set()
    review=Image.new('RGB',(1024,816),'#252e35');d=ImageDraw.Draw(review)
    for i,name in enumerate(HEADINGS):
        row,col=divmod(i,4);crop=im.crop((w*col//4,h*row//2,w*(col+1)//4,h*(row+1)//2));v,r=normalize_view(crop);p,m=register_visible_pair(v,MARKS[name]);old[name]=v;new[name]=p
        cropped=p.crop(p.getbbox());a=np.array(cropped);a[a[:,:,3]==0]=0
        raw=lambda x:hashlib.sha256(str(x.shape).encode()+x.tobytes()).hexdigest()
        if raw(a) in seen or raw(a[:,::-1]) in seen:raise ValueError('duplicate/mirrored view')
        seen.add(raw(a));v.save(out/'views'/f'{name}.png');path=out/'paired'/f'{name}.png';p.save(path)
        report[name]={'normalization':r,'paired':m,'oldPairMidpoint':np.mean(MARKS[name],axis=0).tolist(),'sha256':hashlib.sha256(path.read_bytes()).hexdigest()}
        x=col*256;y=row*408;review.paste(p,(x,y),p);d.line((x+108,y+360,x+148,y+360),fill='#52dbaf');d.text((x+8,y+390),name+' | paired sole estimate',fill='white')
        for xx,yy in m['soles']:d.ellipse((x+xx-2,y+yy-2,x+xx+2,y+yy+2),fill='#ffb64d')
    review.save(out/'paired-review.png')
    # Same heading sequence, before/after registration, with identical image size.
    frames=[];current=None
    for k in range(96):
        yaw=k*2*math.pi/96;current=select_heading(yaw,current)
        frame=Image.new('RGB',(600,440),'#252e35');dr=ImageDraw.Draw(frame)
        for x,view,root,label in [(22,old[current],374,'Lowest sole registration'),(322,new[current],360,'Paired sole registration')]:
            y=390-root;frame.paste(view,(x,y),view);dr.line((x+105,390,x+151,390),fill='#52dbaf');dr.text((x+10,412),label,fill='white')
        dr.text((12,8),f'Heading {current} | {math.degrees(yaw):.1f} deg | discrete neutral views',fill='white');frames.append(frame)
    frames[0].save(out/'directional-turn.gif',save_all=True,append_images=frames[1:],duration=83,loop=0,optimize=True)
    # Visible S hand occluder (estimated polygon from source review, not anatomy).
    b=new['S'];gear=trial_bow();mask_img=Image.new('1',b.size);ImageDraw.Draw(mask_img).polygon([(60,174),(73,174),(75,191),(70,204),(61,199),(58,187)],fill=1);mask=np.asarray(mask_img,dtype=bool)
    front=Image.alpha_composite(b,gear);occluded=composite_equipment(b,gear,mask);gear.save(out/'bow-placeholder.png');mask_img.save(out/'visible-hand-mask.png')
    gear_review=Image.new('RGB',(768,424),'#252e35');d=ImageDraw.Draw(gear_review)
    for i,(pic,label) in enumerate([(b,'Unarmed source'),(front,'Gear over body'),(occluded,'Visible hand occludes gear')]):gear_review.paste(pic,(i*256,0),pic);d.text((i*256+5,397),label,fill='white')
    gear_review.save(out/'equipment-review.png')
    fa,oa=np.array(front),np.array(occluded)
    changed=np.any(fa!=oa,axis=2)&((fa[:,:,3]>0)|(oa[:,:,3]>0));overlap=(np.asarray(b)[:,:,3]>0)&(np.asarray(gear)[:,:,3]>0)
    assert not (changed&~mask).any() and not (changed&~overlap).any()
    result={'source_sha256':source_hash,'views':report,'max_x_error_before':max(abs(v['oldPairMidpoint'][0]-128) for v in report.values()),'max_x_error_after':max(abs(v['paired']['rootEstimate'][0]-128) for v in report.values()),'gear_overlap':int(overlap.sum()),'gear_changed_pixels':int(changed.sum()),'frames':len(frames),'status':'offline concept only; no approved anatomy or camera calibration'}
    (out/'evidence.json').write_text(json.dumps(result,indent=2)+'\n');print({k:v for k,v in result.items() if k!='views'})

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('sheet');ap.add_argument('out',type=Path);args=ap.parse_args();main(args.sheet,args.out)
