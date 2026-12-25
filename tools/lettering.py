# Turns the names into "handwriting": red = ink, green = the moment the pen passes there
import numpy as np, uharfbuzz as hb, freetype as ft, math, sys
from PIL import Image
from scipy import ndimage as nd
from skimage.morphology import skeletonize
FONT='fonts/GreatVibes-Regular.ttf'; PX=290
def shape(t):
    b=hb.Blob.from_file_path(FONT); f=hb.Font(hb.Face(b)); buf=hb.Buffer(); buf.add_str(t); buf.guess_segment_properties(); hb.shape(f,buf,{'kern':True,'liga':True,'calt':True})
    k=PX/1000; x=0; r=[]
    for i,p in zip(buf.glyph_infos,buf.glyph_positions): r.append((i.codepoint,(x+p.x_offset)*k,t[i.cluster])); x+=p.x_advance
    return r,x*k
face=ft.Face(FONT); face.set_pixel_sizes(0,PX)
def glyph(g):
    face.load_glyph(g,ft.FT_LOAD_RENDER|ft.FT_LOAD_NO_HINTING); b=face.glyph.bitmap
    a=np.array(b.buffer,np.uint8).reshape(b.rows,b.pitch)[:,:b.width] if b.rows else np.zeros((0,0),np.uint8)
    return a,face.glyph.bitmap_left,face.glyph.bitmap_top
N8=[(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
def trace(m,rtl=False):
    """order the skeleton pixels the way a pen would travel: straight on at crossings, then back for the leftovers"""
    sk=np.pad(skeletonize(m),4); L=sk.copy(); P=np.argwhere(sk)
    if not len(P): return []
    deg=nd.convolve(sk.astype(int),np.ones((3,3),int),mode='constant')-1
    E=P[deg[P[:,0],P[:,1]]==1]; E=E if len(E) else P
    cur=E[np.argmin((-1 if rtl else 1)*E[:,1]+.25*E[:,0])]; out=[]; hist=[]; n=len(P)
    while True:
        out.append(cur); L[cur[0],cur[1]]=False; hist=(hist+[cur])[-9:]
        if len(out)==n: break
        w=np.argwhere(L[cur[0]-1:cur[0]+2,cur[1]-1:cur[1]+2])-1
        if not len(w): w=np.argwhere(L[cur[0]-3:cur[0]+4,cur[1]-3:cur[1]+4])-3   # step over a crossing
        if len(w):
            d=cur-hist[0]; k=np.hypot(*w.T); cur=cur+w[np.argmax((w@d)/k/(np.hypot(*d) or 1)-.02*k)]
        else:
            R=np.argwhere(L); cur=R[np.argmin(((R-cur)**2).sum(1))]; hist=[]
    return np.array(out)-4
def times(m,rtl=False):
    """time map for one shape, plus the length of the stroke (traced at half size, it is plenty)"""
    T=np.zeros(m.shape,np.float32); path=trace(m[::2,::2]>110,rtl)
    if not len(path): return T,0
    s=np.ones(m[::2,::2].shape,bool); s[path[:,0],path[:,1]]=False; t=np.zeros(s.shape,np.float32); t[path[:,0],path[:,1]]=np.arange(len(path))*2
    ix=nd.distance_transform_edt(s,return_distances=False,return_indices=True); t=t[ix[0],ix[1]]
    return np.kron(t,np.ones((2,2),np.float32))[:m.shape[0],:m.shape[1]],len(path)*2
if __name__=='__main__':
    lines=[('Mohammad Ali',1),('&',.78),('Nur Shafeeqah',1)]
    W,H=1800,1110; base=[300,610,935]
    cov=np.zeros((H,W),np.float32); tm=np.full((H,W),1e9,np.float32); t=0.
    for (txt,_),y in zip(lines,base):
        gs,w=shape(txt); x0=(W-w)/2; dots=[]
        for g,x,ch in gs:
            a,l,top=glyph(g)
            if ch==' ' or a.size==0: t+=90; continue
            X,Y=int(round(x0+x+l)),y-top; lab,n=nd.label(a>60,np.ones((3,3))); parts=[(lab==i)*a for i in range(1,n+1)]
            parts=[p for p in parts if (p>110).sum()>60]; parts.sort(key=lambda p:-(p>110).sum())
            for p in parts:
                T,L=times(p); r=slice(Y,Y+a.shape[0]),slice(X,X+a.shape[1]); q=p.astype(np.float32)/255
                near=nd.binary_dilation(p>0,iterations=3)
                tm[r]=np.where(near,np.minimum(tm[r],T+t),tm[r]); cov[r]=np.maximum(cov[r],q); t+=L+22
        t+=150
    tm/=t; hole=tm>2; _,ix=nd.distance_transform_edt(hole,return_indices=True); tm=tm[ix[0],ix[1]]
    im=np.dstack([cov*255,tm*255,np.zeros_like(cov)]).clip(0,255).astype(np.uint8)
    Image.fromarray(im).save('art/names.png'); print('stroke length',t)
    fr=[Image.fromarray((255-255*cov*(tm<k)).astype(np.uint8)).resize((600,370)) for k in (.12,.25,.4,.55,.75,1.1)]
    s=Image.new('L',(1800,740)); [s.paste(f,((i%3)*600,(i//3)*370)) for i,f in enumerate(fr)]; s.save('art/names_view.png')
