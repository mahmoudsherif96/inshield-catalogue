"""Two builds of one sheet: the ramp as it was (WM_DB=0) and the ramp with the
deadband. ink_delta is then plate against plate, same size, same ground, same
everything else - the only difference is what the removal dropped. Positive
control is a sheet with no stamp (delta must be ~0); negative control is a build
with his dark ink switched off (delta must be enormous)."""
import os, subprocess, sys, json
import numpy as np
from PIL import Image

def lum(A): return 0.299*A[:,:,0]+0.587*A[:,:,1]+0.114*A[:,:,2]

def build(sheet, outdir, env):
    e = dict(os.environ); e.update(env); e['LIGHT_BADGES'] = '1'
    os.makedirs(outdir, exist_ok=True)
    r = subprocess.run([sys.executable, 'sheetpath.py', sheet, '--outdir', outdir,
                        '--jobs', '1', '--catalogue', 'cat-live.json'],
                       env=e, capture_output=True, text=True, timeout=90)
    return r.stdout + r.stderr

def ink(plate):
    P = np.array(Image.open(plate).convert('RGB')).astype(float)
    L = lum(P); gl = float(np.median(L))
    r0, r1 = 80, int(P.shape[0]*0.62)
    return int((np.abs(L[r0:r1]-gl) > 20).sum())

def wmpx(log):
    for ln in log.splitlines():
        if 'watermark_px' in ln:
            for tok in ln.split('|'):
                if 'watermark_px' in tok:
                    return int(tok.split()[-1])
    return -1

sheet = sys.argv[1]
h = os.path.basename(sheet)[:-4]
A = build(sheet, '/tmp/b/CTL/old', {'WM_DB': '0'})
B = build(sheet, '/tmp/b/CTL/new', {'WM_DB': '14'})
pa = '/tmp/b/CTL/old/%s-plate-1116.png' % h
pb = '/tmp/b/CTL/new/%s-plate-1116.png' % h
ia, ib = ink(pa), ink(pb)
print('%-46s ink %6d -> %6d  ink_delta %+6.2f%%  watermark_px %6d -> %6d' % (
    h[:46], ia, ib, 100.0*(ia-ib)/max(1, ia), wmpx(A), wmpx(B)))

def stronglost(pa, pb):
    """pixels that were strong ink in the old build and are not in the new one"""
    A = np.array(Image.open(pa).convert('RGB')).astype(float)
    B = np.array(Image.open(pb).convert('RGB')).astype(float)
    LA, LB = lum(A), lum(B)
    ga, gb = float(np.median(LA)), float(np.median(LB))
    r0, r1 = 80, int(LA.shape[0]*0.62)
    sa = np.abs(LA[r0:r1]-ga) > 20
    sb = np.abs(LB[r0:r1]-gb) > 20
    lost = int((sa & ~sb).sum())
    return lost, int(sa.sum())
