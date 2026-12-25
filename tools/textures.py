# Seal, linen, paper and window-light textures. usage: textures.py <what>
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
rs=np.random.RandomState(3)
def noise(n,cells,oct=1,seed=0):
    """tileable smooth noise, about -1..1"""
    r=np.random.RandomState(seed); o=np.zeros((n,n)); a=1.
    for k in range(oct):
        c=np.atleast_1d(cells)*2**k; c=(int(c[0]),int(c[-1])); g=r.randn(*c)
        o+=a*nd.zoom(np.pad(g,3,mode='wrap'),(n/c[0],n/c[1]),order=3,mode='grid-wrap',grid_mode=True)[int(3*n/c[0]):,int(3*n/c[1]):][:n,:n]; a*=.5
    return o/np.abs(o).max()
save=lambda a,f:Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(f)
def seal():
    n=768; y,x=np.mgrid[0:n,0:n]; x=(x+.5)/n*2-1; y=1-(y+.5)/n*2; r=np.hypot(x,y); th=np.arctan2(y,x)
    R=.86+.030*np.sin(2*th+.7)+.026*np.sin(3*th+2.1)+.020*np.sin(5*th+.4)+.012*np.sin(8*th+1.9)
    ins=r<R; d=nd.gaussian_filter(nd.distance_transform_edt(ins),7)/n*2*ins
    rim=np.sqrt(np.clip(1-(1-np.clip(d/.20,0,1))**2,0,1))                    # rounded, thick outer edge
    lump=noise(n,4,2,5)*.07+noise(n,9,1,8)*.03
    h=rim*(.86+lump)
    st=1/(1+np.exp(-(r-.615)/.011)); h=h*st+(1-st)*(.52+.012*noise(n,6,2,2))   # pressed by the stamp
    h+=.09*np.exp(-((r-.665)/.035)**2)*rim                                    # wax squeezed up around it
    line=lambda c,w,a:a*np.clip(1.6-np.abs(r-c)/w,0,1)
    h+=line(.560,.0085,.05)+line(.505,.0045,.035)
    for i in range(48):
        a=i/48*2*np.pi; q=np.hypot(x-.533*np.cos(a),y-.533*np.sin(a)); h+=.05*np.sqrt(np.clip(1-(q/.0125)**2,0,1))
    F=lambda s:ImageFont.truetype('fonts/GreatVibes-Regular.ttf',s)
    m=Image.new('L',(n*2,n*2),0); D=ImageDraw.Draw(m); c=n
    D.text((c-158,c-10),'M',font=F(292),fill=255,anchor='mm'); D.text((c+172,c-10),'N',font=F(292),fill=255,anchor='mm'); D.text((c+12,c+92),'&',font=F(150),fill=255,anchor='mm')
    m=np.array(m.resize((n,n),Image.LANCZOS))/255.; e=nd.distance_transform_edt(m>.5)/n*2
    h+=.11*np.sqrt(np.clip(np.minimum(e/.022,1),0,1))*(m>.5)
    h=nd.gaussian_filter(h,1.5)
    for i in range(9):                                                        # tiny air bubbles
        a,q=rs.rand()*6.28,rs.uniform(.66,.8); bx,by,s=q*np.cos(a),q*np.sin(a),rs.uniform(.004,.009); h-=.05*np.clip(1-((x-bx)**2+(y-by)**2)/s**2,0,1)
    k=.30*n/2; gy,gx=np.gradient(h); N=np.dstack([-gx*k,gy*k,np.ones_like(h)]); N/=np.linalg.norm(N,axis=2,keepdims=True)
    ao=np.clip(1-3.2*np.clip(nd.gaussian_filter(h,9)-h,0,1)-1.6*np.clip(nd.gaussian_filter(h,22)-h,0,1),0,1)
    al=np.clip((R-r)*n/2/1.5,0,1)
    im=np.dstack([N[...,0]*.5+.5,N[...,1]*.5+.5,np.clip(h,0,1.1)/1.1,al]); save(im,'art/seal.png'); save(ao,'art/seal_ao.png')
    L=np.array([-.5,.55,.67]); L=L/np.linalg.norm(L); s=np.clip(N@L,0,1); hv=(L+[0,0,1]);hv/=np.linalg.norm(hv); v=(s*.7+.15)*ao+.8*np.clip(N@hv,0,1)**30
    save(np.dstack([v*.9,v*.68,v*.25])*al[...,None]+(1-al[...,None])*.92,'art/seal_view.png')
