# Pixel cleanup of the ghost bra/brief lines on the composite base (C3 -> C4). Needs C3.png and g.npy (garment mask) in $SP.
import os,numpy as np,cv2
from PIL import Image
from scipy import ndimage as ndi
SP=os.environ['SP']
img=np.array(Image.open(SP+'/C3.png').convert('RGB'))
g=np.load(SP+'/g.npy')
H,W=g.shape
Y=np.arange(H)[:,None]
bgc=np.median(np.concatenate([img[:15,:15].reshape(-1,3),img[-15:,-15:].reshape(-1,3)]),0)
fg=ndi.binary_fill_holes(np.abs(img.astype(int)-bgc).sum(2)>30)
inner=ndi.binary_erosion(fg,iterations=10)                       # keep the figure's real outline
edge=g^ndi.binary_erosion(g,iterations=2)
band=ndi.binary_dilation(edge,iterations=14)&inner&(Y>300)&(Y<780)
# also the strap curves above the cups (shoulder to cup), inside the same band logic via g's top edge
lab=cv2.cvtColor(img,cv2.COLOR_RGB2LAB).astype(np.float32)
L=lab[:,:,0]; 
for it in range(3):
    lo=cv2.GaussianBlur(L,(0,0),3.5)
    d=L-lo
    line=(np.abs(d)>1.8)&band
    line=ndi.binary_dilation(line,iterations=1)
    img=cv2.inpaint(img,(line*255).astype(np.uint8),3,cv2.INPAINT_TELEA)
    lab=cv2.cvtColor(img,cv2.COLOR_RGB2LAB).astype(np.float32); L=lab[:,:,0]
# soften what is left inside the band (bilateral keeps the true outline)
sm=cv2.bilateralFilter(img,9,24,5)
w=cv2.GaussianBlur(band.astype(np.float32),(0,0),3)[:,:,None]
out=(img*(1-w)+sm*w).round().astype(np.uint8)
Image.fromarray(out).save(SP+'/C4.png')
S=Image.new('RGB',(958,1024)); S.paste(Image.open(SP+'/C3.png'),(0,0)); S.paste(Image.fromarray(out),(479,0)); S.save(SP+'/C4_vs_C3.png')
vis=np.zeros((H,W,3),np.uint8); vis[band]=(255,0,0); Image.fromarray(vis).crop((60,280,420,800)).save(SP+'/band.png')
