"""Offline projected limb mesh; no inferred hidden surfaces or runtime imports."""
import numpy as np
import cv2


def bone_map(a, b, c, d):
    a, b, c, d = [np.asarray(p, dtype=float) for p in (a,b,c,d)]
    u, v = b-a, d-c
    length, target = np.linalg.norm(u), np.linalg.norm(v)
    if min(length,target)<1e-6:
        raise ValueError('degenerate bone')
    u, v = u/length, v/target
    matrix = np.column_stack((v*target/length, [-v[1],v[0]])) @ np.column_stack((u,[-u[1],u[0]])).T
    return matrix, c-matrix@a


def deform(points, source, target, blend=12):
    """Continuous two-bone/translated-boot blend; exact at registered pivots."""
    points, source, target = [np.asarray(x,dtype=float) for x in (points,source,target)]
    if points.ndim!=2 or points.shape[1]!=2 or source.shape!=(3,2) or target.shape!=(3,2) or not all(np.isfinite(x).all() for x in (points,source,target)) or not np.isfinite(blend) or blend<=0 or np.min(np.diff(source[:,1]))<=2*blend:
        raise ValueError('invalid chain')
    a,b,c=source; d,e,f=target
    m,t=bone_map(a,b,d,e); n,u=bone_map(b,c,e,f)
    first=points@m.T+t; second=points@n.T+u; third=points+f-c
    def smooth(x):
        x=np.clip(x,0,1); return x*x*(3-2*x)
    j=smooth((points[:,1]-b[1]+blend)/(2*blend))[:,None]
    k=smooth((points[:,1]-c[1]+blend)/(2*blend))[:,None]
    return (first*(1-j)+second*j)*(1-k)+third*k


def grid(bounds, source, spacing=8):
    x0,y0,x1,y1=bounds
    if spacing<=0 or x1<=x0 or y1<=y0:
        raise ValueError('invalid mesh bounds')
    axes=[]
    for lo,hi,extra in [(x0,x1,source[:,0]),(y0,y1,source[:,1])]:
        axes.append(np.unique(np.r_[np.arange(lo,hi,spacing),hi,[v for v in extra if lo<v<hi]]))
    xx,yy=np.meshgrid(*axes); vertices=np.column_stack((xx.ravel(),yy.ravel()))
    w=len(axes[0]); triangles=[]
    for y in range(len(axes[1])-1):
        for x in range(w-1):
            i=y*w+x; triangles.extend([(i,i+1,i+w),(i+1,i+w+1,i+w)])
    return vertices,np.asarray(triangles,dtype=int)


def signed_area(v):
    u=v[:,1]-v[:,0]; w=v[:,2]-v[:,0]
    return u[:,0]*w[:,1]-u[:,1]*w[:,0]


def warp_mesh(image, source, target, spacing=8, blend=12):
    """Rasterize a single connected limb texture with shared mesh edges.
    Premultiplied interpolation avoids RGB halos at transparent edges.
    Reject local triangle inversions rather than silently render a fold.
    """
    h,w=image.shape[:2]; y,x=np.nonzero(image[:,:,3])
    if not len(x): raise ValueError('empty texture')
    bounds=(max(0,x.min()-2),max(0,y.min()-2),min(w-1,x.max()+2),min(h-1,y.max()+2))
    v,tri=grid(bounds,np.asarray(source),spacing); q=deform(v,source,target,blend)
    areas=signed_area(q[tri]); ratios=areas/signed_area(v[tri])
    if np.any(ratios<=.02): return None,{'triangles':len(tri),'minAreaRatio':float(ratios.min())}
    return rasterize_mesh(image, v, q, tri), {'triangles':len(tri),'minAreaRatio':float(ratios.min())}


def rasterize_mesh(image, v, q, tri):
    """Rasterize a previously checked mesh. Caller must reject folded triangles."""
    h,w=image.shape[:2]
    mx=np.full((h,w),-1,np.float32); my=mx.copy()
    for i in tri:
        a,b,c=q[i]; lo=np.maximum(np.floor(q[i].min(axis=0)).astype(int),0); hi=np.minimum(np.ceil(q[i].max(axis=0)).astype(int),[w-1,h-1])
        if np.any(hi<lo): continue
        yy,xx=np.mgrid[lo[1]:hi[1]+1,lo[0]:hi[0]+1]; delta=np.stack((xx-a[0],yy-a[1]),axis=-1)
        uv=delta@np.linalg.inv(np.column_stack((b-a,c-a))).T
        inside=(uv[:,:,0]>=-1e-7)&(uv[:,:,1]>=-1e-7)&(uv.sum(axis=2)<=1+1e-7)
        xy=v[i[0]]+uv@np.stack((v[i[1]]-v[i[0]],v[i[2]]-v[i[0]]))
        mx[yy[inside],xx[inside]]=xy[:,:,0][inside]; my[yy[inside],xx[inside]]=xy[:,:,1][inside]
    rgba=image.astype(np.float32)/255; rgba[:,:,:3]*=rgba[:,:,3:4]
    out=cv2.remap(rgba,mx,my,cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)
    out[:,:,:3]=np.divide(out[:,:,:3],out[:,:,3:4],out=np.zeros_like(out[:,:,:3]),where=out[:,:,3:4]>1e-6)
    return np.rint(np.clip(out,0,1)*255).astype(np.uint8)


def warp_proportional_mesh(image, source, target, spacing=8):
    """Fixed per-source blend, avoiding frame-dependent width switching.

    Preserves exact joint registration and the existing inversion rejection.
    Wider transition trades some local rigidity for lower fold risk.
    """
    source = np.asarray(source, dtype=float)
    if source.shape != (3, 2) or not np.isfinite(source).all():
        raise ValueError('invalid source chain')
    blend = .48 * float(np.min(np.diff(source[:, 1])))
    if blend <= 0:
        raise ValueError('invalid source chain')
    return warp_mesh(image, source, target, spacing=spacing, blend=blend)
