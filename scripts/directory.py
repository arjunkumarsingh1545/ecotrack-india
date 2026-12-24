"""Build EcoTrack directory from verified LGD parquet snapshots, 8 December 2026."""
import pyarrow.parquet as pq, json, sys, gzip, base64, hashlib
from collections import defaultdict,Counter
from pathlib import Path
root=Path(sys.argv[1])
meta=json.load(open(root/'meta'))['datasets']
sources={}
def rows(k,fields):
 f=root/(k+'.parquet')
 src=sources[k]=meta[k]['daily']
 assert hashlib.sha256(f.read_bytes()).hexdigest()==src['file']['sha256']
 for t in pq.ParquetFile(f).iter_batches(columns=fields.split(),batch_size=20000):
  yield from zip(*[v.to_pylist() for v in t.columns])
states=dict(rows('states','state_code state_name'))
districts={d:[states[s],name] for d,name,s in rows('districts','district_code district_name state_code')}
pri=dict(rows('pri_local_bodies','local_body_code local_body_type_name'))
trad=set(dict(rows('traditional_local_bodies','local_body_code local_body_name')))
urban=dict(rows('pincode_urban','local_body_code local_body_type_name'))
ut=dict(rows('urban_local_bodies','local_body_code local_body_type_code'))
bodies=defaultdict(dict)
for k in ['gp_mapping','tlb_villages','statewise_ulbs_coverage']:
 for code,name,d,sub,v in rows(k,'local_body_code local_body_name district_code subdistrict_name village_name'):
  if code=='0' or not name or d not in districts:continue
  if k=='statewise_ulbs_coverage':
   kind='U'
   label=urban.get(code) or {'4':'Municipal Corporation','5':'Municipality','6':'Municipal Council','7':'Town Panchayat'}.get(ut.get(code),'Urban local body')
  elif code in trad:kind,label='T','Traditional local body'
  elif code in pri:kind,label='P',pri[code] or 'Gram Panchayat'
  else:continue
  rec=bodies[d].setdefault(code,[name,kind,label,set()])
  if v and v.strip() and v!='0':rec[3].add(v.strip()+(' · '+sub.strip() if sub and sub!='0' else ''))
def dump(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':'))
chunks={}
for d in districts:
 data=[[c,n,k,l,sorted(a)] for c,(n,k,l,a) in bodies[d].items()]
 data.sort(key=lambda a:a[1])
 chunks[d]=base64.b64encode(gzip.compress(dump(data).encode(),compresslevel=9,mtime=0)).decode()
 districts[d].append(len(data))
print('Empty',[(d,v) for d,v in districts.items() if not v[2]])
print(len(states),len(districts),Counter(x[1] for x in {c:v for a in bodies.values() for c,v in a.items()}.values()))
Path('data/places.json').write_text(dump(chunks))
Path('data/index.json').write_text(dump(districts))
Path('data/sources.json').write_text(json.dumps(sources,indent=2))
