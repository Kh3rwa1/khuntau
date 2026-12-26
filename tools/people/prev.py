# quick look at a mesh: flat shaded orthographic pictures (numpy z-buffer), to judge shapes without the game
import numpy as np
from PIL import Image
def raster(V,F,col,size=700,yaw=0,box=None,N=None):
  c,s=np.cos(yaw),np.sin(yaw);X=V[:,0]*c+V[:,2]*s;Z=-V[:,0]*s+V[:,2]*c;Y=V[:,1]
  x0,x1,y0,y1=box or (X.min()-.05,X.max()+.05,Y.min()-.05,Y.max()+.05);k=size/(y1-y0);w=int((x1-x0)*k)
  im=np.ones((size,w,3))*.8;zb=np.full((size,w),-1e9);px=(X-x0)*k;py=(y1-Y)*k
  P=np.c_[X,Y,Z];n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12);L=np.array([.4,.5,.77])
  if N is not None: Nn=np.c_[N[:,0]*c+N[:,2]*s,N[:,1],-N[:,0]*s+N[:,2]*c]
  for i,f in enumerate(F):
    if n[i,2]<=0: continue
    ax,bx,cx=px[f];ay,by,cy=py[f];X0,X1=int(max(0,min(ax,bx,cx))),int(min(w-1,max(ax,bx,cx)))+1;Y0,Y1=int(max(0,min(ay,by,cy))),int(min(size-1,max(ay,by,cy)))+1
    if X0>=X1 or Y0>=Y1: continue
    gx,gy=np.meshgrid(np.arange(X0,X1)+.5,np.arange(Y0,Y1)+.5);d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
    if abs(d)<1e-9: continue
    a=((by-cy)*(gx-cx)+(cx-bx)*(gy-cy))/d;b=((cy-ay)*(gx-cx)+(ax-cx)*(gy-cy))/d;g=1-a-b;m=(a>=-.001)&(b>=-.001)&(g>=-.001);z=a*Z[f[0]]+b*Z[f[1]]+g*Z[f[2]];sub=zb[Y0:Y1,X0:X1];m&=z>sub
    sub[m]=z[m]
    if N is not None: nn=a[...,None]*Nn[f[0]]+b[...,None]*Nn[f[1]]+g[...,None]*Nn[f[2]];sh=.35+.65*np.clip((nn@L)/np.maximum(np.linalg.norm(nn,axis=-1),1e-9),0,1)
    else: sh=np.full(a.shape,.35+.65*max(0,n[i]@L))
    cc=col[f];cv=a[...,None]*cc[0]+b[...,None]*cc[1]+g[...,None]*cc[2];im[Y0:Y1,X0:X1][m]=(cv*sh[...,None])[m]
  return Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8))
def sheet(ims,f): 
  h=max(i.height for i in ims);o=Image.new('RGB',(sum(i.width for i in ims),h));x=0
  for i in ims:o.paste(i,(x,0));x+=i.width
  o.save(f)
