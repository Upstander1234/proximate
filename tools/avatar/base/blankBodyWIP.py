# WIP (2026-12-02): blank-base body. Median of the 20 underwear kits (hair and dark hair strands excluded); the bra/briefs outline
# strokes are removed and the garment is recoloured to skin with an additive Lab offset, so every fold and curve of the garment
# stays as body shading. Not final (see the open list in the chat). Run from the repo root with SP=<output dir>.import sys,os,numpy as np,cv2
sys.path.insert(0,'tools/avatar')
import rebuildUnderwearBase as R
from PIL import Image
from scipy import ndimage as ndi
K='public/avatars/kit/'
kits=[d for d in sorted(os.listdir(K)) if d.endswith('_underwear_n')]
def comp(d):
    base=Image.new('RGBA',(479,1024),(0,0,0,0))
    for n in ['skin','top','fixed']:
        f=K+d+'/'+n+'.webp'
        if os.path.exists(f): base.alpha_composite(Image.open(f).convert('RGBA'))
    return np.array(base),np.array(Image.open(K+d+'/hair.webp').convert('RGBA'))[:,:,3]>40
V=np.full((len(kits),1024,479,3),np.nan,np.float32); anyk=np.zeros((1024,479),bool)
Y=np.arange(1024)[:,None]
for i,d in enumerate(kits):
    c,h=comp(d); L=cv2.cvtColor(c[:,:,:3],cv2.COLOR_RGB2LAB)[:,:,0].astype(np.float32)*100/255
    okp=(c[:,:,3]>40)&~ndi.binary_dilation(h,iterations=2)&~((L<55)&(Y>250))   # drop hair, and dark hair strands (not outlines)
    V[i][okp]=c[:,:,:3][okp]; anyk|=(c[:,:,3]>40)&~h
med=np.nanmedian(V,axis=0); has=~np.isnan(med[:,:,0]); del V
rgb=np.nan_to_num(med).astype(np.float32)
a=np.zeros((1024,479,4),np.uint8)
# 1. fill no-data holes (pixels hidden by hair in every kit) from neighbours
hole=anyk&~has
rgb8=cv2.inpaint(rgb.round().astype(np.uint8),(hole*255).astype(np.uint8),5,cv2.INPAINT_TELEA).astype(np.float32)
base_rgb=np.where(hole[:,:,None],rgb8,rgb)
body=anyk
tmp=np.zeros((1024,479,4),np.uint8); tmp[:,:,:3]=base_rgb.round().astype(np.uint8); tmp[:,:,3]=np.where(body,255,0)
g,_=R.garment_mask(tmp)
# 1b. remove the garment's outline strokes first (thin dark lines), so they are not carried through the recolour
Lq=cv2.cvtColor(tmp[:,:,:3],cv2.COLOR_RGB2LAB)[:,:,0].astype(np.float32)*100/255
Lbl=cv2.GaussianBlur(Lq,(0,0),3)
line0=(Lq<Lbl-5)&ndi.binary_dilation(g,iterations=7)&body&(Y>290)&(Y<780)
line0=ndi.binary_dilation(line0,iterations=1)
clean=cv2.inpaint(tmp[:,:,:3],(line0*255).astype(np.uint8),3,cv2.INPAINT_TELEA)
base_rgb=clean.astype(np.float32); tmp[:,:,:3]=clean
# 2. recolour the garment to skin KEEPING its shading: per-pixel gain = local skin colour / local garment colour (normalised convolution)
Lb=cv2.cvtColor(tmp[:,:,:3],cv2.COLOR_RGB2LAB)[:,:,0].astype(float)*100/255
skinm=body&~ndi.binary_dilation(g,iterations=4)&(Lb>84)&(Y>290)
garm=g&body
S=30.0
def nconv(m,x): 
    w=cv2.GaussianBlur(m.astype(np.float32),(0,0),S)
    return cv2.GaussianBlur((x*m[:,:,None]).astype(np.float32),(0,0),S)/np.maximum(w[:,:,None],1e-3), w
labimg=cv2.cvtColor(np.clip(base_rgb,0,255).astype(np.uint8),cv2.COLOR_RGB2LAB).astype(np.float32)
garm2=ndi.binary_dilation(g,iterations=2)&body
skinm=skinm&~ndi.binary_dilation(garm2,iterations=2)
skin_loc,ws=nconv(skinm,labimg); gar_loc,wg=nconv(garm2,labimg)
glob=np.median(labimg[skinm],0)-np.median(labimg[garm2],0)
wt=np.clip(ws/0.08,0,1)[:,:,None]
off=wt*(skin_loc-gar_loc)+(1-wt)*glob[None,None,:]
#                      # additive Lab offset: moves the garment's colour to the skin's, keeps every shadow
off[:,:,0]=np.clip(off[:,:,0],0,45); off[:,:,1:]=np.clip(off[:,:,1:],-12,12)
off=cv2.GaussianBlur(off.astype(np.float32),(0,0),4)*1.0
soft=cv2.GaussianBlur(garm2.astype(np.float32),(0,0),3)[:,:,None]
newlab=labimg+off*soft
rec=cv2.cvtColor(np.clip(newlab,0,255).astype(np.uint8),cv2.COLOR_LAB2RGB).astype(np.float32)
out=base_rgb.copy(); gm=garm2
out[gm]=rec[gm]
# 3. remove the garment's outline strokes (thin dark lines) and hair strand remnants: inpaint only those pixels
Lo=cv2.cvtColor(np.clip(out,0,255).astype(np.uint8),cv2.COLOR_RGB2LAB)[:,:,0].astype(float)*100/255
Lloc=cv2.GaussianBlur(Lo.astype(np.float32),(0,0),4)
line=(Lo<Lloc-6)&ndi.binary_dilation(g,iterations=8)&body&(Y>290)&(Y<780)
o8=np.clip(out,0,255).round().astype(np.uint8)
# 4. the garment's edge leaves a light rim on both sides of where the outline was: blend a narrow band across the seam
edge=ndi.binary_dilation(g,iterations=4)&~ndi.binary_erosion(g,iterations=4)&body&(Y>290)&(Y<780)
o8=cv2.inpaint(o8,(edge*255).astype(np.uint8),5,cv2.INPAINT_TELEA)
res=np.zeros((1024,479,4),np.uint8); res[:,:,:3]=o8; res[:,:,3]=np.where(body,255,0)
np.save(os.environ['SP']+'/g.npy',g)
Image.fromarray(res).save(os.environ['SP']+'/body3.png')
bg=Image.new('RGBA',(479,1024),(24,32,40,255)); bg.alpha_composite(Image.fromarray(res)); bg.convert('RGB').crop((60,280,420,800)).resize((720,1040)).save(os.environ['SP']+'/z.png')
