import sys,numpy as np,json,base64,bpy
import retarget,fit
from mhlib import *; from scipy.spatial import cKDTree; from PIL import Image
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
AT=1024
CELL={'face_man':(0,0,384,512),'face_woman':(384,0,384,512),'eye':(768,0,256,256),'hair':(768,256,256,256),'body_man':(0,512,384,512),'body_woman':(384,512,384,512),'cloth':(768,512,256,256),'plain':(768,768,256,256)}
FC=(.745,.335,1.0,.70) # the face's place in the skin picture: x0,y0,x1,y1 from the top
def cell(name,uv,pad=2):
  x,y,w,h=CELL[name];u=np.clip(uv[...,0],0,1);v=np.clip(uv[...,1],0,1);return np.stack([(x+pad+u*(w-2*pad))/AT,(y+pad+v*(h-2*pad))/AT],-1)
def decimate(V,F,uv,ratio,w=None):
  """uv per corner (n,3,2). w: 0..1, how strongly a vertex resists"""
  if ratio>=1: return V,F,uv
  me=bpy.data.meshes.new('m');me.from_pydata(V.tolist(),[],F.tolist());ob=bpy.data.objects.new('m',me);bpy.context.collection.objects.link(ob)
  l=me.uv_layers.new(name='u');l.data.foreach_set('uv',uv.reshape(-1).astype(np.float32))
  md=ob.modifiers.new('d','DECIMATE');md.ratio=ratio;md.use_collapse_triangulate=True
  if w is not None:
    vg=ob.vertex_groups.new(name='k')
    for i,x in enumerate(w): vg.add([i],float(x),'REPLACE')
    md.vertex_group='k';md.vertex_group_factor=6.;md.invert_vertex_group=True
  dg=bpy.context.evaluated_depsgraph_get();e=ob.evaluated_get(dg);m=e.to_mesh();m.calc_loop_triangles()
  v=np.array([x.co[:] for x in m.vertices]);f=np.array([t.vertices[:] for t in m.loop_triangles]);lp=np.array([t.loops[:] for t in m.loop_triangles]);u=np.array([x.uv[:] for x in m.uv_layers[0].data])[lp]
  e.to_mesh_clear();bpy.data.objects.remove(ob);return v,f,u
def compact(V,F,*at):
  u,i=np.unique(F,return_inverse=True);return (V[u],i.reshape(F.shape))+tuple(a[u] for a in at)
class Part:
  def __init__(s,name,V,F,uv,W,N=None,mo=None): s.name,s.V,s.F,s.uv,s.W=name,V,F,uv,W;s.N=vnormals(V,F) if N is None else N;s.mo=np.zeros((len(V),4)) if mo is None else mo;s.cl=None # cl: where a point lies on the woven cloth, metres
def near(src,q,vals,k=4):
  d,i=cKDTree(src).query(q,k=k);w=1/np.maximum(d,1e-6)**2;w/=w.sum(1,keepdims=True);return (vals[i]*w[...,None]).sum(1)