def linen():
    n=640; T=60; y,x=np.mgrid[0:n,0:n]/n*T
    X=x+.16*noise(n,(3,16),2,1)*2.2; Y=y+.16*noise(n,(16,3),2,2)*2.2
    def yarn(A,B,s,cell):
        i=np.floor(A); u=A-i-.5; ii=(i.astype(int))%T; w=(.40+.10*np.random.RandomState(s).rand(T))[ii]*(1+.22*noise(n,cell,2,s))
        p=np.sqrt(np.clip(1-(u/w)**2,0,1)); tone=np.random.RandomState(s+9).randn(T)[ii]*.10; return p,i,tone
    p1,i,t1=yarn(X,Y,11,(14,T)); p2,j,t2=yarn(Y,X,12,(T,14)); sg=np.where((i+j)%2==0,1,-1)
    a=p1*(.62+.38*sg*np.cos((Y-j-.5)*np.pi)); b=p2*(.62-.38*sg*np.cos((X-i-.5)*np.pi))
    h=np.where(a>b,a*(1+t1),b*(1+t2))+.05*noise(n,(256,64),1,4)*p1+.05*noise(n,(64,256),1,5)*p2+.05*noise(n,5,3,6)
    save(nd.gaussian_filter(h,.7,mode='wrap')*.82+.04,'art/linen.png')
def paper():
    n=512; h=.5+.17*noise(n,28,4,1)+.10*noise(n,9,2,2)+.07*noise(n,120,1,3)
    m=Image.new('L',(n*3,n*3),0); D=ImageDraw.Draw(m)                          # cotton fibres
    for k in range(420):
        x,y,a=rs.rand()*n,rs.rand()*n,rs.rand()*6.28; p=[(x,y)]
        for q in range(9): a+=rs.randn()*.35; x+=np.cos(a)*4; y+=np.sin(a)*4; p.append((x,y))
        for ox in (0,n,2*n):
            for oy in (0,n,2*n): D.line([(u+ox,v+oy) for u,v in p],fill=int(rs.uniform(60,200)),width=1)
    f=nd.gaussian_filter(np.array(m)[n:2*n,n:2*n]/255.,.7); save(h+.14*f,'art/paper.png')
def gobo():
    n=384; S=1024; m=Image.new('L',(S,S),0); D=ImageDraw.Draw(m)
    def lf(x,y,a,L,W): 
        q=[(x+np.cos(a)*L*v-np.sin(a)*s*W*np.sin(np.pi*v**.8),y+np.sin(a)*L*v+np.cos(a)*s*W*np.sin(np.pi*v**.8)) for s,vs in ((1,np.linspace(0,1,12)),(-1,np.linspace(1,0,12))) for v in vs]; D.polygon(q,fill=255)
    def branch(x,y,a,k,L):
        for i in range(k):
            nx,ny=x+np.cos(a)*L*.8,y+np.sin(a)*L*.8; D.line([x,y,nx,ny],fill=255,width=5)
            for s in (-1,1): lf(nx,ny,a+s*rs.uniform(.55,1.05),L*rs.uniform(1.1,1.7),L*.24)
            x,y=nx,ny; a+=rs.uniform(-.13,.16)
        lf(x,y,a,L,L*.17)
    for x,y,a,k,L in ((-40,120,.35,6,95),(-40,420,.12,5,105),(180,-40,1.15,6,95),(560,-40,1.35,5,90),(1060,260,2.7,4,95),(1060,640,2.95,4,90),(300,1060,-.95,4,90)): branch(x,y,a,k,L)
    save(np.array(m.filter(ImageFilter.GaussianBlur(13)).resize((n,n),Image.LANCZOS))/255.,'art/gobo.png')
for w in sys.argv[1:]: globals()[w]()
