# The stock skeleton with longer legs, and every clip solved again for it.
import numpy as np, json, base64
from dump import G,R
from mhlib import rot_between
HIP=.80; ANK=.066; LEGX=.112; FOOTX=.118   # heights above the ground, half widths
def q2m(q): x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def m2q(m):
  from scipy.spatial.transform import Rotation as Ro; return Ro.from_matrix(m).as_quat()
def slerp(a,b,t):
  d=a@b
  if d<0:b=-b;d=-d
  if d>.9995: r=a+(b-a)*t;return r/np.linalg.norm(r)
  th=np.arccos(d);return (np.sin((1-t)*th)*a+np.sin(t*th)*b)/np.sin(th)
def load(name):
  g=G(R+name+'.json');j=g.j;sk=j['skins'][0];nd=j['nodes'];names=[nd[i]['name'] for i in sk['joints']]
  ib=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1);B={n:np.linalg.inv(ib[k]) for k,n in enumerate(names)}
  par={}
  for i,x in enumerate(nd):
    for c in x.get('children',[]): par[nd[c].get('name')]=x.get('name')
  return g,names,B,par
def orth(m): u,s,v=np.linalg.svd(m[:3,:3]);return u@v
def build(name):
  g,names,B,par=load(name);nd={x.get('name'):x for x in g.j['nodes']}
  Rb={n:orth(B[n]) for n in names};Pb={n:B[n][:3,3].copy() for n in names}
  D=HIP-(Pb['UpperLeg.L'][1]+1);k=HIP/(Pb['UpperLeg.L'][1]+1)
  P={n:p.copy() for n,p in Pb.items()}
  for n in names:
    if not n.startswith(('Bone','Foot','Pole','LowerLeg','UpperLeg')): P[n][1]+=D
  for s,sg in (('L',1),('R',-1)):
    P['UpperLeg.'+s]=np.array([sg*LEGX,-1+HIP,-.05]);P['LowerLeg.'+s]=np.array([sg*(LEGX+.003),-1+ANK+(HIP-ANK)*.505,-.03]);P['Foot.'+s]=np.array([sg*FOOTX,-1+ANK,-.066])
  newpar=dict(par);newpar['Foot.L']='LowerLeg.L';newpar['Foot.R']='LowerLeg.R'
  root=par[names[0]];rn=nd[root]
  # rest of the leg bones: aim along the new segments
  for s in 'LR':
    for a,b in (('UpperLeg.','LowerLeg.'),('LowerLeg.','Foot.')):
      Rb2=rot_between(Rb[a+s][:,1],P[b+s]-P[a+s])@Rb[a+s];Rb['n'+a+s]=Rb2
  Rn={n:Rb.get('n'+n,Rb[n]) for n in names}
  A={}  # armature node transform (static)
  rootM=np.eye(4)
  if 'matrix' in rn: rootM=np.array(rn['matrix']).reshape(4,4).T
  else:
    rootM[:3,:3]=q2m(rn.get('rotation',[0,0,0,1]))*np.array(rn.get('scale',[1,1,1]));rootM[:3,3]=rn.get('translation',[0,0,0])
  order=[];seen={root}
  while len(order)<len(names):
    for n in names:
      if n not in seen and newpar[n] in seen: order.append(n);seen.add(n)
  oorder=[];seen={root}
  while len(oorder)<len(names):
    for n in names:
      if n not in seen and par[n] in seen: oorder.append(n);seen.add(n)
  # old rest scale: bones carry a 0.6 scale in the bind; everything below works in the space of the mesh (skin space),
  # reached from node space by M = inv(rootWorldRest)... measured from the rest pose itself
  rest={n:nd[n] for n in names}
  def loc(t,q,s): m=np.eye(4);m[:3,:3]=q2m(q)*np.array(s);m[:3,3]=t;return m
  def oldworld(get):
    W={root:rootM}
    for n in oorder: W[n]=W[par[n]]@loc(*get(n))
    return W
  Wr=oldworld(lambda n:(rest[n].get('translation',[0,0,0]),rest[n].get('rotation',[0,0,0,1]),rest[n].get('scale',[1,1,1])))
  C=B['Bone']@np.linalg.inv(Wr['Bone'])  # node space -> skin space (Bone does not move in the clips)
  err=max(np.abs((C@Wr[n])[:3,3]-B[n][:3,3]).max() for n in names)
  clips=[]
  for an in g.j['animations']:
    ch={}
    for c in an['channels']:
      s=an['samplers'][c['sampler']];ch[(g.j['nodes'][c['target']['node']]['name'],c['target']['path'])]=(g.acc(s['input']).ravel(),g.acc(s['output']).astype(float),s.get('interpolation','LINEAR'))
    T1=max(v[0][-1] for v in ch.values());N=max(2,int(round(T1*24))+1);ts=np.linspace(0,T1,N)
    def val(n,p,t,d):
      if (n,p) not in ch: return np.array(d,float)
      a,o,ip=ch[(n,p)];i=int(np.clip(np.searchsorted(a,t,'right')-1,0,len(a)-1))
      if i>=len(a)-1 or ip=='STEP': return o[i]
      u=(t-a[i])/(a[i+1]-a[i]);return slerp(o[i],o[i+1],u) if p=='rotation' else o[i]*(1-u)+o[i+1]*u
    keys={n:([],[]) for n in names}
    for t in ts:
      W=oldworld(lambda n:(val(n,'translation',t,rest[n].get('translation',[0,0,0])),val(n,'rotation',t,rest[n].get('rotation',[0,0,0,1])),val(n,'scale',t,rest[n].get('scale',[1,1,1]))))
      S={n:C@W[n] for n in names};Ro={n:orth(S[n]) for n in names};Po={n:S[n][:3,3] for n in names}
      Q={};X={}
      Q['Bone'],X['Bone']=Ro['Bone'],Po['Bone']
      for n in order:
        if n=='Bone' or n.startswith(('UpperLeg','LowerLeg','Foot')): continue
        p=newpar[n];Q[n]=Ro[n]
        if n=='Body': X[n]=Po[n].copy();X[n][1]=-1+(Po[n][1]+1)*k*( (P['Body'][1]+1)/((Pb['Body'][1]+1)*k) )
        else:
          # its own offset under the parent in the rest pose, plus whatever the clip slides it by
          slide=(Rb[p].T@(Pb[n]-Pb[p]));cur=Ro[p].T@(Po[n]-Po[p]);X[n]=X[p]+Q[p]@(Rn[p].T@(P[n]-P[p])+(cur-slide)*(0 if n.startswith('Pole') else 1))
      up=np.clip((Ro['Body']@Rb['Body'].T)[1,1],0,1);up=up*up*(3-2*up)
      for s in 'LR':
        sg=1 if s=='L' else -1
        bodyD=Q['Body']@Rb['Body'].T
        # follow the thigh's own slide in the clip (hip sway), then solve
        hip=X['Body']+bodyD@(P['UpperLeg.'+s]-P['Body'])
        ho=Po['UpperLeg.'+s];kn=Po['LowerLeg.'+s];fo=Po['Foot.'+s];Rf=Ro['Foot.'+s];Df=Rf@Rb['Foot.'+s].T
        rel=fo-ho;mirror=np.array([sg*(FOOTX-Pb['Foot.L'][0]),0,0])
        stand=np.array([X['Body'][0]+(fo[0]-Po['Body'][0])*FOOTX/Pb['Foot.L'][0],fo[1],X['Body'][2]+(fo[2]-Po['Body'][2])*1.12])
        lie=hip+rel*k; base=stand*up+lie*(1-up); base[1]=max(base[1],-.99)
        ank=base+Df@np.array([0,ANK-(Pb['Foot.L'][1]+1),0])
        L1=np.linalg.norm(P['LowerLeg.'+s]-P['UpperLeg.'+s]);L2=np.linalg.norm(P['Foot.'+s]-P['LowerLeg.'+s])
        d=ank-hip;l=np.linalg.norm(d);l2=np.clip(l,abs(L1-L2)+1e-3,(L1+L2)*.9985);ax=d/l;ank=hip+ax*l2
        # the knee bends the way it did (or forward, when the old leg was straight)
        a0=(fo-ho)/np.linalg.norm(fo-ho);pole=(kn-ho)-((kn-ho)@a0)*a0;fw=Ro['UpperLeg.'+s]@Rb['UpperLeg.'+s].T@np.array([0,0,1.]);pole=pole+fw*.05
        pole=pole-(pole@ax)*ax;pole/=np.linalg.norm(pole);al=(L1*L1-L2*L2+l2*l2)/(2*l2);knee=hip+ax*al+pole*np.sqrt(max(0,L1*L1-al*al))
        for a,p0,p1 in (('UpperLeg.'+s,hip,knee),('LowerLeg.'+s,knee,ank)):
          M=Ro[a]@Rb[a].T@Rn[a];Q[a]=rot_between(M[:,1],p1-p0)@M;X[a]=p0
        Q['Foot.'+s]=Rf;X['Foot.'+s]=ank
      for n in names:
        p=newpar[n]
        if p==root: Rp=np.eye(3);Xp=np.zeros(3)
        else: Rp=Q[p];Xp=X[p]
        keys[n][0].append(Rp.T@(X[n]-Xp));q=m2q(Rp.T@Q[n]);kq=keys[n][1]
        if kq and kq[-1]@q<0:q=-q
        kq.append(q)
    clips.append((an['name'],ts,{n:(np.array(a),np.array(b)) for n,(a,b) in keys.items()}))
  restl={n:((P[n] if newpar[n]==root else Rn[newpar[n]].T@(P[n]-P[newpar[n]])),m2q(Rn[n] if newpar[n]==root else Rn[newpar[n]].T@Rn[n])) for n in names}
  return dict(names=names,par=newpar,root=root,P=P,R=Rn,rest=restl,clips=clips,Pold=Pb,err=err)
if __name__=='__main__':
  for n in ('casual_male','casual_female','worker_female'):
    d=build(n);print(n,'rest err',d['err'],[(c[0],len(c[1])) for c in d['clips']][:4]);
