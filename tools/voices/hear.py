# The machine's ear: writes down what each take says with an open Santali recogniser (IndicConformer, MIT) and compares it
# with the text; also measures length and pitch. python hear.py <work folder> <recogniser folder> refs|takes [--pick]
import json,os,sys,glob,re,numpy as np,soundfile as sf,onnx_asr,torch,torchaudio
work,asr,what=sys.argv[1:4]
D=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'lines.json'),encoding='utf8'))
m=onnx_asr.load_model('nemo-conformer-ctc',asr)
norm=lambda s:re.sub('[^\u1c5a-\u1c78]','',s).replace('\u1c73','\u1c5a')          # Ol Chiki letters only: no spaces, marks or full stops
SAME=[('\u1c66\u1c5f\u1c61\u1c69\u1c5c','\u1c66\u1c64\u1c61\u1c69\u1c5c'),('[\u1c67\u1c71](?=[\u1c61\u1c6a\u1c6b\u1c5b\u1c70\u1c74])','\u1c78'),('\u1c76','\u1c63'),('\u1c6c','\u1c72')]  # one sound, two spellings people use: anjom with \u1c67 or \u1c78, nowa with \u1c76 or \u1c63, haru with \u1c6c or \u1c72, and 'come', hajuk or hijuk
plain=norm
def norm(s):
  s=plain(s)
  for a,b in SAME: s=re.sub(a,b,s)
  return re.sub('\u1c78(?![\u1c61\u1c6a\u1c6b\u1c5b\u1c70\u1c74])','',s)                    # a nasal mark anywhere else was never counted
def dist(a,b,loose=False):                                                      # loose: a laugh or a sigh before or after the words costs nothing
  p=list(range(len(b)+1)); best=p[-1]
  for i,x in enumerate(a,1):
    q=[0 if loose else i]
    for j,y in enumerate(b,1): q.append(min(p[j]+1,q[-1]+1,p[j-1]+(x!=y)))
    p=q; best=min(best,p[-1])
  return best if loose else p[-1]
def pitch(x,sr):
  w=int(.05*sr);o=[]
  for i in range(0,len(x)-w,w//3):
    s=x[i:i+w]
    if s.std()<.02: continue
    s=s-s.mean();ac=np.correlate(s,s,'full')[len(s)-1:];lo,hi=int(sr/420),int(sr/70);k=lo+ac[lo:hi].argmax()
    if ac[k]/ac[0]>.5:o.append(sr/k)
  return np.percentile(o,[10,50,90]).round().astype(int).tolist() if len(o)>3 else [0,0,0]
R={}; OUT=f'{work}/{what}-heard.json'; old={r['file']:r for v in (json.load(open(OUT,encoding='utf8')) if os.path.exists(OUT) else {}).values() for r in v}   # heard before: not listened to again
for f in sorted(glob.glob(f'{work}/{what}/*.wav')):
  n=os.path.basename(f)[:-4]; k,seed=n.rsplit('-',1); line={} if what=='refs' else D['lines'].get(k.split('.')[0]); want=D['ref'] if what=='refs' else line and line['sat']
  if not want: continue
  o=old.get(n+'.wav')
  if o and o.get('want')==want and os.path.getmtime(f)<os.path.getmtime(OUT): o['err']=round(dist(norm(o['got']),norm(want),'[' in line.get('say',''))/len(norm(want)),2); R.setdefault(k,[]).append(o); continue
  x,sr=sf.read(f,dtype='float32'); y=torchaudio.functional.resample(torch.tensor(x),sr,16000).numpy()
  y=np.concatenate([np.zeros(4800,'f'),y,np.zeros(4800,'f')])                   # a little silence round it: very short clips confuse the recogniser
  got=m.recognize(y,sample_rate=16000); e=dist(norm(got),norm(want),'[' in line.get('say',''))/len(norm(want)); s=np.abs(x)>.02; a=np.argmax(s); b=len(s)-np.argmax(s[::-1])
  r=dict(file=n+'.wav',want=want,err=round(e,2),got=got,sec=round((b-a)/sr,2),pitch=pitch(x,sr),peak=round(float(np.abs(x).max()),2)); R.setdefault(k,[]).append(r)
for v in R.values():                                                             # clear enough: at most one letter in eight heard differently, or a single letter in a short word
  for r in v: n=len(norm(r.get('want',D['ref']))); r['ok']=r['err']<=.12 or (n>3 and round(r['err']*n)<=1)
for k,v in R.items():
  v.sort(key=lambda r:r['err'])
  for r in v if what=='refs' else v[:1]: print(k,r['err'],r['sec'],'s',r['pitch'],r['peak'],r['file'],r['got'] if r['err']>0 else '')
json.dump(R,open(f'{work}/{what}-heard.json','w'),ensure_ascii=False,indent=1)
