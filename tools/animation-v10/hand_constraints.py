"""Offline visible-hand shape controls for the continuous surface warp.
These are texture sample points, not newly inferred anatomical joints.
"""
import numpy as np


def hand_controls(mask, elbow, wrist, posed_elbow, posed_wrist):
    """Select stable visible contour points and apply lower-arm rotation only.
    Return source/target controls and held-out visible samples for review.
    The original wrist control remains owned by the caller.
    """
    mask = np.asarray(mask)
    elbow, wrist, posed_elbow, posed_wrist = [np.asarray(p, float) for p in (elbow, wrist, posed_elbow, posed_wrist)]
    if (mask.ndim != 2 or mask.dtype != np.uint8 or
            not all(p.shape == (2,) and np.isfinite(p).all() for p in (elbow, wrist, posed_elbow, posed_wrist))):
        raise ValueError('invalid visible hand input')
    u, v = wrist-elbow, posed_wrist-posed_elbow
    if min(np.linalg.norm(u), np.linalg.norm(v)) < 1e-6:
        raise ValueError('degenerate arm')
    angle = np.arctan2(v[1], v[0])-np.arctan2(u[1], u[0])
    R = np.array([[np.cos(angle),-np.sin(angle)],[np.sin(angle),np.cos(angle)]])
    y,x = np.where(mask > 200)
    points = np.c_[x,y]
    distance = np.linalg.norm(points-wrist, axis=1)
    points = points[(distance >= 4)&(distance <= 15)&(points[:,1] > wrist[1]-3)]
    if len(points) < 5:
        raise ValueError('insufficient visible hand pixels')
    selected = []
    for direction in [[1,1],[-1,1],[1,-1],[-1,-1]]:
        q = points[np.argmax((points-wrist)@direction)]
        if not any(np.array_equal(q,x) for x in selected):
            selected.append(q)
    src = np.array(selected)
    held = np.array([q for q in points if not any(np.array_equal(q,x) for x in selected)])
    if len(src) < 3 or np.linalg.matrix_rank(src-src.mean(axis=0)) != 2 or not len(held):
        raise ValueError('insufficient independent hand controls')
    dst = np.array([posed_wrist+R@(q-wrist) for q in src])
    expected = posed_wrist+(held-wrist)@R.T
    return src,dst,held,expected
