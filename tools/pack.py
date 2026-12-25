# Packs the finished art into web files
from PIL import Image; import os, sys
A='C:/dev/wedding-website/assets/'
def w(im,n,**k): im.save(A+n+'.webp',method=6,**k); print(n,os.path.getsize(A+n+'.webp')//1024,'KB')
o=lambda n:Image.open(f'art/{n}.png')
if 'tex' in sys.argv:
    w(o('names').resize((1440,888),Image.LANCZOS),'names',lossless=True)
    s=o('seal').resize((512,512),Image.LANCZOS); ao=o('seal_ao').resize((512,512)).convert('L'); r,g,b,a=s.split()
    w(Image.merge('RGBA',(r,g,ao,a)),'seal',lossless=True,exact=True)
    w(b.resize((128,128),Image.LANCZOS),'seal-height',quality=90)
    w(o('linen').convert('L'),'linen',quality=72); w(o('paper').convert('L'),'paper',quality=80); w(o('gobo').convert('L').resize((256,256)),'light',quality=80)
if 'flora' in sys.argv:
    for n,z in (('a',1024),('b',1024),('c',512),('d',512)): w(o(n).resize((z,z),Image.LANCZOS),'flora-'+n,quality=86,alpha_quality=92)
