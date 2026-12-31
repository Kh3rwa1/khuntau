# Cuts the clearest take of every line, evens out the loudness, and packs each person's lines into one small mp3 with a
# table of where each line starts (written into public/voices.js). python pack.py <work folder>
import json,os,sys,re,subprocess,numpy as np,soundfile as sf
work=sys.argv[1]; here=os.path.dirname(os.path.abspath(__file__)); root=os.path.join(here,'..','..')
D=json.load(open(here+'/lines.json',encoding='utf8')); H=json.load(open(work+'/takes-heard.json',encoding='utf8')); SR=24000
def clean(f):
  x,_=sf.read(f,dtype='float32'); e=np.convolve(np.abs(x),np.ones(240)/240,'same'); on=np.where(e>.012)[0]
  a=max(0,on[0]-int(.03*SR)); b=min(len(x),on[-1]+int(.09*SR)); x=x[a:b].copy(); n=int(.012*SR); x[:n]*=np.linspace(0,1,n); m=int(.05*SR); x[-m:]*=np.linspace(1,0,m)
  loud=x[np.abs(x)>.02]; x*=.11/np.sqrt((loud**2).mean()); p=np.abs(x).max(); return np.tanh(x/.6)*.6 if p>.55 else x     # same loudness for everyone, peaks rounded off
TEMPO=1.1                                                                      # Dulor, 31 Dec: 'all audio are good but speed them all by 1.1x'. Faster, not higher
def quick(x):
  y=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-af',f'atempo={TEMPO}','-f','f32le','-'],input=np.concatenate([x,np.zeros(int(.05*SR),'f')]).astype('<f4').tobytes(),stdout=subprocess.PIPE,check=True).stdout
  y=np.frombuffer(y,'<f4').copy(); n=round(len(x)/TEMPO); return y[:n] if len(y)>=n else np.pad(y,(0,n-len(y)))
lines={}; files={}; total=0
for w in D['cast']:
  out=[np.zeros(int(.1*SR),'f')]; t=len(out[0])
  for k,l in D['lines'].items():
    if w not in l['who']: continue
    take=next((r for r in H.get(f'{k}.{w}',[]) if r['ok'] and not r.get('no')),None)
    if not take: print('LEFT OUT',k,w,[ (r['err'],r['got']) for r in H.get(f'{k}.{w}',[])][:2]); continue
    x=quick(clean(f"{work}/takes/{take['file']}")); lines.setdefault(k,dict(sat=l['sat'],en=l['en'],at={}))['at'][w]=[round(t/SR,3),round(len(x)/SR,3)]
    gap=np.zeros(int(.16*SR),'f'); out+= [x,gap]; t+=len(x)+len(gap)
  y=np.concatenate(out); sf.write(f'{work}/v-{w}.wav',y,SR); files[w]=f'v-{w}.mp3'; total+=t/SR
  subprocess.run(['ffmpeg','-v','error','-y','-i',f'{work}/v-{w}.wav','-ac','1','-ar','24000','-b:a','32k',f'{root}/public/audio/v-{w}.mp3'],check=True)
lines={k:lines[k] for k in D['lines'] if k in lines}
p=root+'/public/voices.js'; s=open(p,encoding='utf8').read(); s=re.sub(r'(?m)^const PACK = .*$',lambda m:'const PACK = '+json.dumps(dict(files=files,lines=lines),ensure_ascii=False,separators=(',',':'))+';',s); open(p,'w',encoding='utf8').write(s)
print(len(lines),'lines',sum(len(l['at']) for l in lines.values()),'clips',round(total,1),'s',sum(os.path.getsize(f'{root}/public/audio/{f}') for f in files.values())//1024,'KB')
