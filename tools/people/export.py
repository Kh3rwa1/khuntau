import sys,json,base64,numpy as np,dump
from build import *
from PIL import Image,ImageFilter
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def pic(p): return lin(np.asarray(Image.open(p).convert('RGB'),float)/255)
def write(kind,parts,sk,clips=True):
  g=retarget.G(retarget.R+sk['rig']+'.json') if 0 else None
  names=sk['names'];buf=bytearray();views=[];acc=[]
  def add(a,ct,ty,target=None,norm=False,mm=False):
    while len(buf)%4: buf.append(0)
    o=len(buf);buf.extend(a.tobytes());v={'buffer':0,'byteOffset':o,'byteLength':a.nbytes}
    if target: v['target']=target
    if a.ndim>1 and target==34962 and a.strides[0]%4==0: pass
    views.append(v);d={'bufferView':len(views)-1,'componentType':ct,'count':len(a),'type':ty}
    if norm:d['normalized']=True
    if mm:d['min']=np.atleast_1d(a.min(0)).tolist();d['max']=np.atleast_1d(a.max(0)).tolist()
    acc.append(d);return len(acc)-1
  nodes=[{'name':sk['root'],'children':[]}];ix={}
  for n in names: ix[n]=len(nodes);t,q=sk['rest'][n];nodes.append({'name':n,'translation':[round(float(x),5) for x in t],'rotation':[round(float(x),6) for x in q]})
  for n in names: (nodes[0] if sk['par'][n]==sk['root'] else nodes[ix[sk['par'][n]]]).setdefault('children',[]).append(ix[n])
  ib=[]
  for n in names: m=np.eye(4);m[:3,:3]=sk['R'][n];m[:3,3]=sk['P'][n];ib.append(np.linalg.inv(m).T)
  ibm=add(np.array(ib,np.float32),5126,'MAT4')
  mats=[];prims=[]
  for p in parts:
    # one vertex per (point, uv)
    k=np.c_[p.F.reshape(-1),np.round(p.uv.reshape(-1,2)*4096)].astype(np.int64);_,first,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);inv=inv.reshape(-1);vi=p.F.reshape(-1)[first];uv=p.uv.reshape(-1,2)[first]
    W=p.W[vi];top=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,top,1);w/=w.sum(1,keepdims=True);wi=np.round(w*255).astype(int);wi[:,0]+=255-wi.sum(1)
    f=inv.reshape(-1,3);f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]
    A={'POSITION':add(p.V[vi].astype(np.float32),5126,'VEC3',34962,mm=True)}
    nn=np.c_[np.round(np.clip(p.N[vi]/np.maximum(np.linalg.norm(p.N[vi],axis=1,keepdims=True),1e-9),-1,1)*127),np.zeros(len(vi))].astype(np.int8)
    def padded(a,ct,ty,norm): # 4-byte stride
      i=add(a,ct,ty,34962,norm);views[-1]['byteStride']=4 if a.itemsize==1 else 4;return i
    A['NORMAL']=padded(nn,5120,'VEC3',True);A['TEXCOORD_0']=padded(np.round(np.clip(uv,0,1)*65535).astype(np.uint16),5123,'VEC2',True)
    A['JOINTS_0']=padded(top.astype(np.uint8),5121,'VEC4',False);A['WEIGHTS_0']=padded(wi.astype(np.uint8),5121,'VEC4',True)
    if np.abs(p.mo).max()>1e-5: A['_MO']=padded(np.round(np.clip(p.mo[vi]/.05,-1,1)*127).astype(np.int8),5120,'VEC4',True)
    if p.cl is not None: A['_CL']=padded(np.round(np.clip(p.cl[vi]/2,-1,1)*32767).astype(np.int16),5122,'VEC2',True) # its place on the woven cloth, metres / 2
    prims.append({'attributes':A,'indices':add(f.reshape(-1).astype(np.uint16),5123,'SCALAR',34963),'material':len(mats)});mats.append({'name':p.name,'pbrMetallicRoughness':{'baseColorFactor':COLS.get(p.name,[.8,.8,.8])+[1],'metallicFactor':0}})
  nodes.append({'name':'People','mesh':0,'skin':0});anims=[]
  def reduce(t,v,eps):
    keep=[0];i=0;n=len(t)
    while i<n-1:
      j=i+1
      while j+1<n:
        u=((t[i+1:j+1]-t[i])/(t[j+1]-t[i]))[:,None]
        if np.abs(v[i]*(1-u)+v[j+1]*u-v[i+1:j+1]).max()>eps: break
        j+=1
      keep.append(j);i=j
    return np.array(keep)
  for nm,ts,keys in (sk['clips'] if clips else []):
    S=[];Cc=[]
    for n in names:
      T,Q=keys[n];rt,rq=sk['rest'][n]
      for path,v,rest,eps in (('translation',T,rt,.0012),('rotation',Q,rq,.0025)):
        if n.startswith('Pole'): continue
        if path=='translation' and np.abs(v-rest).max()<1e-3: continue
        k=reduce(ts,v,eps)
        if len(k)==2 and np.abs(v[0]-v[-1]).max()<1e-4 and np.abs(v-v[0]).max()<eps: k=k[:1]
        a=add(ts[k].astype(np.float32),5126,'SCALAR',mm=True)
        b=add((np.round(v[k]*32767).astype(np.int16) if path=='rotation' else v[k].astype(np.float32)),5122 if path=='rotation' else 5126,'VEC4' if path=='rotation' else 'VEC3',norm=path=='rotation')
        S.append({'input':a,'output':b,'interpolation':'LINEAR'});Cc.append({'sampler':len(S)-1,'target':{'node':ix[n],'path':path}})
    anims.append({'name':nm,'samplers':S,'channels':Cc})
  # share identical key-time arrays
  j={'asset':{'version':'2.0','generator':'tools/people'},'scene':0,'scenes':[{'nodes':[0,len(nodes)-1]}],'nodes':nodes,'meshes':[{'name':'People','primitives':prims}],'materials':mats,'skins':[{'joints':[ix[n] for n in names],'inverseBindMatrices':ibm}],**({'animations':anims} if anims else {}),'accessors':acc,'bufferViews':views,'buffers':[{'byteLength':len(buf),'uri':'data:application/octet-stream;base64,'+base64.b64encode(bytes(buf)).decode()}]}
  j['extensionsUsed']=['KHR_mesh_quantization'];j['extensionsRequired']=['KHR_mesh_quantization']
  f=dump.ROOT+'public/models/'+{'man':'man','woman':'woman','worker':'elder','wear':'wear'}[kind]+'.json';open(f,'w').write(json.dumps(j,separators=(',',':')));print(f,len(open(f).read())//1024,'KB',{p.name:len(p.F) for p in parts},sum(len(p.F) for p in parts))
COLS={'Dhoti':[.03,.05,.45],'Necklace':[.68,.05,.03],'Bangles':[.88,.45,.05],'Skin':[.25,.12,.07],'Shirt':[.9,.85,.75],'Pants':[.03,.14,.04],'Belt':[.55,.04,.03],'Gamchha':[.55,.04,.03],'Hair':[.01,.008,.006],'Face':[1,1,1],'Sari':[.85,.78,.62],'SariBorder':[.48,.03,.02],'Pallu':[.85,.78,.62]}
def decal(info,eb,lash,fem=False):
  """brows and lashes laid on the face as seen from the front: alpha map over (x,y) of the raw head"""
  S=1400;o=np.zeros((S,S));Vr=info['Vraw'];ey=cube(Vr,'joint-l-eye')[1];x0,y0,k=-1.,ey+1.,S/2.
  for name,d in ((eb,'eyebrows'),(lash,'eyelashes')):
    if not name: continue
    p=f'sys/{d}/{name}/{name}';v=fit_mhclo(p+'.mhclo',Vr);_,t,f,ft,_=load_obj(p+'.obj');im=np.asarray(Image.open(p+'.png').convert('RGBA'),float)[...,3]/255;H,Wd=im.shape
    for a,b in zip(f,ft):
      P=np.c_[(v[a][:,0]-x0)*k,(y0-v[a][:,1])*k];U=t[b];mn=np.floor(P.min(0)).astype(int);mx=np.ceil(P.max(0)).astype(int)+1;mn=np.maximum(mn,0);mx=np.minimum(mx,S)
      if (mx<=mn).any(): continue
      gx,gy=np.meshgrid(np.arange(mn[0],mx[0])+.5,np.arange(mn[1],mx[1])+.5);(ax,ay),(bx,by),(cx,cy)=P;q=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
      if abs(q)<1e-9: continue
      A_=((by-cy)*(gx-cx)+(cx-bx)*(gy-cy))/q;B_=((cy-ay)*(gx-cx)+(ax-cx)*(gy-cy))/q;C_=1-A_-B_;m=(A_>=0)&(B_>=0)&(C_>=0);uu=A_*U[0,0]+B_*U[1,0]+C_*U[2,0];vv=A_*U[0,1]+B_*U[1,1]+C_*U[2,1]
      s_=im[np.clip(((1-vv)*H).astype(int),0,H-1),np.clip((uu*Wd).astype(int),0,Wd-1)]*(1 if d=='eyebrows' else 1. if fem else .75);sub=o[mn[1]:mx[1],mn[0]:mx[0]];sub[m]=np.maximum(sub[m],s_[m])
  return o,x0,y0,k
def atlas(infos):
  out=np.full((AT,AT,3),.5)
  enc=lambda r:np.sqrt(np.clip(r,0,4)/4)
  for kind,skin,eb in (('man','young_african_male/young_darkskinned_male_diffuse','eyebrow002'),('woman','young_african_female/young_darkskinned_female_diffuse','eyebrow009')):
    im=pic('sys/skins/'+skin+'.png');n=im.shape[0];ref=np.median(im[int(.2*n):int(.4*n),int(.3*n):int(.45*n)].reshape(-1,3),0);info=infos[kind];r=im/ref;yy_,xx_=np.mgrid[0:n,0:n]/n;fm=np.median(im[int(.44*n):int(.60*n),int(.80*n):int(.90*n)].reshape(-1,3),0)/ref;fz=np.clip((xx_-.70)/.06,0,1)*((yy_>.17)&(yy_<.86));r=r*(1+fz[...,None]*(1.22/fm-1));print(kind,'face to chest',fm.round(2))
    fem=kind=='woman'
    if fem: # smoother, evener skin on the face: the photo's pores and blotches read as roughness at game size
      from scipy.ndimage import gaussian_filter;bl=lambda a,q:np.stack([gaussian_filter(a[...,c_],q*n/2048) for c_ in range(3)],-1)
      r=r+fz[...,None]*.6*(bl(r,7)-r)
      vl=lambda *t:np.clip(sum(np.linalg.norm(target('mouth/'+a_),axis=1)/np.linalg.norm(target('mouth/'+a_),axis=1).max() for a_ in t),0,1)
      lips=vl('mouth-upperlip-volume-incr','mouth-lowerlip-volume-incr');ck=np.linalg.norm(target('cheek/l-cheek-bones-incr'),axis=1)+np.linalg.norm(target('cheek/r-cheek-bones-incr'),axis=1);ck/=ck.max()
    # brows and lashes, onto the picture through the position of every texel
    B,BT,T,V=info['B'],info['BT'],info['T'],info['Vraw'];h=info['headw'][B].min(1)>.6;h&=V[B][:,:,2].mean(1)>.35;dm,x0,y0,k=decal(info,eb,'eyelashes02',fem)
    for a,b in zip(B[h],BT[h]):
      U=T[b]*[n,-n]+[0,n];mn=np.maximum(np.floor(U.min(0)).astype(int),0);mx=np.minimum(np.ceil(U.max(0)).astype(int)+1,n);gx,gy=np.meshgrid(np.arange(mn[0],mx[0])+.5,np.arange(mn[1],mx[1])+.5);(ax,ay),(bx,by),(cx,cy)=U;q=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
      if abs(q)<1e-9 or gx.size==0: continue
      A_=((by-cy)*(gx-cx)+(cx-bx)*(gy-cy))/q;B_=((cy-ay)*(gx-cx)+(ax-cx)*(gy-cy))/q;C_=1-A_-B_;m=(A_>=-.02)&(B_>=-.02)&(C_>=-.02)
      px=((A_*V[a[0],0]+B_*V[a[1],0]+C_*V[a[2],0])-x0)*k;py=(y0-(A_*V[a[0],1]+B_*V[a[1],1]+C_*V[a[2],1]))*k;al=dm[np.clip(py.astype(int),0,1399),np.clip(px.astype(int),0,1399)][...,None];sub=r[mn[1]:mx[1],mn[0]:mx[0]];
      if fem:
        lw=(A_*lips[a[0]]+B_*lips[a[1]]+C_*lips[a[2]])[...,None];lw=np.clip((lw-.35)/.3,0,1);cw=(A_*ck[a[0]]+B_*ck[a[1]]+C_*ck[a[2]])[...,None]
        sub=sub*(1+.85*lw*(np.array([.92,.56,.60])-1))*(1+.5*cw*(np.array([1.12,.95,.95])-1))
      nv=sub*(1-.93*al)+.05*al;r[mn[1]:mx[1],mn[0]:mx[0]][m]=nv[m]
    lum=r.mean(-1,keepdims=True);r=np.where((lum>1.35)&(yy_[...,None]>.78),r*(1.35+.30*(lum-1.35))/np.maximum(lum,1e-6),r) # palms and soles: paler than the skin, not another skin
    I=Image.fromarray((enc(r)*255).astype(np.uint8))
    c=CELL['face_'+kind];x_=I.crop([int(FC[0]*n),int(FC[1]*n),int(FC[2]*n),int(FC[3]*n)]).resize(c[2:],Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2,60,0));out[c[1]:c[1]+c[3],c[0]:c[0]+c[2]]=np.asarray(x_)/255
    c=CELL['body_'+kind];out[c[1]:c[1]+c[3],c[0]:c[0]+c[2]]=np.asarray(I.resize(c[2:],Image.LANCZOS))/255
  e=pic('sys/eyes/materials/brown_eye.png');e=e*[1.0,1.0,1.0];lum=e.mean(-1,keepdims=True);iris=(e[...,:1]>e[...,2:]*2.2)|(lum<.05);e=np.where(iris,e*[.5,.8,1.2]*.8,e*1.05);c=CELL['eye'];out[c[1]:c[1]+c[3],c[0]:c[0]+c[2]]=np.asarray(Image.fromarray((enc(e)*255).astype(np.uint8)).resize(c[2:],Image.LANCZOS))/255
  rng=np.random.RandomState(1);c=CELL['hair'];st=rng.rand(1,256);st=.5*st+.3*np.roll(st,1)+.2*np.roll(st,-1);w=np.repeat(st,256,0);yy=np.arange(256)[:,None];w=np.stack([np.interp((np.arange(256)+6*np.sin(yy[i,0]/40+1))%256,np.arange(256),st[0]) for i in range(256)]);w=.45+1.5*w+.35*np.sin(yy/256*np.pi*2)**2;out[c[1]:c[1]+c[3],c[0]:c[0]+c[2]]=enc(np.repeat(w[...,None],3,2))
  c=CELL['cloth'];yy,xx=np.mgrid[0:256,0:256];n1=rng.rand(256,256);wv=1+.07*np.sin(xx*np.pi/2)*np.sin(yy*np.pi/2)+.10*(np.asarray(Image.fromarray((n1*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)),float)/255-.5)*8*.5+.05*(rng.rand(1,256)-.5)+.05*(rng.rand(256,1)-.5);out[c[1]:c[1]+c[3],c[0]:c[0]+c[2]]=enc(np.repeat(np.clip(wv,.6,1.3)[...,None],3,2))
  Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8)).save(dump.ROOT+'public/art/people.webp',quality=88,method=6)
if __name__=='__main__':
  import pickle,os
  k=sys.argv[1]
  if k=='atlas':
    inf={}
    for kk in ('man','woman'): inf[kk]=pickle.load(open(f'out/{kk}.pkl','rb'))
    atlas(inf);print(os.path.getsize(dump.ROOT+'public/art/people.webp')//1024,'KB atlas')
  else:
    ps,sk,info=make(k,{**OPT[k],'wear':k=='man'});sk['rig']=OPT[k]['rig'];write(k,ps,sk);info.get('wear') and write('wear',info['wear'],sk,False);pickle.dump({a:info[a] for a in('B','BT','T','Vraw','headw')},open(f'out/{k}.pkl','wb'))
