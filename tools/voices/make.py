# Santali voices for the villagers, with OmniVoice (open TTS, model licence CC BY-NC: free, no-ads use only).
#   pip install omnivoice onnx-asr onnxruntime soundfile   then   python make.py <work folder> [refs|takes] [part/parts]
# refs : invents one voice for each person in lines.json's cast (no real person's voice is copied) and keeps it
# takes: says every line in the voices named for it, several takes each; hear.py then picks the clearest one
import json,os,sys,time,torch,soundfile as sf
work,what=sys.argv[1],sys.argv[2]; part,parts=map(int,(sys.argv[3] if len(sys.argv)>3 else '0/1').split('/'))
D=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'lines.json'),encoding='utf8'))
torch.set_num_threads(int(os.environ.get('THREADS','4')))
from omnivoice import OmniVoice
m=OmniVoice.from_pretrained('k2-fsa/OmniVoice',device_map='cpu',dtype=getattr(torch,os.environ.get('DT','float32')))
os.makedirs(work+'/refs',exist_ok=True); os.makedirs(work+'/takes',exist_ok=True)
def go(jobs):
  for i,(name,kw,seed) in enumerate(jobs):
    if i%parts!=part or os.path.exists(name): continue
    t=time.time(); torch.manual_seed(seed); a=m.generate(language='sat',**kw)[0]; sf.write(name,a,24000); print(os.path.basename(name),round(len(a)/24000,2),'s in',round(time.time()-t,1),flush=True)
steps=int(os.environ.get('STEPS','16'))
if what=='refs': go([(f'{work}/refs/{w}-{s}.wav',dict(text=D['ref'],instruct=ins,num_step=steps),s*7+1) for s in range(int(os.environ.get('N','3'))) for w,ins in D['cast'].items()])
else:
  pick=json.load(open(work+'/refs.json'))
  heard=json.load(open(work+'/takes-heard.json')) if os.path.exists(work+'/takes-heard.json') else {}
  good=lambda k,w:any((r['ok'] if os.environ.get('ROUGH') else r['err']<=.05) and not r.get('no') for r in heard.get(f'{k}.{w}',[]))   # already clear: only the others get more takes (ROUGH=1: only the ones pack.py leaves out)
  # several lines of one person at once, about the same length: 5 to 10 times faster on a plain processor than one by one
  jobs=[(w,k,s) for s in range(int(os.environ.get('N','2'))) for w in D['cast'] for k,l in D['lines'].items() if w in l['who'] and not good(k,w) and not os.path.exists(f'{work}/takes/{k}.{w}-{s}.wav')]
  if os.environ.get('ONLY'): jobs=[j for j in jobs if f'{j[1]}.{j[0]}' in os.environ['ONLY'].split(',')]   # ONLY=keep.elder,wow.m2
  size=int(os.environ.get('BATCH','6')); say=lambda k:D['lines'][k].get('say',D['lines'][k]['sat']); jobs.sort(key=lambda j:(j[2] if not os.environ.get('ROUGH') else 0,list(D['cast']).index(j[0]),len(say(j[1])))); lots=[]
  for j in jobs:
    if lots and len(lots[-1])<size and lots[-1][0][0]==j[0]: lots[-1].append(j)
    else: lots.append([j])
  prompts={}
  for i,lot in enumerate(lots):
    if i%parts!=part: continue
    w,_,s=lot[0]; t=time.time()
    if w not in prompts: prompts[w]=m.create_voice_clone_prompt(ref_audio=f'{work}/refs/{pick[w]}',ref_text=D['ref'])
    torch.manual_seed(s*11+3+i); out=m.generate(text=[say(k) for _,k,_ in lot],language=['sat']*len(lot),voice_clone_prompt=[prompts[w]]*len(lot),num_step=steps)
    for (w,k,s),a in zip(lot,out): sf.write(f'{work}/takes/{k}.{w}-{s}.wav',a,24000)
    print(f'{i+1}/{len(lots)}',w,' '.join(k for _,k,_ in lot),'in',round(time.time()-t,1),'s',flush=True)
