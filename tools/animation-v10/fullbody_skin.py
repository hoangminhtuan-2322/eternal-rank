"""Offline continuous visible-surface warp; not a reconstructed 3D body.
No new pixels or occluded equipment surfaces are inferred.
"""
import numpy as np
from scipy.interpolate import RBFInterpolator
from skeletal_mesh import grid, signed_area, rasterize_mesh


def fullbody_geometry(image, source, target, spacing=8):
    source, target = [np.asarray(p, dtype=float) for p in (source, target)]
    if (image.ndim != 3 or image.shape[2] != 4 or image.dtype != np.uint8
            or source.ndim != 2 or source.shape[1] != 2 or source.shape != target.shape
            or len(source) < 3 or len(source) > 64
            or not np.isfinite(source).all() or not np.isfinite(target).all()
            or len(np.unique(source, axis=0)) != len(source)
            or np.linalg.matrix_rank(source-source.mean(axis=0)) != 2
            or not np.isfinite(spacing) or spacing < 4):
        raise ValueError('invalid full-body input')
    h,w=image.shape[:2]
    y,x=np.nonzero(image[:,:,3])
    if not len(x):
        raise ValueError('empty texture')
    bounds=(max(0,x.min()-2),max(0,y.min()-2),min(w-1,x.max()+2),min(h-1,y.max()+2))
    if np.any(source < np.array(bounds[:2])) or np.any(source > np.array(bounds[2:])):
        raise ValueError('control outside mesh bounds')
    vertices, triangles=grid(bounds,source,spacing)
    field=RBFInterpolator(source,target-source,kernel='thin_plate_spline')
    posed=vertices+field(vertices)
    ratios=signed_area(posed[triangles])/signed_area(vertices[triangles])
    error=float(np.abs(source+field(source)-target).max())
    metrics={'triangles':len(triangles),'minAreaRatio':float(ratios.min()),'maxControlError':error}
    if not np.isfinite(posed).all() or not np.isfinite(ratios).all() or np.any(ratios<=.02) or not np.isfinite(error) or error>1e-6:
        return None,metrics
    return (vertices,posed,triangles),metrics


def warp_fullbody(image, source, target, spacing=8):
    """One continuous mesh with exact registered controls, or explicit fallback.

    Preserves the source's existing visibility order. This is not a depth buffer,
    global intersection guarantee, or proof of anatomical skinning.
    """
    geometry,metrics=fullbody_geometry(image,source,target,spacing)
    if geometry is None:
        return None,metrics
    return rasterize_mesh(image,*geometry),metrics
