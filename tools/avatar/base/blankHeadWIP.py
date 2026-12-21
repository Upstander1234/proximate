# WIP (2026-12-02): blank-base head, painted by pixel on top of blankBodyWIP.py output. Dome and brows work; the eye whites, the left
# cheek edge and the ear still carry hair debris and need a masked redraw. Run from the repo root with SP=<dir holding body3.png>.import os,numpy as np,cv2
from PIL import Image,ImageDraw
from scipy import ndimage as ndi
from scipy.ndimage import gaussian_filter1d
SP=os.environ['SP']
im=np.array(Image.open(SP+'/body3.png')).astype(np.uint8); H,W=im.shape[:2]
eyes=np.array(Image.open('public/avatars/kit/kit_pixie_underwear_n/eyes.webp').convert('RGBA'))
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
Lv=cv2.cvtColor(im[:,:,:3],cv2.COLOR_RGB2LAB)[:,:,0].astype(float)*100/255
# tone: median of the clean cheek skin (below the eyes, away from blush/freckles/ear)
ch=im[205:235,185:285]; chm=ch[(ch[:,:,3]>0)]; tone=np.median(chm[:,:3],0).astype(np.float32); print('cheek tone',tone)
# 1. wipe the hair-affected upper face; keep eye whites/lashes (below y 168 inside the eye boxes) and everything below the eyes
wipe=np.zeros((H,W),bool); wipe[:168]=True
eyeboxes=[(147,170,196,203),(224,166,272,206)]
for x0,y0,x1,y1 in eyeboxes: wipe[y0:y1,x0:x1]=False
# bang wedge between the eyes and the hair strands beside them (pink/dark pieces)
wedge=np.zeros((H,W),np.uint8); cv2.fillPoly(wedge,[np.array([(192,160),(212,150),(230,162),(228,200),(214,200),(200,190),(192,178)],np.int32)],1)
wipe|=wedge.astype(bool)
wipe&=~((yy>200))
side=np.zeros((H,W),bool); side[150:215,118:150]=True; side[150:200,268:300]=True   # bang strands at the temples
wipe|=side&((Lv<70)|(im[:,:,0]-im[:,:,2]>45))
im[wipe,3]=0
# 2. forehead + upper face: painted skull silhouette, filled with the cheek tone and gentle shading
pts=np.array([(131,200),(128,170),(127,148),(134,120),(150,92),(176,70),(210,58),(246,58),(278,72),(299,98),(311,132),(313,165),(312,200)],np.float32)
tt=np.linspace(0,len(pts)-1,500); sx=gaussian_filter1d(np.interp(tt,np.arange(len(pts)),pts[:,0]),7,mode='nearest'); sy=gaussian_filter1d(np.interp(tt,np.arange(len(pts)),pts[:,1]),7,mode='nearest')
dome=np.zeros((H,W),np.uint8); cv2.fillPoly(dome,[np.stack([sx,sy],1).round().astype(np.int32)],1); dome=dome.astype(bool)
u=(xx-222)/92; v=(yy-130)/75
shade=1.0+0.018*np.clip(-u,-1,1)-0.05*np.clip(u,0,1)**2-0.05*np.clip(-v,0,1)**2   # a touch lighter towards the light side, darker rim
col=tone[None,None,:]*shade[:,:,None]
paint=dome&(im[:,:,3]==0)&(yy<204)
im[paint,:3]=np.clip(col[paint],0,255).astype(np.uint8); im[paint,3]=255
# 3. blend painted skin into the real face along the lower edge, smooth the wedge fill
band=ndi.binary_dilation(paint,iterations=3)&(im[:,:,3]>0)&(yy>150)&(yy<208)
bl=cv2.GaussianBlur(im[:,:,:3].astype(np.float32),(0,0),2.0)
im[band&~ndi.binary_dilation((eyes[:,:,3]>40),iterations=4),:3]=bl[band&~ndi.binary_dilation((eyes[:,:,3]>40),iterations=4)].astype(np.uint8)
# 4. brows: short tapered strokes above each eye, in the line colour
def stroke(img,pts,w0,w1,col):
    n=40; p=np.array(pts,np.float32); t=np.linspace(0,1,len(p)); tt=np.linspace(0,1,n)
    x=np.interp(tt,t,p[:,0]); y=np.interp(tt,t,p[:,1])
    ov=np.zeros((H*4,W*4),np.uint8)
    for i in range(n):
        w=(w0+(w1-w0)*tt[i])*4/2
        cv2.circle(ov,(int(x[i]*4),int(y[i]*4)),max(1,int(round(w))),255,-1)
    ov=cv2.resize(ov,(W,H),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    for c in range(3): img[:,:,c]=(img[:,:,c]*(1-ov)+col[c]*ov).astype(np.uint8)
    img[:,:,3]=np.maximum(img[:,:,3],(ov*255).astype(np.uint8))
brow=(92,56,52)
stroke(im,[(146,162),(156,155),(170,153),(186,156)],1.2,2.4,brow)
stroke(im,[(228,162),(240,157),(256,156),(270,160)],2.4,1.2,brow)
Image.fromarray(im).save(SP+'/head2.png')
bg=Image.new('RGBA',(W,H),(24,32,40,255)); bg.alpha_composite(Image.fromarray(im)); bg.alpha_composite(Image.fromarray(eyes))
bg.convert('RGB').crop((100,30,350,290)).resize((750,780),Image.LANCZOS).save(SP+'/z.png')
