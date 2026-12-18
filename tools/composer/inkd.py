import sys, numpy as np
from PIL import Image
def lum(A): return 0.299*A[:,:,0]+0.587*A[:,:,1]+0.114*A[:,:,2]
src, plate = sys.argv[1], sys.argv[2]
S = np.array(Image.open(src).convert('RGB')).astype(float)
P = np.array(Image.open(plate).convert('RGB')).astype(float)
S = np.array(Image.open(src).convert('RGB').resize((P.shape[1],P.shape[0]), Image.LANCZOS)).astype(float)
gls, glp = np.median(lum(S)), np.median(lum(P))
r0, r1 = 80, int(P.shape[0]*0.62)
ls, lp = lum(S)[r0:r1], lum(P)[r0:r1]
ks = int(((ls<gls-25)|(ls>246)).sum()); kp = int(((lp<glp-25)|(lp>246)).sum())
print('%-42s src %6d plate %6d  ink_delta %+7.2f%%' % (plate.split('/')[-1][:42], ks, kp, 100.0*(ks-kp)/max(1,ks)))
