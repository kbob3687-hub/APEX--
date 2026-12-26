"""Count measured animation callbacks in complete 1000 ms windows (before/after HUD)."""
from pathlib import Path
from decimal import Decimal
import csv,json
def bucket(file):
    t=0
    spans=[]
    with file.open(encoding='utf8') as stream:
        for row in csv.DictReader(stream):
            t+=int(Decimal(row['frame_ms'])*1000)
            idx=(t-1)//1_000_000
            while len(spans)<=idx:spans.append([0,None,None])
            entry=spans[idx]
            entry[0]+=1
            if entry[1] is None:entry[1]=float(row['s_m'])
            entry[2]=float(row['s_m'])
    spans=spans[:t//1_000_000]
    worst=min(range(len(spans)),key=lambda i:spans[i][0])
    return dict(windows=len(spans),at_least_30=sum(n>=30 for n,a,b in spans),
        lowest=spans[worst][0],start_second=worst,from_m=spans[worst][1],to_m=spans[worst][2],spans=spans)
def summary(root):
    return {k:bucket(root/k/'frames.csv') for k in ['lap','lapRelease','lapPatched','lapFlow','lapPrime','lapEconomy','lapQuiet']}
if __name__=='__main__':
    qa=Path(__file__).resolve().parents[1]/'验收'
    results=summary(qa)
    (qa/'regression/seconds.json').write_text(json.dumps(results,indent=1),encoding='utf8')
    for key,row in results.items():print(key,{k:v for k,v in row.items() if k!='spans'})
