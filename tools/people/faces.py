"""Other faces for the same heads: public/models/faces.json. Run after export.py has made the three bodies (same folder).
Each face is a set of MakeHuman shapes (CC0) on top of the body's own; only how far each head vertex moves is stored, in the vertex
order of man/woman/elder.json, so a face costs no triangle and no draw. A fourth number says how much of the hair's colour a vertex
takes: a moustache (men), stubble. `hair`: how much fuller (+) or closer (-) the hair lies. Face 0 is always the body's own."""
import sys,json,base64,pickle,dump
from export import *
both=lambda n,w:{f'{n.split("/")[0]}/l-{n.split("/")[1]}':w,f'{n.split("/")[0]}/r-{n.split("/")[1]}':w}
def F(hair=0,tache=0,stubble=0,**k):
  T={}
  for n,w in k.pop('t',{}).items():
    n=ALIAS.get(n,n)
    if n.startswith(('eyes/=','cheek/=','ears/=')): T.update(both(n.replace('=',''),w))
    else: T[n]=w
  return dict(hair=hair,tache=tache,stubble=stubble,t=T)
ALIAS={}
MEN=[
 # broad and square, strong jaw, thick moustache
 F(.1,1,.25,t={'head/head-square':.8,'chin/chin-width-incr':.6,'chin/chin-bones-incr':.5,'nose/nose-scale-horiz-incr':.45,'nose/nose-width3-incr':.3,'eyebrows/eyebrows-trans-down':.5,'eyes/=eye-scale-decr':.3,'mouth/mouth-scale-horiz-incr':.4}),
 # long and lean, hollow cheeks, longer nose
 F(-.45,0,.15,t={'head/head-rectangular':.6,'head/head-scale-vert-incr':.45,'cheek/=cheek-volume-decr':.8,'cheek/=cheek-bones-incr':.6,'nose/nose-scale-vert-incr':.5,'chin/chin-height-incr':.5,'mouth/mouth-lowerlip-volume-decr':.4}),
 # round and young, soft cheeks
 F(.35,0,0,t={'head/head-round':.8,'head/head-fat-incr':.45,'cheek/=cheek-volume-incr':.7,'chin/chin-height-decr':.5,'chin/chin-prominent-decr':.4,'nose/nose-scale-vert-decr':.4,'nose/nose-point-up':.5,'eyes/=eye-scale-incr':.35,'eyebrows/eyebrows-trans-up':.4}),
 # older: heavy lids, lines by the mouth, broad nose, moustache
 F(-.55,.85,.3,t={'head/head-age-incr':.9,'head/head-fat-incr':.2,'eyes/=eye-bag-incr':.8,'eyes/=eye-eyefold-down':.6,'mouth/mouth-laugh-lines-in':.8,'mouth/mouth-angles-down':.3,'nose/nose-volume-incr':.5,'nose/nose-width3-incr':.5,'ears/=ear-scale-incr':.5,'mouth/mouth-upperlip-volume-decr':.5}),
 # high cheekbones, narrow chin, full lips
 F(0,0,0,t={'head/head-invertedtriangular':.7,'cheek/=cheek-bones-incr':.9,'chin/chin-width-decr':.6,'chin/chin-triangle':.4,'mouth/mouth-lowerlip-volume-incr':.5,'mouth/mouth-upperlip-volume-incr':.5,'eyes/=eye-corner2-up':.5,'eyebrows/eyebrows-angle-up':.5,'nose/nose-flaring-incr':.4}),
 # heavy brow, deep eyes, thin moustache
 F(-.2,.6,.1,t={'head/head-diamond':.6,'forehead/forehead-nubian-decr':.3,'eyebrows/eyebrows-trans-forward':.7,'eyebrows/eyebrows-trans-down':.35,'nose/nose-hump-incr':.5,'nose/nose-scale-depth-incr':.35,'chin/chin-prominent-incr':.4,'mouth/mouth-scale-horiz-decr':.35,'head/head-fat-decr':.5}),
 # big smile lines, wide mouth, wide-set eyes, ears that stand out
 F(.15,0,.2,t={'head/head-triangular':.45,'mouth/mouth-scale-horiz-incr':.8,'mouth/mouth-dimples-in':.5,'eyes/=eye-trans-out':.4,'ears/=ear-wing-incr':.6,'nose/nose-width2-incr':.5,'nose/nose-scale-horiz-incr':.35,'chin/chin-cleft-incr':.3,'forehead/forehead-scale-vert-incr':.5}),
]
WOMEN=[
 # round, full cheeks
 F(.15,t={'head/head-round':.8,'head/head-fat-incr':.4,'cheek/=cheek-volume-incr':.6,'chin/chin-height-decr':.3,'nose/nose-point-up':.4,'mouth/mouth-scale-horiz-decr':.2}),
 # long, high cheekbones
 F(-.2,t={'head/head-oval':.4,'head/head-scale-vert-incr':.4,'cheek/=cheek-bones-incr':.8,'cheek/=cheek-volume-decr':.5,'nose/nose-scale-vert-incr':.4,'chin/chin-height-incr':.3}),
 # broad nose, wide mouth, strong jaw
 F(.1,t={'head/head-square':.45,'chin/chin-width-incr':.35,'nose/nose-scale-horiz-incr':.45,'nose/nose-flaring-incr':.4,'mouth/mouth-scale-horiz-incr':.6,'mouth/mouth-lowerlip-volume-incr':.3,'eyes/=eye-scale-decr':.2}),
 # small chin, large eyes, young
 F(.25,t={'head/head-age-decr':.6,'head/head-invertedtriangular':.45,'chin/chin-width-decr':.4,'eyes/=eye-scale-incr':.3,'eyebrows/eyebrows-trans-up':.3,'nose/nose-scale-vert-decr':.3,'mouth/mouth-scale-horiz-decr':.3}),
 # diamond face, eyes that tilt up
 F(0,t={'head/head-diamond':.7,'cheek/=cheek-bones-incr':.5,'eyes/=eye-corner2-up':.6,'eyebrows/eyebrows-angle-up':.4,'nose/nose-width2-incr':.35,'mouth/mouth-cupidsbow-incr':.5}),
 # heavier, soft jaw, lines by the mouth
 F(-.1,t={'head/head-fat-incr':.7,'head/head-age-incr':.45,'mouth/mouth-laugh-lines-in':.5,'eyes/=eye-eyefold-down':.4,'nose/nose-volume-incr':.4,'chin/chin-jaw-drop-incr':.3,'mouth/mouth-dimples-in':.4}),
]
ELDERS=[
 F(-.25,t={'head/head-age-incr':1.,'head/head-fat-decr':.6,'cheek/=cheek-volume-decr':.6,'eyes/=eye-bag-incr':.8,'mouth/mouth-laugh-lines-in':.8,'mouth/mouth-upperlip-volume-decr':.5,'chin/chin-prominent-incr':.4,'nose/nose-scale-vert-incr':.3}),
 F(.1,t={'head/head-age-incr':.6,'head/head-fat-incr':.7,'cheek/=cheek-volume-incr':.4,'nose/nose-volume-incr':.5,'nose/nose-scale-horiz-incr':.3,'eyes/=eye-eyefold-down':.6,'mouth/mouth-scale-horiz-incr':.4,'chin/chin-width-incr':.3}),
 F(-.1,t={'head/head-square':.5,'head/head-age-incr':.5,'cheek/=cheek-bones-incr':.5,'eyes/=eye-scale-decr':.3,'eyebrows/eyebrows-trans-down':.4,'mouth/mouth-angles-down':.4,'nose/nose-hump-incr':.4}),
]
FACES={'man':MEN,'woman':WOMEN,'worker':ELDERS}
UNIT=.05
def order(p): # the vertex order export.write() gives a part
  k=np.c_[p.F.reshape(-1),np.round(p.uv.reshape(-1,2)*4096)].astype(np.int64);_,first=np.unique(k,axis=0,return_index=True);return p.F.reshape(-1)[first]
