"""Offline eight-view painted preview, not a game renderer or anatomical rig."""
import math
import numpy as np
import cv2
from PIL import Image

HEADINGS = ('S','SE','E','NE','N','NW','W','SW')
ROOT = (128,374)
SIZE = (256,384)


def normalize_view(image):
    """Trim distant alpha noise; register visible sole band at a common root.
    The root is a silhouette estimate, not a measured anatomical ground point.
    """
    a = np.array(image.convert('RGBA'))
    solid = (a[:,:,3] >= 128).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(solid, 8)
    if n < 2:
        raise ValueError('no visible character')
    k = 1+int(np.argmax(stats[1:,4]))
    main = (labels == k).astype(np.uint8)
    if stats[k,4] < .90 * int(solid.sum()):
        raise ValueError('multiple opaque components')
    if np.any(main[[0,-1],:]) or np.any(main[:,[0,-1]]):
        raise ValueError('opaque character clipped')
    keep = cv2.dilate(main, np.ones((5,5),np.uint8)).astype(bool)
    removed = int(np.count_nonzero((a[:,:,3]>0)&~keep))
    a[~keep] = 0
    ys,xs = np.nonzero(a[:,:,3]); yb,xb=np.nonzero(main)
    x0,x1,y0,y1 = int(xs.min()),int(xs.max())+1,int(ys.min()),int(ys.max())+1
    sole = xb[yb >= yb.max()-max(2,int((yb.max()-yb.min())*.025))]
    sole_x = (float(sole.min())+float(sole.max()))/2
    sole_y = int(yb.max())
    scale = 356/(y1-y0)
    w,h = round((x1-x0)*scale),356
    if w < 1 or w > 244:
        raise ValueError('view too wide')
    crop=Image.fromarray(a[y0:y1,x0:x1]).resize((w,h),Image.Resampling.LANCZOS)
    paste=(round(ROOT[0]-(sole_x-x0)*w/(x1-x0)),round(ROOT[1]-(sole_y-y0)*h/(y1-y0)))
    if paste[0]<1 or paste[1]<1 or paste[0]+w>=SIZE[0] or paste[1]+h>=SIZE[1]:
        raise ValueError('registered view clipped')
    out=Image.new('RGBA',SIZE);out.paste(crop,paste)
    registered=(paste[0]+(sole_x-x0)*w/(x1-x0),paste[1]+(sole_y-y0)*h/(y1-y0))
    return out, {'root':ROOT,'soleEstimate':registered,'removedAlphaPixels':removed,'crop':[x0,y0,x1,y1],'paste':paste}


def select_heading(yaw, current=None, hysteresis=math.radians(5)):
    """Screen heading: 0=S, increasing toward E. Retain current near a boundary."""
    if not math.isfinite(yaw) or not math.isfinite(hysteresis) or not 0<=hysteresis<math.pi/8:
        raise ValueError('invalid angle')
    if current is not None:
        if current not in HEADINGS: raise ValueError('invalid heading')
        delta=yaw-HEADINGS.index(current)*math.pi/4
        if abs(math.atan2(math.sin(delta),math.cos(delta)))<=math.pi/8+hysteresis:
            return current
    return HEADINGS[math.floor((yaw%(2*math.pi))/(math.pi/4)+.5)%8]


def composite_equipment(body, gear, foreground):
    """Use a manually registered visible occluder mask; not inferred 3D depth.
    Body-over-gear at foreground pixels, gear-over-body elsewhere. No hidden
    body texture is reconstructed. Inputs are straight-alpha RGBA images.
    """
    if body.mode!='RGBA' or gear.mode!='RGBA' or body.size!=gear.size:
        raise ValueError('invalid layers')
    mask=np.asarray(foreground)
    if mask.shape!=(body.height,body.width) or mask.dtype!=np.bool_:
        raise ValueError('invalid foreground mask')
    front=np.array(Image.alpha_composite(body,gear))
    back=np.array(Image.alpha_composite(gear,body))
    return Image.fromarray(np.where(mask[:,:,None],back,front))


def register_visible_pair(image, soles, target=(128,360)):
    """Translate an image by the estimated midpoint of two visible sole marks.
    Manual marks are preview-only pixel coordinates, not anatomy or IK anchors.
    Reject hidden/off-image marks or clipping rather than fill missing pixels.
    """
    if image.mode!='RGBA' or image.size!=SIZE:
        raise ValueError('invalid registered image')
    pts=np.asarray(soles,dtype=float); goal=np.asarray(target,dtype=float)
    if pts.shape!=(2,2) or goal.shape!=(2,) or not np.isfinite(pts).all() or not np.isfinite(goal).all() or np.linalg.norm(pts[0]-pts[1])<4:
        raise ValueError('invalid visible marks')
    a=np.asarray(image)[:,:,3]; w,h=image.size
    for x,y in pts:
        if not (0<=x<w and 0<=y<h): raise ValueError('mark outside image')
        ix,iy=round(x),round(y)
        if not (a[max(0,iy-3):iy+4,max(0,ix-3):ix+4]>=128).any(): raise ValueError('mark not visible')
    shift=np.rint(goal-pts.mean(axis=0)).astype(int); dx,dy=map(int,shift)
    x0,y0,x1,y1=image.getbbox()
    if x0+dx<1 or y0+dy<1 or x1+dx>=w or y1+dy>=h: raise ValueError('paired registration clipped')
    out=Image.new('RGBA',image.size);out.paste(image,(dx,dy))
    return out, {'shift':[dx,dy],'soles':(pts+shift).tolist(),'rootEstimate':(pts.mean(axis=0)+shift).tolist()}
