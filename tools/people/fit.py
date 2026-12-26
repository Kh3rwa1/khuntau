# MakeHuman body -> the game's skeleton (T-pose, new proportions)
import numpy as np
from mhlib import *
from scipy.spatial import cKDTree
def curl_and_fit(V,sk,F,head_k=1.13,lat=1.0,torso_w=1.0):
  """V: base mesh (decimetres). sk: retarget.build() result. Returns positions in skin space and weights (n, bones)."""
  n=len(V);J={b:(cube(V,r['head']['cube_name']),cube(V,r['tail'].get('cube_name') or r['head']['cube_name'])) for b,r in RIG.items()}
  W=np.zeros((n,len(RIG)));bn=list(RIG)
  for b,l in WT.items():
    for i,w in l: W[i,bn.index(b)]+=w
  W/=np.maximum(W.sum(1,keepdims=True),1e-9)
  # 1. a relaxed hand: each finger joint bends a little, thumb across
  M={b:np.eye(4) for b in bn}
  def rotabout(p,R): m=np.eye(4);m[:3,:3]=R;m[:3,3]=p-R@p;return m
  for s,sg in (('l',1),('r',-1)):
    h0,h1=J['hand_'+s];a=J['index_01_'+s][0];b=J['pinky_01_'+s][0];along=J['middle_01_'+s][0]-h0;across=a-b
    palm=np.cross(across,along)*sg;palm/=np.linalg.norm(palm) # towards the palm side, checked below
    ax=np.cross(along,palm)
    th=J['thumb_03_'+s][1]
    if (th-h0)@palm<0: ax=-ax
    for f,ang in (('index',(.35,.55,.4)),('middle',(.42,.62,.45)),('ring',(.48,.68,.45)),('pinky',(.52,.7,.45))):
      cur=np.eye(4)
      for k in range(3):
        b=f'{f}_0{k+1}_{s}';p=(cur@np.append(J[b][0],1))[:3];cur=rotabout(p,axis_rot(ax,ang[k]))@cur;M[b]=cur
    cur=np.eye(4)
    for k,ang in enumerate((.1,.25,.3)):
      b=f'thumb_0{k+1}_{s}';p=(cur@np.append(J[b][0],1))[:3];cur=rotabout(p,axis_rot(ax*.5+along/np.linalg.norm(along)*np.linalg.norm(ax)*.5*(1 if True else -1),ang))@cur;M[b]=cur
  Vh=np.c_[V,np.ones(n)];T=np.einsum('ij,jkl->ikl',W,np.array([M[b] for b in bn]));V=np.einsum('ikl,il->ik',T,Vh)[:,:3]
  # 2. bone segments on the game's skeleton
  P=sk['P'];S=.1*1.70/((V[GR['body'][0][0]:13380,1].max()-V[:13380,1].min())/10)/1.0
  um=np.linalg.norm(J['upperarm_l'][1]-J['upperarm_l'][0]);S=(np.linalg.norm(P['LowerArm.L']-P['UpperArm.L'])/um)*.96
  seg={}
  def put(b,p0,p1,wid=1.0):
    a0,a1=J[b];d=a1-a0;L=np.linalg.norm(d);t=p1-p0;R=rot_between(d,t);u=d/L
    sc=S*lat*wid*(np.eye(3)-np.outer(u,u))+np.outer(u,u)*np.linalg.norm(t)/L
    m=np.eye(4);m[:3,:3]=R@sc;m[:3,3]=p0-m[:3,:3]@a0;seg[b]=m
  for s,g in (('l','L'),('r','R')):
    put('upperarm_'+s,P['UpperArm.'+g],P['LowerArm.'+g]);put('lowerarm_'+s,P['LowerArm.'+g],P['Fist.'+g])
    put('thigh_'+s,P['UpperLeg.'+g],P['LowerLeg.'+g]);put('calf_'+s,P['LowerLeg.'+g],P['Foot.'+g])
    m=np.eye(4);m[:3,:3]=seg['lowerarm_'+s][:3,:3]@np.diag([1,1,1]);# the hand: same turn as the forearm, true size
    a0,a1=J['lowerarm_'+s];R=rot_between(a1-a0,P['Fist.'+g]-P['LowerArm.'+g])
    # palms down in the T-pose
    hx=J['hand_'+s];ac=R@(J['index_01_'+s][0]-J['pinky_01_'+s][0]);ang=np.arctan2(ac[1],ac[2]);ar=(P['Fist.'+g]-P['LowerArm.'+g]);ar/=np.linalg.norm(ar)
    best=min(np.linspace(-np.pi,np.pi,721),key=lambda t:np.linalg.norm((axis_rot(ar,t)@ac)/np.linalg.norm(ac)-np.array([0,.25,.97])))
    Rt=axis_rot(ar,best*.95)@R;m[:3,:3]=Rt*S*1.03;m[:3,3]=P['Fist.'+g]-m[:3,:3]@hx[0];
    # the forearm takes half the turn
    half=axis_rot(ar,best*.5);lm=seg['lowerarm_'+s];q=half@lm[:3,:3];lm[:3,:3]=q;lm[:3,3]=P['LowerArm.'+g]-q@a0
    for b in bn:
      if b.endswith('_'+s) and b.split('_')[0] in('hand','index','middle','ring','pinky','thumb'): seg[b]=m
    f=np.eye(4);f[:3,:3]=np.eye(3)*S*1.0;f[:3,3]=P['Foot.'+g]-f[:3,:3]@J['foot_'+s][0]
    fy=(V[:13380,1].min()-J['foot_'+s][0][1])*S;f[1,1]*=ANKLE/(-fy);f[1,3]=P['Foot.'+g][1]-f[1,1]*J['foot_'+s][0][1]
    seg['foot_'+s]=seg['ball_'+s]=f
  # trunk: heights are mapped piecewise so the hips, shoulders and neck land on their joints
  src=[J['thigh_l'][0][1],J['upperarm_l'][0][1],J['neck_01'][0][1]];dst=[P['UpperLeg.L'][1],P['UpperArm.L'][1],P['Neck'][1]]
  order=np.argsort(src);src=np.array(src)[order];dst=np.array(dst)[order];zc=J['spine_02'][0][2]
  shx=(P['UpperArm.L'][0])/J['upperarm_l'][0][0];hpx=P['UpperLeg.L'][0]/J['thigh_l'][0][0]
  def trunk(X):
    y=X[:,1];ny=np.interp(y,src,dst);lo=y<src[0];ny[lo]=dst[0]+(y[lo]-src[0])*S;hi=y>src[-1];ny[hi]=dst[-1]+(y[hi]-src[-1])*S
    t=np.clip((y-src[0])/(src[1]-src[0]),0,1);sx=(hpx*.55+S*.45)*(1-t)+(shx*.75+S*.25)*t
    return np.c_[X[:,0]*sx*torso_w,ny,(X[:,2]-zc)*S*1.0+P['Torso'][2]*.6-.012]
  Vt=trunk(V);nk=trunk(J['neck_01'][0][None])[0];hd=trunk(J['head'][0][None])[0]
  Hm=np.eye(4);Hm[:3,:3]*=S*head_k;Hj=np.array([0,P['Head'][1]-.012,hd[2]]);Hm[:3,3]=Hj-Hm[:3,:3]@J['head'][0]
  out=np.zeros((n,3))
  Vh=np.c_[V,np.ones(n)]
  for k,b in enumerate(bn):
    w=W[:,k:k+1]
    if b in seg: out+=w*(Vh@seg[b].T)[:,:3]
    elif b=='head': out+=w*(Vh@Hm.T)[:,:3]
    else: out+=w*Vt
  # 3. weights on the game's bones
  names=sk['names'];MAP={'pelvis':'Hips','spine_01':'Abdomen','spine_02':'Torso','spine_03':'Torso','neck_01':'Neck','head':'Head','Root':'Hips'}
  for s,g in (('l','L'),('r','R')):
    MAP.update({'clavicle_'+s:'Shoulder.'+g,'upperarm_'+s:'UpperArm.'+g,'lowerarm_'+s:'LowerArm.'+g,'thigh_'+s:'UpperLeg.'+g,'calf_'+s:'LowerLeg.'+g,'foot_'+s:'Foot.'+g,'ball_'+s:'Foot.'+g})
    for b in bn:
      if b.endswith('_'+s) and b.split('_')[0] in('hand','index','middle','ring','pinky','thumb'): MAP[b]='Fist.'+g
  W2=np.zeros((n,len(names)))
  for k,b in enumerate(bn): W2[:,names.index(MAP[b])]+=W[:,k]
  return out,W2,dict(S=S,Hm=Hm,J=J,V=V)
ANKLE=.066
