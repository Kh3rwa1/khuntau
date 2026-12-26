import numpy as np, gzip, json, re, os
A='addon/data/'
def rot_between(a,b):
  a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b
  if c<-.9999: 
    p=np.array([1,0,0]) if abs(a[0])<.9 else np.array([0,1,0]);p=np.cross(a,p);p/=np.linalg.norm(p);return 2*np.outer(p,p)-np.eye(3)
  K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def axis_rot(ax,t):
  ax=ax/np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def load_obj(f):
  V=[];T=[];F=[];FT=[];G=[];g=''
  for l in open(f,errors='ignore'):
    s=l.split()
    if not s: continue
    if s[0]=='v': V.append(list(map(float,s[1:4])))
    elif s[0]=='vt': T.append(list(map(float,s[1:3])))
    elif s[0]=='g': g=' '.join(s[1:])
    elif s[0]=='f':
      q=[p.split('/') for p in s[1:]];vi=[int(p[0])-1 for p in q];ti=[int(p[1])-1 if len(p)>1 and p[1] else -1 for p in q]
      for k in range(1,len(vi)-1): F.append([vi[0],vi[k],vi[k+1]]);FT.append([ti[0],ti[k],ti[k+1]]);G.append(g)
  return np.array(V),np.array(T) if T else np.zeros((0,2)),np.array(F),np.array(FT),np.array(G)
def target(p,n=19158):
  d=np.zeros((n,3))
  for l in gzip.open(A+'targets/'+p+'.target.gz','rt'):
    s=l.split()
    if len(s)==4 and s[0].isdigit(): d[int(s[0])]=[float(x) for x in s[1:]]
  return d
GR=json.load(open(A+'mesh_metadata/basemesh_vertex_groups.json'));RIG=json.load(open(A+'rigs/standard/rig.game_engine.json'))
WT=json.load(open(A+'rigs/standard/weights.game_engine.json'))['weights']
def cube(V,n): a,b=GR[n][0];return V[a:b+1].mean(0)
def fit_mhclo(path,V):
  """verts of an asset (eyebrow, hair...) placed on the current body: triples of body verts + offsets"""
  out=[];on=False;sc=np.ones(3)
  for l in open(path,errors='ignore'):
    s=l.split()
    if not s or s[0]=='#': continue
    if s[0] in('x_scale','y_scale','z_scale'): sc['xyz'.index(s[0][0])]=abs(V[int(s[1])]['xyz'.index(s[0][0])]-V[int(s[2])]['xyz'.index(s[0][0])])/float(s[3])
    if s[0]=='verts': on=True;continue
    if on:
      if s[0].isdigit():
        if len(s)==1: out.append(V[int(s[0])])
        elif len(s)>=6:
          w=[float(x) for x in s[3:6]];o=np.array([float(x) for x in s[6:9]]) if len(s)>=9 else np.zeros(3)
          out.append(w[0]*V[int(s[0])]+w[1]*V[int(s[1])]+w[2]*V[int(s[2])]+o*sc)
      else: on=False
  return np.array(out)
def vnormals(V,F):
  N=np.zeros_like(V);n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
  for k in range(3): np.add.at(N,F[:,k],n)
  return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
def adjacency(n,F):
  import scipy.sparse as sp
  e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]])
  M=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)).tocsr();M.data[:]=1
  d=np.asarray(M.sum(1)).ravel();return sp.diags(1/np.maximum(d,1))@M
def body(gender,race,muscle=.5,weight=.45,extra={},height=None):
  V,T,F,FT,G=load_obj(A+'3dobjs/base.obj');g=gender
  for r,w in race.items(): V=V+w*target(f'macrodetails/{r}-{g}-young')
  mw=[('minmuscle' if muscle<.5 else 'maxmuscle',abs(muscle-.5)*2),('averagemuscle',1-abs(muscle-.5)*2)];ww=[('minweight' if weight<.5 else 'maxweight',abs(weight-.5)*2),('averageweight',1-abs(weight-.5)*2)]
  for m,a in mw:
    for w,b in ww:
      if a*b>0:
        V=V+a*b*target(f'macrodetails/universal-{g}-young-{m}-{w}')
        p=f'macrodetails/proportions/{g}-young-{m}-{w}-idealproportions'
        if os.path.exists(A+'targets/'+p+'.target.gz'): V=V+.5*a*b*target(p)
  for t,w in extra.items(): V=V+w*target(t)
  return V,T,F,FT,G