def make(kind,opt):
  g=opt['gender'];man=g=='male';sk=retarget.build(opt['rig']);names=sk['names'];iB=names.index;P=sk['P']
  race={'african':.33,'asian':.37,'caucasian':.30}
  V,T,F,FT,G=body(g,race,opt.get('muscle',.5),opt.get('weight',.42),opt['face'])
  E={}
  for k,l in {'blink':['eye-left-closure','eye-right-closure'],'smile':['mouth-corner-puller'],'open':['mouth-open'],'brow':['eyebrows-left-up','eyebrows-right-up','eyebrows-left-inner-up','eyebrows-right-inner-up']}.items():
    E[k]=sum(w*target(f'expression/units/{r}/{t}') for r,w in race.items() for t in l)
  V=V+opt.get('smile',.46)*E['smile']+opt.get('brow',.30)*E['brow']-.06*E['blink'];Vraw=V.copy()
  isb=G=='body';B=F[isb];BT=FT[isb]
  X,W,I=fit.curl_and_fit(V,sk,B,head_k=opt.get('head',1.14),lat=opt.get('lat',.90));Hs=I['Hm'][1,1];N=vnormals(X,B);nb=13380
  # ease the inner thighs apart / flatten nothing: the body is only seen at the limbs, neck and head
  mo=np.stack([-E['blink'][:,1],E['smile'][:,1],E['open'][:,1],E['brow'][:,1]],1)*Hs
  AD=adjacency(len(X),B);y=X[:,1];x=np.abs(X[:,0]);z=X[:,2];wn=lambda b:W[:,iB(b)]
  arm=wn('UpperArm.L')+wn('UpperArm.R')+wn('LowerArm.L')+wn('LowerArm.R')+wn('Fist.L')+wn('Fist.R');headw=wn('Head');leg=wn('UpperLeg.L')+wn('UpperLeg.R')+wn('LowerLeg.L')+wn('LowerLeg.R')+wn('Foot.L')+wn('Foot.R')
  shoulderY=P['UpperArm.L'][1];neckY=P['Neck'][1];hipY=P['UpperLeg.L'][1];kneeY=P['LowerLeg.L'][1]
  onb=np.zeros(len(X),bool);onb[np.unique(B)]=1
  parts=[];hidden=np.zeros(len(X),bool)
  smooth=lambda A,n:[A:=AD@A for _ in range(n)][-1] if n else A
  def shell(name,score,off,relax,ratio,hem=.006,split=None,uvs=9.,hang=None,tuck=.03):
    """cloth cut out of the body where score>0 (score in metres from the edge), lifted by off, smoothed, with a turned hem"""
    m=score[B].min(1)>-.02;f=B[m]
    Y=X+smooth(N,3)*off[:,None];Y2=Y.copy()
    for _ in range(relax): Y2=.5*Y2+.5*(AD@Y2)
    # never inside the body
    pen=np.einsum('ij,ij->i',Y2-X,N);Y2+=N*np.maximum(0,off*.55-pen)[:,None]
    if hang is not None: Y2=hang(Y2)
    # slide edge vertices onto the edge line
    gs=score[:,None];grad=np.zeros((len(X),3));
    v,f2,sc=compact(Y2,f,score)[:3];
    # clip triangles at score 0
    idx={};nv=list(v);nf=[];src=list(range(len(v)))
    A=list(np.unique(f))
    def cut(a,b):
      k=(min(a,b),max(a,b))
      if k not in idx: t=sc[a]/(sc[a]-sc[b]);idx[k]=len(nv);nv.append(v[a]*(1-t)+v[b]*t);
      return idx[k]
    for t in f2:
      q=[]
      for i in range(3):
        a,b=t[i],t[(i+1)%3]
        if sc[a]>=0:q.append(a)
        if (sc[a]>=0)!=(sc[b]>=0):q.append(cut(a,b))
      for k in range(1,len(q)-1): nf.append([q[0],q[k],q[k+1]])
    v=np.array(nv);f2=np.array(nf);v,f2=compact(v,f2)
    # rough edges after clipping: smooth the border loop
    ed={};
    for t in f2:
      for i in range(3): a,b=t[i],t[(i+1)%3];ed[(a,b)]=1
    bd=[(a,b) for (a,b) in ed if (b,a) not in ed];nx={}
    for a,b in bd: nx.setdefault(a,[]).append(b);nx.setdefault(b,[]).append(a)
    for _ in range(6):
      vv=v.copy()
      for a,l in nx.items():
        if len(l)==2: vv[a]=.5*v[a]+.25*(v[l[0]]+v[l[1]])
      v=vv
    uv=np.stack([np.arctan2(v[:,0],v[:,2]+.02)*.5/np.pi*2.2+.5+v[:,0]*.4,v[:,1]*1.],-1)
    vr,fr,_=decimate(v,f2,np.zeros((len(f2),3,2)),ratio)
    d_,i_=cKDTree(X[onb]).query(vr,k=5)
    h_=np.einsum('ijk,ijk->ij',vr[:,None]-X[onb][i_],N[onb][i_]).min(1);nn_=N[onb][i_].mean(1);nn_/=np.linalg.norm(nn_,axis=1,keepdims=True);vr=vr+nn_*np.maximum(0,.008-h_)[:,None]
    # hem: turn the edge back towards the body
    ed={}
    for t in fr:
      for i in range(3): ed[(t[i],t[(i+1)%3])]=1
    bd=[(a,b) for (a,b) in ed if (b,a) not in ed];bs=sorted({a for e in bd for a in e});tr=cKDTree(X[onb]);nn=near(X[onb],vr[bs],N[onb]);inn=vr[bs]-nn*(hem*2.2);mp={b:len(vr)+k for k,b in enumerate(bs)}
    vn=vnormals(vr,fr);V3=np.r_[vr,inn];F3=np.r_[fr,[[b,a,mp[a]] for a,b in bd],[[b,mp[a],mp[b]] for a,b in bd]].astype(int)
    N3=np.r_[vn,(vn[bs]*.3-nn*.2)];N3/=np.linalg.norm(N3,axis=1,keepdims=True)
    w=near(X[onb],V3,W[onb],6);uvv=np.stack([(V3[:,0]*2.1+V3[:,2]*1.3)%1e9,V3[:,1]*2.1],-1);uvv=.5+.48*np.sin(uvv*2.1) # folded back and forth, so there is no seam
    parts.append(Part(name,V3,F3,cell('cloth',uvv)[F3],w,N3));return V3,F3
  neckc=np.array([0,neckY,P['Neck'][2]+.01]);
  # neckline: a circle round the neck, lower in front
  nd=np.sqrt(X[:,0]**2+((z-neckc[2])*1.0)**2);front=ss(-.02,.1,z-neckc[2])
  collar=(neckY+(.015 if man else -.0)-front*(.065 if man else .13))-y+np.maximum(0,nd-.085)*.9 # >0 below the neckline
  if man:
    slv=.385;hemY=hipY+.035
    s=np.minimum.reduce([y-hemY,collar,slv-x]);s=np.where(headw>.4,-1,s)
    off=.016+.016*ss(shoulderY-.06,hemY,y)*(arm<.3)+.022*ss(.24,slv,x)*(arm>.3)
    def hang(Y):
      Y=Y.copy();t=ss(shoulderY-.12,hemY,Y[:,1])*(arm<.35);Y[:,2]+=np.where(Y[:,2]>P['Torso'][2],1,-.6)*.014*t+.004*np.sin(Y[:,0]*70+Y[:,1]*9)*t;Y[:,0]*=1+.05*t
      f=ss(.24,.36,np.abs(Y[:,0]))*(arm>.35);Y[:,1]-=f*.008*(1+np.sin(np.abs(Y[:,0])*90));return Y
    shell('Shirt',s,off,14,.17,hang=hang)
    hidden|=(s>.016)
    sh=kneeY+.045;top=hipY+.07
    s2=np.minimum(top-y,y-sh);s2=np.where(arm>.3,-1,s2);off2=.014+.03*ss(top,sh,y)
    def hang2(Y): Y=Y.copy();t=ss(hipY-.05,sh,Y[:,1]);Y[:,2]+=.006*np.sin(Y[:,0]*85)*t;return Y
    shell('Pants',s2,off2,10,.10,hang=hang2);hidden|=(s2>.016)
    s3=np.minimum(top+.006-y,y-(top-.034));s3=np.where(arm>.3,-1,s3);shell('Belt',s3,np.full(len(X),.0205),8,.12,hem=.002)
  else:
    slv=.325;hemY=hipY+.05
    s=np.minimum.reduce([y-hemY,collar,slv-x]);s=np.where(headw>.4,-1,s);off=.012+.006*ss(.22,slv,x)*(arm>.3)
    shell('Shirt',s,off,12,.11);hidden|=(s>.012)
  # ---- strips of cloth laid over the dressed torso
  tops=np.concatenate([p.V for p in parts if p.name=='Shirt']);tn=np.concatenate([p.N for p in parts if p.name=='Shirt'])
  for p in parts:
    if p.name!='Shirt': continue
    a_,b_,c_=(p.V[p.F[:,k]] for k in range(3));fn=np.cross(b_-a_,c_-a_);l_=np.linalg.norm(fn,axis=1);ok=l_>1e-9;fn=fn[ok]/l_[ok][:,None]
    out=(fn*p.N[p.F[ok,0]]).sum(1);fn*=np.sign(out)[:,None]
    for wa,wb,wc in ((.33,.33,.34),(.5,.5,0),(0,.5,.5),(.5,0,.5),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7)): tops=np.r_[tops,(a_*wa+b_*wb+c_*wc)[ok]];tn=np.r_[tn,fn]
  bodyx=onb&(arm<.6)&(headw<.6);S0=np.r_[tops,X[bodyx]+N[bodyx]*.004];SN=np.r_[tn,N[bodyx]];ST=cKDTree(S0)
  def cat(P0,n):
    P0=np.array(P0,float);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P0,axis=0),axis=1))];from scipy.interpolate import PchipInterpolator as Pc;return Pc(d,P0)(np.linspace(0,d[-1],n))
  def drape(name,e0,e1,ns,nw,lift,fold,bone=None,free=None,thick=.006,taper=None):
    a=cat(e0,ns);b=cat(e1,ns);g=np.zeros((ns,nw,3));u=np.linspace(0,1,nw)
    for j in range(nw): g[:,j]=a*(1-u[j])+b*u[j]
    fr=np.zeros((ns,nw)) if free is None else np.repeat(free(np.linspace(0,1,ns))[:,None],nw,1)
    for it in range(5):
      q=g.reshape(-1,3);d,i=ST.query(q,k=6);w=1/np.maximum(d,1e-3)**2;w/=w.sum(1,keepdims=True);p=(S0[i]*w[...,None]).sum(1);nn=(SN[i]*w[...,None]).sum(1);nn/=np.linalg.norm(nn,axis=1,keepdims=True)
      h=np.einsum('ij,ij->i',q-p,nn);want=np.where(fr.reshape(-1)>.5,np.maximum(h,lift),lift);g=(q+nn*(want-h)[:,None]).reshape(ns,nw,3);NN=nn.reshape(ns,nw,3)
      for _ in range(2):
        gg=g.copy();gg[1:-1]=.5*g[1:-1]+.25*(g[:-2]+g[2:]);gg[:,1:-1]=.6*gg[:,1:-1]+.2*(gg[:,:-2]+gg[:,2:]);g=gg
    sv=np.linspace(0,1,ns)[:,None];g=g+NN*(fold(sv,u[None,:])[...,None])
    q=g.reshape(-1,3);d,i=ST.query(q,k=10);w=1/np.maximum(d,1e-3)**2;w/=w.sum(1,keepdims=True);nn=(SN[i]*w[...,None]).sum(1);nn/=np.linalg.norm(nn,axis=1,keepdims=True);h=np.einsum('ijk,ik->ij',q[:,None]-S0[i],nn).min(1);g=(q+nn*np.maximum(0,lift*.75-h)[:,None]).reshape(ns,nw,3)
    # two sides: the outside, and the inside a little behind it, joined at the rim
    gi=g-NN*thick;Vv=np.r_[g.reshape(-1,3),gi.reshape(-1,3)];n0=ns*nw;fs=[]
    q=lambda i,j:i*nw+j
    for i in range(ns-1):
      for j in range(nw-1): fs+= [[q(i,j),q(i+1,j),q(i+1,j+1)],[q(i,j),q(i+1,j+1),q(i,j+1)]]
    fs=np.array(fs);nn=np.cross(Vv[fs[:,1]]-Vv[fs[:,0]],Vv[fs[:,2]]-Vv[fs[:,0]]);
    if (nn*NN.reshape(-1,3)[fs[:,0]]).sum()<0: fs=fs[:,::-1]
    rim=[(q(i,0),q(i+1,0)) for i in range(ns-1)]+[(q(ns-1,j),q(ns-1,j+1)) for j in range(nw-1)]+[(q(i+1,nw-1),q(i,nw-1)) for i in range(ns-1)][::-1]+[(q(0,j+1),q(0,j)) for j in range(nw-1)][::-1]
    F3=np.r_[fs,[[b,a,a+n0] for a,b in rim],[[b,a+n0,b+n0] for a,b in rim]]
    if fs is not None and opt.get('inside',True): bk=fs[:,::-1]+n0;F3=np.r_[F3,bk[free is not None and np.repeat(free(np.linspace(0,1,ns))[:-1]>.5,(nw-1)*2) if free is not None else np.zeros(len(bk),bool)]]
    vn=vnormals(Vv[:n0],fs);N3=np.r_[vn,-vn];w=near(X[bodyx],Vv,W[bodyx],8)
    for _ in range(1): 
      k=[iB(b) for b in ('UpperLeg.L','UpperLeg.R','LowerLeg.L','LowerLeg.R')];w[:,iB('Hips')]+=w[:,k].sum(1);w[:,k]=0
      for s in 'LR': w[:,iB('Shoulder.'+s)]+=w[:,iB('UpperArm.'+s)];w[:,iB('UpperArm.'+s)]=0
    uu=np.stack(np.broadcast_arrays(u[None,:],sv*3),-1).reshape(-1,2);uu[:,1]=.5+.48*np.sin(uu[:,1]*3);uv=cell('cloth',np.r_[uu,uu]);parts.append(Part(name,Vv,F3,uv[F3],w,N3));dl=np.r_[0,np.cumsum(np.linalg.norm(np.diff(g[:,nw//2],axis=0),axis=1))];dl=np.minimum(dl,dl[-1]-dl) if man else dl[-1]-dl;cl=np.stack(np.broadcast_arrays(u[None,:],dl[:,None]),-1).reshape(-1,2);parts[-1].cl=np.r_[cl,cl];return g,NN
  ny=neckY
  def skirt(dh):
    """cloth round both legs. The panchi saree: an upper cloth whose two edges end in steps over the long one. The panchi dhoti (dh): full at the
    thighs, gathered to a pleated fall in front, its edge at the calf. Every point keeps its place on the cloth (cl) for the woven checks and borders"""
    nonlocal hidden
    NA=56 if dh else 40;yt=hipY+(.075 if dh else .10);yb=-1+(.235 if dh else .045);cz=float(P['Hips'][2])
    legm=onb&(arm<.2)&(y<yt+.05)&(headw<.1);LV=X[legm];th=-np.pi+np.arange(NA)/NA*2*np.pi;dirs=np.stack([np.sin(th),np.cos(th)],1);rr=[];TG=np.linspace(0,1,17)
    for t in TG:
      yy=yt+(yb-yt)*t;m=np.abs(LV[:,1]-yy)<.05;Q=LV[m][:,[0,2]]-[0,cz]
      sup=(Q@dirs.T).max(0);rr.append([min((sup[j]/max(1e-6,dirs[j]@d) for j in range(NA) if dirs[j]@d>.25)) for d in dirs])
    R=np.array(rr);R=np.array([np.maximum.accumulate(R[:,j]*np.r_[np.ones(5),np.linspace(1,.93,len(TG)-5)]) for j in range(NA)]).T
    for _ in range(3): R=.5*R+.25*(np.roll(R,1,1)+np.roll(R,-1,1))
    fb=np.abs(np.cos(th))[None];sd=np.abs(np.sin(th))[None];fr=np.exp(-(th/.30)**2)[None]
    def layer(ts,off,lip=None):
      tt=np.array(ts)[:,None];B0=np.array([np.interp(ts,TG,R[:,j]) for j in range(NA)]).T
      if dh:
        r=B0+np.where(tt<.02,.016,.024)+(.012+.034*sd+.012*fb)*ss(.02,.32,tt)-.020*sd*ss(.62,1,tt)
        at_=np.abs(th)[None];r=r-(.030*np.exp(-((at_-.52)/.20)**2)+.034*np.exp(-((at_-np.pi)/.30)**2))*ss(.25,.75,tt);sw_=np.sin(at_*7.5-tt*9.) # full over each leg, drawn in beside the fall and behind; folds that hang from the waist and swing round the thigh
        r=r+(.0095*np.sign(sw_)*np.abs(sw_)**.7+.004*np.sin(th[None]*19+tt*5))*ss(.05,.3,tt)*(1-fr)+fr*(.022+.010*np.cos(th*42)[None])*ss(.0,.12,tt)
      else:
        r=B0+np.where(tt<.02,.012,.017)+(.018+.03*fb)*ss(.1,1,tt)+off*ss(.03,.25,tt)
        fc=np.exp(-((((th-.18+np.pi)%(2*np.pi))-np.pi)/.55)**2)[None];r=r+(.010*fc*np.cos(th*28)[None]+.0065*(1-fc)*np.cos(th*11+tt*1.2))*ss(.02,.35,tt)*(.5+.5*tt)*(.55 if off else 1)
      yy=yt+(yb-yt)*tt+(-(.055*np.exp(-(th/.42)**2)[None]-.03*sd**2)*ss(.55,1,tt) if dh else 0)*np.ones((1,NA))
      if lip: r=np.r_[r,r[-1:]-lip];yy=np.r_[yy,yy[-1:]+.002];tt=np.r_[tt,tt[-1:]]
      v=np.stack([np.sin(th)*r,yy*np.ones((1,NA)),cz+np.cos(th)*r],-1);n=len(v);ff=[]
      for i in range(n-1):
        for j in range(NA): a,b,c,d=i*NA+j,i*NA+(j+1)%NA,(i+1)*NA+j,(i+1)*NA+(j+1)%NA;ff+=[[a,c,d],[a,d,b]]
      N_=vnormals(v.reshape(-1,3),np.array(ff)).reshape(n,NA,3)
      if lip: # the turned edge does not round the light off the cloth above it
        m_=n-1;N_[:m_]=vnormals(v[:m_].reshape(-1,3),np.array(ff)[:(m_-1)*NA*2]).reshape(m_,NA,3)
      hT=(yt-kneeY)/(yt-yb);w=np.zeros((n,NA,len(names)));q0=np.clip(.5+.62*v[...,0]/np.maximum(r,1e-3),0,1);q0=q0*q0*(3-2*q0)
      thg=ss(.06,hT*.9,tt)*np.ones((1,NA));shn=ss(hT*.92,hT*1.35,tt)*np.ones((1,NA));w[...,iB('Hips')]=1-thg
      for s_,q in (('L',q0),('R',1-q0)): w[...,iB('UpperLeg.'+s_)]=thg*(1-.5*shn)*q;w[...,iB('LowerLeg.'+s_)]=thg*.5*shn*q
      cl=np.stack(np.broadcast_arrays(th[None]*.17,tt*(yt-yb)),-1)
      cc=lambda A,e=None:np.concatenate([A,A[:,:1] if e is None else e],1) # the seam at the back is a column of its own: the weave runs up to it from both sides
      e=cl[:,:1].copy();e[...,0]+=2*np.pi*.17;return cc(v),cc(N_),cc(w),cc(cl,e),tt[:,0]
    def tube(name,Ls,inner=False):
      Vs,Nn,Ws,Cs,Us,Fs=[],[],[],[],[],[];o=0
      for v,N_,w,cl,t in Ls:
        n,m=v.shape[:2];fs=[]
        for i in range(n-1):
          for j in range(m-1): a,b,c,d=i*m+j,i*m+j+1,(i+1)*m+j,(i+1)*m+j+1;fs+=[[a,c,d],[a,d,b]]
        fs=np.array(fs);v,N_,w,cl2=v.reshape(-1,3),N_.reshape(-1,3),w.reshape(-1,len(names)),cl.reshape(-1,2);u=.5+.48*np.sin(np.stack([cl2[:,0]*18,cl2[:,1]*7],-1))
        if inner: k=len(v);v=np.r_[v,v-N_*.006];N_=np.r_[N_,-N_];w=np.r_[w,w];cl2=np.r_[cl2,cl2];u=np.r_[u,u];fs=np.r_[fs,fs[:,::-1]+k] # the far inside of the hem, seen under a lifted step
        Vs.append(v);Nn.append(N_);Ws.append(w);Cs.append(cl2);Us.append(u);Fs.append(fs+o);o+=len(v)
      f=np.concatenate(Fs);parts.append(Part(name,np.concatenate(Vs),f,cell('cloth',np.concatenate(Us))[f],np.concatenate(Ws),np.concatenate(Nn)));parts[-1].cl=np.concatenate(Cs)
    cut_=lambda L,a,b:tuple(x[a:b] for x in L)
    if dh: L=layer([0,.05,.13,.24,.36,.49,.62,.75,.87,.95,1],0);tube('Dhoti',[cut_(L,0,9)]);d_=parts.pop();tube('Dhoti',[cut_(L,8,11)],True);e_=parts.pop();o=len(d_.V);q=Part('Dhoti',np.r_[d_.V,e_.V],np.r_[d_.F,e_.F+o],np.r_[d_.uv,e_.uv],np.r_[d_.W,e_.W],np.r_[d_.N,e_.N]);q.cl=np.r_[d_.cl,e_.cl];parts.append(q);return
    A_=layer([0,.05,.13,.22,.31,.39,.46],.024,.012);B_=layer([.42,.52,.61],.012,.012);C_=layer([.57,.68,.79,.88,.95,1],0)
    tube('Sari',[A_,B_,cut_(C_,0,4)]);tube('SariBorder',[cut_(C_,3,6)],True);hidden|=(y<yt-.02)&(y>-1+.13)&(arm<.3)
    return A_[0][:6],A_[1][:6],yt+(yb-yt)*A_[4][:6],yt
  if man:
    skirt(1)
    sx=lambda d,pts:[(p[0]+d,p[1],p[2]) for p in pts]
    L=[(.085,-.02+hipY+.2,.16),(.088,.14,.17),(.088,.28,.17),(.088,ny-.06,.11),(.075,ny+.015,.03),(.045,ny+.035,-.075),(0,ny+.035,-.10)]
    mir=[(-p[0],p[1],p[2]) for p in L[:-1]][::-1];C=np.array(L+mir)
    nrm=np.array([(1,0,0)]*4+[(.9,-.3,.2),(.35,-.9,-.1),(0,-1,0),(-.35,-.9,-.1),(-.9,-.3,.2)]+[(-1,0,0)]*4,float);C[-1,1]+=.05
    drape('Gamchha',C-nrm*.030,C+nrm*.042,34,6,.016,lambda s,u:.006*np.cos(u*np.pi*4)+.004*(1-np.cos(s*np.pi*2)))
  else:
    SK,NS,ys,yt=skirt(0)
    kk=ys>yt-.6;S0=np.r_[S0,SK[kk].reshape(-1,3)];SN=np.r_[SN,NS[kk].reshape(-1,3)];S0=S0+0;ST=cKDTree(S0)
    up=[(-.20,hipY+.16,.03),(-.12,hipY+.30,.14),(-.035,.23,.17),(.045,ny-.09,.12),(.075,ny-.01,.02),(.065,ny-.06,-.09),(.02,.18,-.13),(0,.02,-.12),(0,-.16,-.15),(.01,-.30,-.17)]
    lo=[(-.12,hipY+.07,.12),(.0,hipY+.17,.15),(.115,.14,.15),(.155,.30,.10),(.155,shoulderY+.055,.0),(.165,.28,-.09),(.175,.13,-.09),(.17,.0,-.08),(.17,-.16,-.12),(.175,-.32,-.15)]
    pal=lambda s:(s>.62).astype(float)
    g0,NN0=drape('Pallu',up,lo,28,9,.018,lambda s,u:(.0085*np.cos(u*np.pi*6+s*2.2)+.006)*(.55+.45*ss(.35,.5,s))*(1-.0*s),free=pal)
    hidden|=False
    sb=[p for p in parts if p.name=='Shirt'][0];pp=parts[-1];n0=28*9;of=pp.F[(pp.F<n0).all(1)];A0=pp.V[of[:,0]];E1=pp.V[of[:,1]]-A0;E2=pp.V[of[:,2]]-A0
    def under(o,d):
      h=np.cross(d,E2);a=(E1*h).sum(1);a=np.where(np.abs(a)<1e-12,1e-12,a);f=1/a;S=o-A0;u=f*(S*h).sum(1);q=np.cross(S,E1);v_=f*(q@d);t=f*(E2*q).sum(1);return bool(((u>=0)&(v_>=0)&(u+v_<=1)&(np.abs(t)<.06)).any())
    un=lambda n:n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
    pts=np.array([under(o,n) for o,n in zip(sb.V,un(sb.N))]);k=~(pts[sb.F].all(1)&np.array([under(c,n) for c,n in zip(sb.V[sb.F].mean(1),un(sb.N[sb.F].mean(1)))]));sb.F=sb.F[k];sb.uv=sb.uv[k]
    # ---- beads round the neck and bangles at the wrists
    def cord(name,C,r,closed,bone,seg=5,bead=0):
      C=np.array(C);n=len(C);t=np.roll(C,-1,0)-np.roll(C,1,0);t/=np.linalg.norm(t,axis=1,keepdims=True);c=C.mean(0);a=C-c;a-=(a*t).sum(1,keepdims=True)*t;a/=np.linalg.norm(a,axis=1,keepdims=True);b=np.cross(t,a);an=np.arange(seg)/seg*2*np.pi
      rr=r*(1+bead*np.where(np.arange(n)%2,1,-.45));d=a[:,None]*np.cos(an)[None,:,None]+b[:,None]*np.sin(an)[None,:,None];v=C[:,None]+d*rr[:,None,None];f=[]
      for i in range(n):
        for k in range(seg): p,q=i*seg+k,i*seg+(k+1)%seg;u,w_=((i+1)%n)*seg+k,((i+1)%n)*seg+(k+1)%seg;f+=[[p,u,w_],[p,w_,q]]
      v=v.reshape(-1,3);f=np.array(f);d=d.reshape(-1,3)
      if (np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])*d[f[:,0]]).sum()<0:f=f[:,::-1]
      w=near(X[bodyx],v,W[bodyx],6) if bone is None else np.eye(len(names))[[iB(bone)]*len(v)]
      return v,f,d,w
    def join(name,L):
      o=0;Vs=[];Fs=[]
      for l in L: Fs.append(l[1]+o);o+=len(l[0])
      v=np.concatenate([l[0] for l in L]);f=np.concatenate(Fs);parts.append(Part(name,v,f,np.tile(cell('plain',np.array([[.5,.5]]))[0],(len(f),3,1)),np.concatenate([l[3] for l in L]),np.concatenate([l[2] for l in L])))
    a_=np.arange(36)/36*2*np.pi;ring=np.c_[np.sin(a_)*(.078+.012*ss(-.2,1,np.cos(a_))),neckY-.012-.075*ss(-.3,1,np.cos(a_)),np.cos(a_)*.10+neckc[2]]
    SB=np.r_[X[bodyx]];NB=N[bodyx];tr=cKDTree(SB)
    for _ in range(4): d,i=tr.query(ring,k=4);p=SB[i].mean(1);n_=NB[i].mean(1);n_/=np.linalg.norm(n_,axis=1,keepdims=True);ring=ring+n_*(.0085-((ring-p)*n_).sum(1))[:,None];ring=.5*ring+.25*(np.roll(ring,1,0)+np.roll(ring,-1,0))
    join('Necklace',[cord('n',ring,.0062,True,None,4,.35)])
    L=[]
    for s_ in 'LR':
      p0,p1=P['LowerArm.'+s_],P['Fist.'+s_]
      for q_ in (.86,.90,.94):
        c=p0+(p1-p0)*q_;m=(W[:,iB('LowerArm.'+s_)]>.4)&(np.abs(X[:,0]-c[0])<.012);cc=X[m].mean(0) if m.any() else c;r=np.linalg.norm((X[m]-cc)[:,1:],axis=1).max()+.004
        L.append(cord('b',[[c[0]+.003*np.sin(t*2),cc[1]+np.sin(t)*r,cc[2]+np.cos(t)*r] for t in np.arange(11)/11*2*np.pi],.0036,True,'LowerArm.'+s_,3))
    join('Bangles',L)
  # ---- skin: what still shows
  keep=~hidden[B].all(1);bf,bt=B[keep],BT[keep]
  # hair cover: where the scalp is
  Hv=(headw>.5);eyeL=(I['Hm']@np.append(cube(V,'joint-l-eye'),1))[:3];ey=eyeL[1];topY=X[:nb,1].max();hh=topY-ey
  ears=np.zeros(len(X))
  import os
  for f_ in ('l-ear-scale-incr','r-ear-scale-incr'):
    if os.path.exists(A+'targets/ears/'+f_+'.target.gz'): ears+=np.linalg.norm(target('ears/'+f_),axis=1)
  ear=ears>.004;earz=X[ear&(x>x[ear].max()-.02),2].mean() if ear.any() else -.03
  zf=X[:nb][headw[:nb]>.5][:,2].max();zz=(z-earz)/(zf-earz)
  line=np.interp(zz,[-1.5,-.35,-.05,.12,.30,.52,.8,1.1],[-.62,-.50,-.12,-.02,.20,.47,.56,.56] if man else [-.72,-.56,-.10,.06,.20,.40,.50,.50])*hh+ey
  if not man: line=line+hh*ss(.35,.8,zz)*(.27*np.exp(-np.abs(X[:,0]/.024)**1.5)-.20*ss(.035,.075,x))
  score=np.where(Hv&~ear,y-line,-1.);score=np.where(ear,-1,score)
  sm=score.copy()
  for _ in range(2 if man else 4): sm=np.where(score>-.5,.5*sm+.5*(AD@np.where(sm>-.5,sm,score.min()*0-.01)),-1)
  ctr=np.array([0,ey+.02,earz]);rel=X-ctr;ang=np.arctan2(rel[:,0],rel[:,2]);el=np.arctan2(rel[:,1],np.hypot(rel[:,0],rel[:,2]))
  rng=np.random.RandomState(4)
  if man:
    th_=.006+.017*ss(0,.09,sm)*(.55+.45*ss(ey+.02,topY,y));th_*=1+.22*np.sin(ang*9+el*7)*np.sin(el*11+1.3)+.12*np.sin(ang*23+el*5)
  else:
    bk_=ss(.03,-.10,rel[:,2]);hk_=opt.get('hair',1.);th_=.004+.024*hk_*ss(0,.06,sm)+.012*bk_*ss(0,.08,sm);part_=np.exp(-(X[:,0]/.008)**2)*ss(ey+.05,ey+.09,y)*(rel[:,2]>-.05);th_=th_*(1-.8*part_)*(1+.09*np.sin(rel[:,2]*150+np.abs(X[:,0])*60))
  hx=np.where(sm>-.5,sm,-1);er=ear*1.
  for _ in range(2): er=np.maximum(er,(AD@er>0)*1.)
  nearear=er>0;hx=np.where(ear&(y-line>-.01),.0,hx)
  m=hx[B].min(1)>-.012;f=B[m];Y=X+smooth(N,2)*np.where(hx>0,th_,.0015)[:,None]
  Y=np.where((hx<0)[:,None],X-N*.004,Y)
  a_=compact(Y,f,np.stack([ang,el],1),W,np.exp(-(hx/.012)**2)*(rel[:,2]>.0));u_=np.stack([.5+.49*np.sin(a_[2][:,0]*2.0),np.clip(a_[2][:,1]/1.6*.5+.5,0,1)],-1)
  if not man: # cut exactly along the hairline, then even the edge out: the body's own triangles made a row of scallops
    pv,pf,pu,pk=a_[0],a_[1],u_,a_[4];ps_=compact(Y,f,hx+.0)[2];base=compact(X,f,N);nv,nu_,nk,nf,new=list(pv),list(pu),list(pk),[],{}
    def cut(a,b):
      k_=(min(a,b),max(a,b))
      if k_ not in new: t_=ps_[a]/(ps_[a]-ps_[b]);new[k_]=len(nv);nv.append((base[0][a]*(1-t_)+base[0][b]*t_)+(base[2][a]*(1-t_)+base[2][b]*t_)*.0022);nu_.append(pu[a]*(1-t_)+pu[b]*t_);nk.append(1.)
      return new[k_]
    for t in pf:
      q=[]
      for i in range(3):
        a,b=t[i],t[(i+1)%3]
        if ps_[a]>=0: q.append(a)
        if (ps_[a]>=0)!=(ps_[b]>=0): q.append(cut(a,b))
      for k in range(1,len(q)-1): nf.append([q[0],q[k],q[k+1]])
    nv,nf,nu_,nk=compact(np.array(nv),np.array(nf),np.array(nu_),np.array(nk));ed={(t[i],t[(i+1)%3]) for t in nf.tolist() for i in range(3)};nb_={}
    for a,b in ed:
      if (b,a) not in ed: nb_.setdefault(a,[]).append(b);nb_.setdefault(b,[]).append(a)
    front_=nv[:,2]>earz
    for _ in range(8):
      vv=nv.copy()
      for a,l in nb_.items():
        if len(l)==2 and front_[a]: vv[a]=.5*nv[a]+.25*(nv[l[0]]+nv[l[1]])
      nv=vv
    e_=[a for a in nb_ if front_[a]];d_,i_=cKDTree(X[onb]).query(nv[e_],k=4);n_=N[onb][i_].mean(1);h_=np.einsum('ijk,ik->ij',nv[e_][:,None]-X[onb][i_],n_).min(1);nv[e_]+=n_*np.maximum(0,.0018-h_)[:,None]
    a_=(nv,nf,a_[2],a_[3],nk);u_=nu_
  v,f2,u2=decimate(a_[0],a_[1],u_[a_[1]],.42 if man else .33,None if man else a_[4]) # a woman's hairline keeps its points: it was a row of spikes
  parts.append(Part('Hair',v,f2,cell('hair',u2),near(X[onb],v,W[onb],3)))
  if not man: # hair gathered low at the back: a knot, wound round
    from math import pi
    nape=X[(hx>.02)&(np.abs(X[:,0])<.03)&(rel[:,2]<0)];c=np.array([0,ey-.02,nape[:,2].min()-.034]);nu,nv=18,11;U,Vv=np.meshgrid(np.linspace(0,2*pi,nu+1),np.linspace(0,pi,nv));r=1+.07*np.sin(U*2+Vv*7)
    b=np.stack([  .062*r*np.sin(Vv)*np.cos(U),.054*r*np.sin(Vv)*np.sin(U),-.040*r*np.cos(Vv)],-1)+c;q=[]
    for i in range(nv-1):
      for j in range(nu): a,d=i*(nu+1)+j,(i+1)*(nu+1)+j;q+=[[a,d,d+1],[a,d+1,a+1]]
    q=np.array(q);bv=b.reshape(-1,3);nn=bv-c
    if (np.cross(bv[q[:,1]]-bv[q[:,0]],bv[q[:,2]]-bv[q[:,0]])*nn[q[:,0]]).sum()<0:q=q[:,::-1]
    N3=vnormals(bv,q);N3=N3+0;uv=np.stack([.5+.48*np.sin(U*1.),Vv/pi],-1).reshape(-1,2);w=np.zeros((len(bv),len(names)));w[:,iB('Head')]=1
    h=parts.pop();o=len(h.V);parts.append(Part('Hair',np.r_[h.V,bv],np.r_[h.F,q+o],np.r_[h.uv,cell('hair',uv)[q]],np.r_[h.W,w],np.r_[h.N,N3]))
  # scalp under the hair goes too
  kill=((hx>.05)&~nearear)[bf].all(1);bf,bt=bf[~kill],bt[~kill]
  tu=T[bt].copy();tu[...,1]=1-tu[...,1]
  inface=((tu[...,0]>FC[0])&(tu[...,0]<FC[2])&(tu[...,1]>FC[1])&(tu[...,1]<FC[3])).all(1)
  uv=np.where(inface[:,None,None],cell('face_'+('man' if man else 'woman'),np.stack([(tu[...,0]-FC[0])/(FC[2]-FC[0]),(tu[...,1]-FC[1])/(FC[3]-FC[1])],-1)),cell('body_'+('man' if man else 'woman'),tu))
  wt=np.zeros(len(X));fw=headw*ss(-.01,.05,z-earz-.02);wt=np.clip(fw*.8+np.abs(mo).max(1)/.006,0,1);wt=np.maximum(wt,.6*(wn('Fist.L')+wn('Fist.R')))
  hs=(headw[bf].min(1)>.5)&(z[bf].min(1)>earz-.02)
  wt=np.maximum(wt,.45*(ear*1.)*(headw>.5))
  v,f,ww=compact(X,bf,wt);vv,ff,uu=decimate(v,f,uv,opt.get('skin',.185),ww)
  parts.insert(0,Part('Skin',vv,ff,uu,near(X[onb],vv,W[onb],3),(lambda n:n/np.linalg.norm(n,axis=1,keepdims=True))(near(X[onb],vv,N[onb],3)),near(X[onb],vv,mo[onb],3)))
  def wear(): # what the wardrobe can put on him
    nonlocal S0,SN,ST
    out=[];n0=len(parts)
    # a cloth over the left shoulder: down the chest, down the back
    C=np.array([(.112,.02,.17),(.112,.14,.17),(.112,.28,.17),(.118,ny-.07,.10),(.125,ny-.02,.0),(.12,ny-.08,-.09),(.115,.26,-.15),(.112,.14,-.15),(.112,.0,-.14)]);d=np.array([.075,0,0])
    drape('Shawl',C-d,C+d*np.array([[1]]*3+[[.75]]+[[.62]]+[[.75]]+[[1]]*3),30,8,.017,lambda s_,u:.0065*np.cos(u*np.pi*5+s_*1.5)+.004)
    # a fold of the waist cloth in front, over the shorts
    P0=[p for p in parts if p.name in('Pants','Belt')];S0=np.r_[S0]*1.;SN=SN*1.
    S0=np.concatenate([p.V for p in P0]+[p.V[p.F].mean(1) for p in P0]);SN=np.concatenate([p.N for p in P0]+[p.N[p.F].mean(1) for p in P0]);ST=cKDTree(S0)
    k=len(parts);yb_=kneeY+.09;yt_=hipY+.055
    a=[(-.075,yt_,.16),(-.085,(yt_+yb_)/2,.17),(-.06,yb_,.17)];b=[(.075,yt_,.16),(.085,(yt_+yb_)/2,.17),(.06,yb_,.17)];drape('Fold',a,b,12,9,.030,lambda s_,u:(.012*np.cos(u*np.pi*6)+.006)*(.4+.6*s_),free=lambda t:(t>.35)*1.)
    # a sleeveless vest, and the shoulders it leaves bare
    ah=(.150+.55*np.maximum(0,shoulderY-.03-y))-x;sv=np.minimum.reduce([y-(hipY+.02),collar-.012,np.where(y>shoulderY-.16,ah,1.)]);sv=np.where((headw>.4),-1,sv)
    hang_=lambda Y:Y+np.stack([np.zeros(len(Y)),np.zeros(len(Y)),np.where(Y[:,2]>P['Torso'][2],1,-.6)*.012*ss(shoulderY-.12,hipY,Y[:,1])*(np.abs(Y[:,0])<.3)],1)
    shell('Vest',sv,.014+.021*ss(shoulderY-.06,hipY+.1,y)*(arm<.3),12,.2,hang=hang_)
    sel=hidden[B].any(1)&(y[B].min(1)>shoulderY-.24)&~(sv>.03)[B].all(1)&(headw[B].max(1)<.5);ff_=B[sel];tu_=T[BT[sel]].copy();tu_[...,1]=1-tu_[...,1];v,f,_=compact(X,ff_,wt);v,f,u=decimate(v,f,cell('body_man',tu_),.2)
    parts.append(Part('VestSkin',v,f,u,near(X[onb],v,W[onb],3),un_(near(X[onb],v,N[onb],3))))
    # hair combed back, longer on top
    hh_=ss(-.0,.07,sm);t_=.007+hh_*(.020+.014*ss(ey+.03,topY,y)+.012*ss(.02,-.08,rel[:,2]));t_=t_*(1+.10*np.sin(ang*34+np.sin(el*3)));Y=X+smooth(N,2)*np.where(hx>0,t_,.0015)[:,None];Y[:,2]-=np.where(hx>0,hh_*.012,0);Y=np.where((hx<0)[:,None],X-N*.004,Y)
    a_=compact(Y,B[hx[B].min(1)>-.012],np.stack([ang,el],1));u_=np.stack([.5+.49*np.sin(a_[2][:,0]*2.0),np.clip(a_[2][:,1]/1.6*.5+.5,0,1)],-1);v,f,u=decimate(a_[0],a_[1],u_[a_[1]],.42);parts.append(Part('HairBack',v,f,cell('hair',u),near(X[onb],v,W[onb],3)))
    # a cloth wound round the head, knotted at the side
    HV=np.r_[[p for p in parts if p.name=='Hair'][0].V,X[onb&(headw>.6)]]-ctr;TH=np.arange(28)/28*2*np.pi;lay=[(.052,.0,.022,.013),(.078,.35,.024,.017),(.104,-.25,.022,.014)];Vs=[];Fs=[];Us=[];o=0
    for h0,tl,ht,th_ in lay:
      hgt=h0+.022*np.cos(TH+tl)*-1+.006*np.sin(TH*2+tl);R_=[]
      for a,hg in zip(TH,hgt):
        d=np.array([np.sin(a),np.cos(a)]);q=HV[np.abs(HV[:,1]-hg)<.022][:,[0,2]];al=q@d;pr=np.abs(q@[d[1],-d[0]]);R_.append(al[pr<.03].max())
      R_=np.array(R_)
      for _ in range(3): R_=np.maximum(R_,.5*R_+.25*(np.roll(R_,1)+np.roll(R_,-1)))
      sg=8;an=np.arange(sg)/sg*2*np.pi;rr=R_[:,None]+.004+th_*.5+np.cos(an)[None]*th_*(1+.12*np.sin(TH*9+tl*5))[:,None];yy_=hgt[:,None]+np.sin(an)[None]*ht;v=np.stack([np.sin(TH)[:,None]*rr,yy_,np.cos(TH)[:,None]*rr],-1).reshape(-1,3)+ctr;f=[]
      for i in range(28):
        for k_ in range(sg): p,q,u1,w1=i*sg+k_,i*sg+(k_+1)%sg,((i+1)%28)*sg+k_,((i+1)%28)*sg+(k_+1)%sg;f+=[[p,q,w1],[p,w1,u1]]
      Vs.append(v);Fs.append(np.array(f)+o);o+=len(v);Us.append(np.tile([.5,.5],(len(v),1))+.4*np.stack([np.repeat(np.sin(TH*3),sg),np.tile(np.sin(an),28)],-1))
    kn=ctr+np.array([-np.sin(1.0)*.0,0,0]);q=HV[np.abs(HV[:,1]-.07)<.03];dk=np.array([-.72,-.69]);r_=(q[:,[0,2]]@dk).max()+.024;kn=ctr+[dk[0]*r_,.066,dk[1]*r_]
    g=[(np.stack([.026*np.sin(b_)*np.cos(a_2),.023*np.sin(b_)*np.sin(a_2),.022*np.cos(b_)],-1)+kn).reshape(-1,3) for a_2,b_ in [np.meshgrid(np.linspace(0,2*np.pi,10),np.linspace(0,np.pi,7))]][0];f=[]
    for i in range(6):
      for j in range(9): p,q=i*10+j,(i+1)*10+j;f+=[[p,q,q+1],[p,q+1,p+1]]
    f=np.array(f);nn=np.cross(g[f[:,1]]-g[f[:,0]],g[f[:,2]]-g[f[:,0]]);f=f if (nn*(g[f[:,0]]-kn)).sum()>0 else f[:,::-1];Vs.append(g);Fs.append(f+o);o+=len(g);Us.append(np.full((len(g),2),.5))
    for sg_,ln in ((-1,.15),(1,.12)): # its two ends
      n_=7;c=np.array([kn+[-.004*i,-ln*i/6-.004,-.012*np.sin(i*.7)-.006*i+sg_*.008*i/2] for i in range(n_)]);w_=np.array([.012+.016*min(1,i/3) for i in range(n_)]);sd=np.array([.55,0,-.83])*1.;nr=np.array([-.83,0,-.55])
      g=np.concatenate([np.stack([c-sd*w_[:,None]+nr*q_,c+nr*(q_+.004),c+sd*w_[:,None]+nr*q_],1) for q_ in (.003,-.003)],1).reshape(-1,3);f=[]
      ord_=[0,1,2,5,4,3]
      for i in range(n_-1):
        for j in range(6): p,q=i*6+ord_[j],i*6+ord_[(j+1)%6];f+=[[p,p+6,q+6],[p,q+6,q]]
      f+=[[36+ord_[0],36+ord_[j],36+ord_[j+1]] for j in range(1,5)];f=np.array(f);mid=c[np.minimum(f[:,0]//6,6)];nn=np.cross(g[f[:,1]]-g[f[:,0]],g[f[:,2]]-g[f[:,0]]);f=f if (nn*(g[f[:,0]]-mid)).sum()>0 else f[:,::-1];Vs.append(g);Fs.append(f+o);o+=len(g);Us.append(np.stack([np.tile([.1,.5,.9]*2,n_),np.repeat(np.linspace(.1,.9,n_),6)],-1))
    v=np.concatenate(Vs);f=np.concatenate(Fs);f=f if (np.cross(v[f[:200,1]]-v[f[:200,0]],v[f[:200,2]]-v[f[:200,0]])*((v[f[:200]].mean(1)-ctr)*[1,0,1])).sum()>0 else np.r_[f[:28*8*2*3][:,::-1],f[28*8*2*3:]]
    w=np.zeros((len(v),len(names)));w[:,iB('Head')]=1;parts.append(Part('Turban',v,f,cell('cloth',np.concatenate(Us))[f],w))
    out=parts[n0:];del parts[n0:];return out
  un_=lambda n:n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
  # ---- eyes
  ev=fit_mhclo('sys/eyes/low-poly/low-poly.mhclo',Vraw);_,et,ef,eft,_=load_obj('sys/eyes/low-poly/low-poly.obj');ev=(np.c_[ev,np.ones(len(ev))]@I['Hm'].T)[:,:3];eu=et[eft].copy();eu[...,1]=1-eu[...,1]
  en=vnormals(ev,ef);fr=(ev[ef][:,:,2].mean(1)>eyeL[2]+.004);w=np.zeros((len(ev),len(names)));w[:,iB('Head')]=1
  v,f,w,en=compact(ev,ef[fr],w,en);parts.append(Part('Face',v-[0,0,.0008],f,cell('eye',eu[fr]),w,en))
  info=dict(eye=eyeL,headtop=topY,X=X,V=V,Vraw=Vraw,B=B,BT=BT,T=T,Hm=I['Hm'],headw=headw)
  if opt.get('wear') and man: info['wear']=wear()
  return parts,sk,info
OPT={'man':dict(gender='male',rig='casual_male',muscle=.56,weight=.36,face={'nose/nose-scale-horiz-incr':.4,'mouth/mouth-lowerlip-volume-incr':.35,'mouth/mouth-upperlip-volume-incr':.3,'eyes/l-eye-scale-incr':.45,'eyes/r-eye-scale-incr':.45}),
 # women: an oval face with a small soft chin, large eyes, fine brows that do not frown, full lips with a smile; hair combed close to the head
 'woman':dict(gender='female',rig='casual_female',muscle=.40,weight=.42,head=1.05,smile=.72,brow=.10,hair=.52,face={'head/head-oval':.6,'head/head-scale-horiz-decr':.45,'chin/chin-width-decr':.65,'chin/chin-prominent-decr':.25,'chin/chin-height-incr':.15,'chin/chin-bones-decr':.4,'neck/neck-scale-horiz-decr':.95,'neck/neck-scale-depth-decr':.75,'eyebrows/eyebrows-trans-up':.35,'eyebrows/eyebrows-trans-backward':.7,'eyebrows/eyebrows-angle-up':.15,'nose/nose-scale-horiz-decr':.25,'nose/nose-width3-decr':.3,'nose/nose-volume-decr':.3,'nose/nose-scale-vert-decr':.25,'nose/nose-scale-depth-decr':.25,'nose/nose-hump-decr':.5,'mouth/mouth-lowerlip-volume-incr':.12,'mouth/mouth-upperlip-volume-incr':.2,'mouth/mouth-trans-backward':.45,'mouth/mouth-cupidsbow-incr':.4,'eyes/l-eye-scale-incr':.75,'eyes/r-eye-scale-incr':.75,'eyes/l-eye-corner2-up':.3,'eyes/r-eye-corner2-up':.3,'cheek/l-cheek-bones-incr':.3,'cheek/r-cheek-bones-incr':.3,'cheek/l-cheek-volume-incr':.15,'cheek/r-cheek-volume-incr':.15}),
 'worker':dict(gender='female',rig='worker_female',muscle=.45,weight=.52,head=1.07,smile=.66,brow=.12,hair=.6,face={'chin/chin-width-decr':.5,'chin/chin-prominent-decr':.3,'chin/chin-height-decr':.2,'head/head-oval':.45,'head/head-scale-horiz-decr':.35,'neck/neck-scale-horiz-decr':.9,'neck/neck-scale-depth-decr':.7,'eyebrows/eyebrows-trans-up':.35,'eyebrows/eyebrows-trans-backward':.6,'nose/nose-scale-vert-decr':.25,'nose/nose-scale-depth-decr':.25,'nose/nose-hump-decr':.4,'nose/nose-width3-decr':.15,'mouth/mouth-lowerlip-volume-incr':.1,'mouth/mouth-upperlip-volume-incr':.15,'mouth/mouth-trans-backward':.4,'cheek/l-cheek-bones-incr':.45,'cheek/r-cheek-bones-incr':.45,'eyes/l-eye-scale-incr':.6,'eyes/r-eye-scale-incr':.6})}
if __name__=='__main__':
  from prev import *
  COL={'Skin':(.55,.36,.25),'Shirt':(.9,.88,.82),'Pants':(.2,.42,.23),'Dhoti':(.15,.2,.7),'Necklace':(.8,.1,.1),'Bangles':(.8,.5,.1),'Belt':(.75,.2,.17),'Gamchha':(.78,.22,.18),'Hair':(.12,.1,.09),'Face':(1,1,1),'Sari':(.9,.86,.78),'SariBorder':(.7,.2,.15),'Pallu':(.9,.8,.6)}
  k=sys.argv[1];ps,sk,info=make(k,OPT[k]);print({p.name:(len(p.V),len(p.F)) for p in ps},sum(len(p.F) for p in ps))
  V=[];F=[];N=[];C=[];o=0
  for p in ps: V.append(p.V);F.append(p.F+o);N.append(p.N);C.append(np.tile(COL[p.name],(len(p.V),1)));o+=len(p.V)
  V,F,N,C=map(np.concatenate,(V,F,N,C));e=info['eye'][1]
  sheet([raster(V,F,C,700,0,None,N),raster(V,F,C,700,.8,None,N),raster(V,F,C,700,3.14,None,N),raster(V,F,C,700,.5,(-.2,.2,e-.2,e+.2),N),raster(V,F,C,700,1.57,(-.25,.2,e-.2,e+.2),N)],f'out/b-{k}.jpg')
