"""Pick the RTL copy of every handle that has more than one deposited file, stage
each chosen file into pinned/<handle>.png, and write /tmp/resolved.json.
Rules (main's, 2026-12-16): one copy RTL -> take it; more than one RTL -> newest
wins and it is reported; none RTL -> the pin stays and it is reported."""
import sys,json,os,re,shutil,collections,datetime as dt
sys.path.insert(0,'/downloads/rtl')
from concurrent.futures import ThreadPoolExecutor
from classify2 import verdict
SITE='/downloads/inshield-site/assets/data'
man={e['handle']:e for e in json.load(open(os.path.join(SITE,'pages-manifest.json')))['pages']}
files={}
for fn in ['/tmp/allfiles.json','/tmp/allfiles2.json','/tmp/needfiles.json','/tmp/needfiles2.json','/tmp/needfiles3.json','/tmp/ingest-fetched.json']:
    if os.path.exists(fn):
        for f in json.load(open(fn)):
            p=f.get('path') or f.get('file_path')
            if p and os.path.exists(p): files[f['id']]={'id':f['id'],'name':f['name'],'path':p,'modified':f.get('modified') or f.get('modified_time')}
def parse(s):
    try: return dt.datetime.strptime(s,'%A, %B %d, %Y, %I:%M:%S %p EET')
    except Exception: return dt.datetime(2020,1,1)
def h_of(n): return re.sub(r'\s*\(\d+\)\.png$','',re.sub(r'\.png$','',n))
byh=collections.defaultdict(list)
for f in files.values(): byh[h_of(f['name'])].append(f)
multi={h:fs for h,fs in byh.items() if len(fs)>1}
def run(f):
    try: return (f['id'],verdict(f['path'])['v'])
    except Exception: return (f['id'],'error')
with ThreadPoolExecutor(max_workers=6) as ex: verd=dict(ex.map(run,[f for fs in multi.values() for f in fs]))
prev=json.load(open('/tmp/resolved.json')) if os.path.exists('/tmp/resolved.json') else {'resolved':{},'swaps':[],'multi_rtl':[]}
resolved=dict(prev['resolved']); multi_rtl=[]; none_rtl=[]
os.makedirs('/downloads/pinned',exist_ok=True)
for h,fs in sorted(multi.items()):
    for f in fs: f['v']=verd.get(f['id'],'?')
    fs.sort(key=lambda f:parse(f['modified']))
    rtl=[f for f in fs if f['v']=='RTL']
    if len(rtl)==1: chosen=rtl[0]
    elif len(rtl)>1:
        chosen=rtl[-1]; multi_rtl.append({'handle':h,'ids':[f['id'] for f in rtl],'chose':chosen['id']})
    else:
        none_rtl.append(h); continue
    resolved[h]=chosen['id']
    shutil.copyfile(chosen['path'],'/downloads/pinned/%s.png'%h)
json.dump({'resolved':resolved,'multi_rtl':multi_rtl,'none_rtl':none_rtl},open('/tmp/resolved.json','w'))
print('handles with >1 copy: %d | resolved: %d | more than one RTL: %d | none RTL: %d %s'
      %(len(multi),len(resolved),len(multi_rtl),len(none_rtl),none_rtl[:4]))