def faces(kind):
  ps,sk,info=make(kind,OPT[kind]);X,V,Vr,Hm,hw=info['X'],info['V'],info['Vraw'],info['Hm'],info['headw'];onb=np.unique(info['B']);tr=cKDTree(X[onb]);out={'parts':{},'faces':[]};R=Hm[:3,:3]
  # where a moustache grows: between the nose and the upper lip, thinner towards the corners of the mouth
  lip=np.linalg.norm(target('mouth/mouth-upperlip-height-incr'),axis=1);nose=np.linalg.norm(target('nose/nose-base-up'),axis=1);phil=np.linalg.norm(target('mouth/mouth-philtrum-volume-incr'),axis=1)
  front=np.unique(info['B'][hw[info['B']].min(1)>.9]);lc=X[front][lip[front]>.6*lip.max()].mean(0);nc=X[front][nose[front]>.6*nose.max()].mean(0)
  yl,yn=lc[1],nc[1]
  ax=np.abs(X[:,0]);dh=yn-yl;c=yl+dh*.50-dh*.62*ss(.012,.056,ax);h=dh*(.34-.20*ss(.02,.056,ax));up=ss(1.45,.75,np.abs(X[:,1]-c)/h)*ss(.060,.046,ax)*(X[:,2]>lc[2]-.07)*(hw>.9)
  jaw=ss(yn+.01,yl,X[:,1])*ss(yl-.10,yl-.05,X[:,1])*(hw>.6)*ss(lc[2]-.13,lc[2]-.06,X[:,2])
  idx={}
  for p in ps:
    if p.name in('Skin','Face','Hair'): idx[p.name]=(p,order(p))
  for f in FACES[kind]:
    dV=sum(w*target(t) for t,w in f['t'].items());D=(dV@R.T)*hw[:,None]
    e0=fit_mhclo('sys/eyes/low-poly/low-poly.mhclo',Vr);e1=fit_mhclo('sys/eyes/low-poly/low-poly.mhclo',Vr+dV);DE=(e1-e0)@R.T;E0=(np.c_[e0,np.ones(len(e0))]@Hm.T)[:,:3]
    rec={}
    for n,(p,o) in idx.items():
      if n=='Face': d=DE[cKDTree(E0).query(p.V+[0,0,.0008])[1]]
      else: d=near(X[onb],p.V,D[onb],3)
      if n=='Hair':
        dd,i=tr.query(p.V,k=6);sc=X[onb][i].mean(1);far=ss(.004,.012,dd[:,0]);d=d+(p.V-sc)*(f['hair']*far)[:,None]
      a=np.zeros(len(p.V))
      if n=='Skin' and (f['tache'] or f['stubble']):
        t=near(X[onb],p.V,np.c_[up,jaw][onb],2);a=np.maximum(t[:,0]*min(1,f['tache']*1.1),t[:,1]*f['stubble']*.5);N_=near(X[onb],p.V,vnormals(X,info['B'])[onb],2);d=d+N_*(t[:,0]*f['tache']*.0035)[:,None]
      q=np.round(np.clip(d[o]/UNIT,-1,1)*127).astype(np.int8);rec[n]=np.c_[q,np.round(a[o]*127).astype(np.int8)]
    out['faces'].append(rec);m=np.abs(D).max();print(kind,len(out['faces']),'moves up to %.1f cm'%(m*100))
  # only the vertices that any face moves
  j={'n':{},'f':len(out['faces'])};
  for n in idx: A=np.stack([r[n] for r in out['faces']]);on=np.nonzero(np.abs(A).max((0,2))>0)[0];j['n'][n]=[len(idx[n][1]),base64.b64encode(on.astype(np.uint16).tobytes()).decode(),base64.b64encode(A[:,on].transpose(2,0,1).tobytes()).decode()] # channel by channel: packs better on the wire
  return j
if __name__=='__main__':
  k=sys.argv[1]
  if k=='join':
    j={'unit':UNIT/127};[j.__setitem__(kk,json.load(open(f'out/faces-{kk}.json'))) for kk in FACES];s=json.dumps(j,separators=(',',':'));open(dump.ROOT+'public/models/faces.json','w').write(s);import gzip as gz;print(len(s)//1024,'KB,',len(gz.compress(s.encode()))//1024,'KB zipped')
  else: json.dump(faces(k),open(f'out/faces-{k}.json','w'))
