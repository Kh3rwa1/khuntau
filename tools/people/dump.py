import json,base64,numpy as np,sys
import os; ROOT=os.path.dirname(os.path.abspath(__file__))+'/../../'; R=ROOT+'design/people/'
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};N={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class G:
  def __init__(s,f):
    s.j=json.load(open(f)); s.b=[base64.b64decode(b['uri'].split(',')[1]) for b in s.j['buffers']]
  def acc(s,i):
    a=s.j['accessors'][i];v=s.j['bufferViews'][a['bufferView']];t=CT[a['componentType']];n=N[a['type']];sz=np.dtype(t).itemsize*n;st=v.get('byteStride',sz)
    o=v.get('byteOffset',0)+a.get('byteOffset',0);raw=np.frombuffer(s.b[v['buffer']],np.uint8)
    d=np.lib.stride_tricks.as_strided(raw[o:],(a['count'],sz),(st,1)).copy().view(t).reshape(a['count'],n)
    if a.get('normalized'): d=np.maximum(d.astype(np.float64)/np.iinfo(t).max,-1)
    return d.astype(np.float64) if a.get('normalized') or t==np.float32 else d
if __name__=='__main__':
 for n in ['casual_male','casual_female','worker_female']:
  g=G(R+n+'.json');sk=g.j['skins'][0];ib=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
  print(n,'exts',g.j.get('extensionsUsed'));
  nd=g.j['nodes'];par={c:i for i,x in enumerate(nd) for c in x.get('children',[])}
  for k,j in enumerate(sk['joints']):
    p=np.linalg.inv(ib[k]); print('%-12s par=%-10s'%(nd[j]['name'],nd[par[j]].get('name') if j in par else None),p[:3,3].round(3), 'y-axis',p[:3,1].round(2))
  P=np.concatenate([g.acc(p['attributes']['POSITION']) for m in g.j['meshes'] for p in m['primitives']]);print('box',P.min(0).round(3),P.max(0).round(3))
  for m in nd: 
    if 'mesh' in m or m.get('name') in('CharacterArmature','HumanArmature','RootNode'): print(m)
  for a in g.j['animations'][:3]: print(a['name'],[(nd[c['target']['node']]['name'],c['target']['path'],g.j['accessors'][a['samplers'][c['sampler']]['input']]['count']) for c in a['channels']][:60])
  if n!='casual_male':continue
