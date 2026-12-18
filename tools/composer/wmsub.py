"""Remove the supplier's SPHINX365 PROTECTION stamp by subtraction.

Same wordmark, same place, on every sheet, and it is a constant blend: measured
across 16 sheets the delta inside its mask is -12.3 to -13.4 levels with an
interquartile range of 0-3.5, against 0.0 in a control region with no stamp. So
removal is arithmetic, not shape deletion: inside the mask, add back what the
overlay took. Pixels much darker than the stamp's own delta are his line art
crossing it and are left alone.
"""
import sys, numpy as np
from PIL import Image
M = np.load('/tmp/b/STAMP-MASK.npy')

def fix(src, dst, tol=4.0, report=False):
    im = Image.open(src).convert('RGB')
    A = np.array(im).astype(float)
    L = 0.299*A[:,:,0]+0.587*A[:,:,1]+0.114*A[:,:,2]
    gl = float(np.median(L))
    m = np.array(Image.fromarray((M*255).astype(np.uint8)).resize((im.width, im.height), Image.NEAREST)) > 127
    d = gl - L
    k = float(np.median(d[m]))
    band = m & (np.abs(d - k) <= tol)
    B = A.copy()
    B[band] = np.clip(B[band] - k, 0, 255)
    Image.fromarray(B.astype(np.uint8)).save(dst)
    if report:
        print('%-46s k %+6.1f  mask %6d  corrected %6d  left (his line) %6d' % (
            src.split('/')[-1][:46], k, int(m.sum()), int(band.sum()), int((m & ~band).sum())))
    return k, int(band.sum())

if __name__ == '__main__':
    for a in sys.argv[1:]:
        fix(a, a.replace('.png', '.wmfix.png'), report=True)
