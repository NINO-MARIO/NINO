import os,json,re,hashlib
ex=('.js','.css','.html','.json','.md')
hj=sorted(os.path.join(d,f).replace('./','') for d,ds,fs in os.walk('.') for f in fs if f.endswith(ex) and not re.match(r'^\./(skills|icons|ai|tools|android|\.github|games/168ro)',os.path.join(d,f)) and f not in('home.json','data-trash.json','make-manifests.py','offline-files.json'))
json.dump(hj,open('home.json','w',encoding='utf8'))
sk=sorted(os.path.join(d,f) for d,_,fs in os.walk('skills') for f in fs if f!='manifest.json')
# Explicit non-skill assets needed by the in-app skill runtime live in the archive registry.
archive=json.load(open('skills/_archive.json',encoding='utf8')) if os.path.isfile('skills/_archive.json') else {}
assets=archive.get('runtime_assets',[])
def safe_runtime_asset(p):
    return isinstance(p,str) and bool(p) and "\\" not in p and not p.startswith('/') and not p.startswith('skills/') and all(part not in ('','.','..') for part in p.split('/')) and os.path.isfile(p)
if not isinstance(assets,list) or any(not isinstance(p,str) for p in assets) or len(assets)!=len(set(assets)) or any(not safe_runtime_asset(p) for p in assets):
    raise ValueError('skills/_archive.json runtime_assets contains invalid, duplicate, or missing paths')
sk=sorted(set(sk+assets))
json.dump(sk,open('skills/manifest.json','w',encoding='utf8'),ensure_ascii=False)
ver=re.search(r"NINO_VERSION\s*=\s*'([^']+)'",open('version.js',encoding='utf8').read()).group(1)
fl=[{'path':p,'bytes':os.path.getsize(p),'sha':hashlib.sha256(open(p,'rb').read()).hexdigest()[:16]} for p in hj]
json.dump({'name':'NINO','version':ver,'readOnly':True,'note':'อ่านอย่างเดียว ไม่มีคีย์/โทเคนในไฟล์เหล่านี้ · sha = sha256 16 ตัวแรก · สร้างโดย tools-make-manifests.py','files':fl},open('ai/manifest.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
print(ver,len(hj),'files')
# every file of the outlaw game, so the service worker can precache the whole game for offline play (offline-files.json itself excluded)
gl=sorted(os.path.join(d,f).replace('./','') for d,ds,fs in os.walk('games/outlaw') for f in fs if f!='offline-files.json')
json.dump(gl,open('games/outlaw/offline-files.json','w',encoding='utf8'),ensure_ascii=False,indent=0)
print(len(gl),'game files')
# the mirrored site (games/168ro, made by tools/mirror-168ro.sh): same offline list as the outlaw game, kept out of home.json and the AI manifest
if os.path.isdir('games/168ro'):
    ml=sorted(os.path.join(d,f).replace('./','') for d,ds,fs in os.walk('games/168ro') for f in fs if f!='offline-files.json')
    json.dump(ml,open('games/168ro/offline-files.json','w',encoding='utf8'),ensure_ascii=False,indent=0)
    print(len(ml),'168ro files')

# the Zombie Warehouse copy (games/zombie-warehouse: the solo practice page and its assets): same offline list, kept out of home.json and the AI manifest
if os.path.isdir('games/zombie-warehouse'):
    zl=sorted(os.path.join(d,f).replace('./','') for d,ds,fs in os.walk('games/zombie-warehouse') for f in fs if f!='offline-files.json')
    json.dump(zl,open('games/zombie-warehouse/offline-files.json','w',encoding='utf8'),ensure_ascii=False,indent=0)
    print(len(zl),'zombie-warehouse files')
