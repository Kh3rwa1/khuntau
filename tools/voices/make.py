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
  go([(f'{work}/takes/{k}.{w}-{s}.wav',dict(text=l.get('say',l['sat']),ref_audio=f'{work}/refs/{pick[w]}',ref_text=D['ref'],num_step=steps),s*11+3) for s in range(int(os.environ.get('N','2'))) for k,l in D['lines'].items() for w in l['who'] if not good(k,w)])
