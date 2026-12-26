from pathlib import Path
import json,hashlib,requests,time
root=Path(__file__).resolve().parent
session=requests.Session()
session.headers.update({'User-Agent':'APEX offline game development / asset acquisition 1.0'})
def grab(url,sha=None):
 assert url.startswith(('https://api.polyhaven.com/','https://dl.polyhaven.org/'))
 for i in range(3):
  try:
   r=session.get(url,timeout=65)
   r.raise_for_status()
   if sha:assert hashlib.md5(r.content).hexdigest()==sha
   return r.content
  except Exception:
   if i==2:raise
   time.sleep(2)
for key in ['coast_land_rocks_03','rock_09','coastal_cliff_02']:
 try:
  folder=root/key
  folder.mkdir(exist_ok=True)
  data=json.loads(grab('https://api.polyhaven.com/files/'+key))['gltf']
  tier='2k' if '2k' in data else '1k'
  source=data[tier]['gltf']
  files={key+'_'+tier+'.gltf':source,**source['include']}
  total=sum(f['size'] for f in files.values())
  print(key,total,flush=True)
  if total>85000000:continue
  log=[]
  for name,f in files.items():
   dest=folder/name
   assert folder in dest.resolve().parents
   dest.parent.mkdir(exist_ok=True,parents=True)
   if not dest.exists() or hashlib.md5(dest.read_bytes()).hexdigest()!=f['md5']:
    dest.write_bytes(grab(f['url'],f['md5']))
   log.append(dict(file=name,url=f['url'],sha256=hashlib.sha256(dest.read_bytes()).hexdigest()))
   print(name,flush=True)
  (folder/'source.json').write_text(json.dumps(dict(page='https://polyhaven.com/a/'+key,license='https://polyhaven.com/license',files=log),indent=2))
 except Exception as e:print(key,str(e),flush=True)
