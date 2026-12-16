import base64,json,os,subprocess,sys
TOK=open('/tmp/tok').read().strip()
OWNER,REPO='mahmoudsherif96','inshield-catalogue'
API='https://api.github.com/repos/%s/%s'%(OWNER,REPO)
def call(method,url,data=None):
    cmd=['curl','-sS','-X',method,url,'-H','Authorization: Bearer '+TOK,
         '-H','Accept: application/vnd.github+json','-H','X-GitHub-Api-Version: 2022-11-28']
    if data is not None:
        cmd+=['-H','Content-Type: application/json','--data-binary','@-']
        p=subprocess.run(cmd,input=json.dumps(data),capture_output=True,text=True)
    else:
        p=subprocess.run(cmd,capture_output=True,text=True)
    try: return json.loads(p.stdout)
    except Exception: return {'raw':p.stdout[:300],'err':p.stderr[:200]}
init=call('PUT',API+'/contents/.nojekyll',{'message':'init','content':base64.b64encode(b'').decode()})
print('init',init.get('commit',{}).get('sha','')[:8] or init)
root='/tmp/payload'
blobs=[]
files=[]
for d,_,fs in os.walk(root):
    for f in fs:
        full=os.path.join(d,f); rel=os.path.relpath(full,root)
        files.append((rel,full))
print('files',len(files))
for rel,full in files:
    data=base64.b64encode(open(full,'rb').read()).decode()
    r=call('POST',API+'/git/blobs',{'content':data,'encoding':'base64'})
    if 'sha' not in r: print('blob fail',rel,r); sys.exit(1)
    blobs.append({'path':rel.replace(os.sep,'/'),'mode':'100644','type':'blob','sha':r['sha']})
print('blobs ok')
tree=call('POST',API+'/git/trees',{'tree':blobs})
if 'sha' not in tree: print('tree fail',tree); sys.exit(1)
head=call('GET',API+'/git/ref/heads/main')
parent=head.get('object',{}).get('sha')
commit=call('POST',API+'/git/commits',{'message':'InShield catalogue: full site','tree':tree['sha'],'parents':[parent] if parent else []})
if 'sha' not in commit: print('commit fail',commit); sys.exit(1)
ref=call('PATCH',API+'/git/refs/heads/main',{'sha':commit['sha'],'force':True})
print('ref',ref.get('ref') or ref)
