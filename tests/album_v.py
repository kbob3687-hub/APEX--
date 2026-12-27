"""Assemble the offline phone and desktop comparison from original PNGs.

Use --collect with a local directory of earlier development builds/captures and
--review with fresh verify_v.py outputs, plus --day and --wet travel runs and the generations.py outputs --iv / --current.
Without --collect, rebuild just the viewer from its existing JSON manifest.
"""
from pathlib import Path
import argparse,hashlib,shutil,json,bisect
from itertools import accumulate

root=Path(__file__).resolve().parents[1]
def load(p):return json.loads(p.read_bytes())
def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def put(p,data):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_bytes((json.dumps(data,ensure_ascii=False,indent=1)+'\n').encode('utf8'))
def keep(src,dst):
    dst.parent.mkdir(parents=True,exist_ok=True)
    if dst.is_file() and digest(dst)==digest(src):return
    shutil.copyfile(src,dst)

def html(data):
    template=Path(__file__).with_name('album_v.html.in').read_text(encoding='utf8')
    code=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
    return template.replace('/*RECORDS*/null',code)

# Test run, current script, exact pose name, Chinese caption and point of interest.
pairs=[
 [
  "enamel0",
  "enamel",
  "bay",
  "落日岬",
  "车漆随海天明暗变化，观察车窗与翼子板的交界。"
 ],
 [
  "strait0",
  "strait",
  "sun",
  "白帆大桥",
  "拉索、锚具和远处山脊为海面提供尺度。"
 ],
 [
  "trees0",
  "trees",
  "pines",
  "松涛林道",
  "林下有高低不同的草本与灌木，留意阳光穿过树冠的位置。"
 ],
 [
  "enamel0",
  "enamel",
  "canopy",
  "林间车漆",
  "车身反射取自当前机位附近，车漆与树冠叠合。"
 ],
 [
  "pilot0",
  "pilot",
  "shade",
  "林荫下的驾驶位",
  "观察手套接触、仪表台暗部与挡风玻璃内反光。"
 ],
 [
  "lenses0",
  "lamps",
  "incoming",
  "星湾雨夜",
  "对向车的白光和前车的红光落在不连续的水膜上。"
 ],
 [
  "lenses0",
  "lamps",
  "brake",
  "夜间跟车",
  "观察两侧尾灯和中央刹车灯下方的红色反光。"
 ],
 [
  "shop0",
  "workshop",
  "front",
  "私人车库",
  "工作灯的固定间接光、地面反射和工具柜。"
 ],
 [
  "helm0",
  "helm",
  "day1",
  "Kite R",
  "轻量三辐方向盘、握把与独立仪表。"
 ],
 [
  "helm0",
  "helm",
  "night3",
  "Terra X",
  "夜间检查仪表对比与四驱车型的驾驶位。"
 ],
 [
  "palms0",
  "palms",
  "quay",
  "滨海棕榈",
  "逐片建模的棕榈叶簇，观察轮廓、枝柄和透光。"
 ],
 [
  "walls0",
  "facades",
  "signal",
  "路口午后",
  "比较临街玻璃、建筑檐口、路面与斑马线的亮度。"
 ],
 [
  "walls0",
  "facades",
  "bookshop",
  "临街书店",
  "橱窗和对街立面的反射层次。"
 ],
 [
  "fuel1",
  "forecourt",
  "night",
  "海风加油站",
  "顶棚与灯箱的固定灯光，车下仍保留动态湿路高光。"
 ],
 [
  "chev0",
  "guideposts",
  "on",
  "林道反光标",
  "夜间近光照到急弯轮廓标，远近提示区分明暗。"
 ],
 [
  "clouds0",
  "clouds",
  "cumulus",
  "海上积云",
  "观察日间云层与地平线的色温差。"
 ],
 [
  "strait0",
  "strait",
  "gulf",
  "蓝屿高速",
  "跨海桥、近岛与远山之间的层次。"
 ],
 [
  "crest0",
  "ridgeline",
  "gorge",
  "山谷走势",
  "岩壁、山脊及林地沿公路延伸。"
 ],
 [
  "destination0",
  "landmark",
  "timber",
  "天际观景台",
  "木梁、平台和停车位与山坡的连接。"
 ],
 [
  "destination0",
  "landmark",
  "fresnel",
  "北岸灯塔",
  "夜间灯室与岬角地形的轮廓。"
 ]
]
captions=['私人车库','冷车点火','横向车流','白桅商业街','驶入主路','滨海金融街','星湾港','云背山道',
          '山海弯道','蓝屿高速','群岛','岬角隧道口','隧道中段','出洞前','落日岬','白帆大桥','北湾',
          '松涛林道','杉岭天路','山顶弯道','驶离车道','天际观景台','停车远眺']
fields=['s','x','road','dir','view','kmh','hour','wet','model','paint','station']

def seconds(frames):
    times=list(accumulate(row[0] for row in frames))
    bins=[bisect.bisect_right(times,1000*i) for i in range(1+int(times[-1]//1000))]
    return times,[b-a for a,b in zip(bins,bins[1:])]

def at_frame(frames,state,start):
    def error(i):
        _,road,s,x,kph,*_=frames[i]
        if road!=state['road']:return 1e8
        return abs(s-state['s'])+abs(x-state['x'])+.34*abs(kph-state['kmh'])
    return min(range(start,len(frames)),key=error)

# Traverse both released games using the same Vela S, default orange paint
# and no traffic. Only like-for-like photographs can enter this section.
original='22e7148561ede2e13f1acea4cd90b648f54211fc1d355c5fa9f46329b6fc64db'
version_fields=['state','mode','view','s','x','kmh','road','dir','hour','wet']
generation_notes=[
 ('approach','夕阳中的海湾','车顶与后窗映出天空。比较跨海大桥、远处的岛屿，以及光线落在护栏上的位置。'),
 ('timberline','树影下的车漆','比较近处树皮、树冠层次和车漆上的高光。'),
 ('cape','海岸公路','观察天际线、海面与后翼子板的反射。'),
 ('downtown','滨海街区','比较路边建筑的体量、行道树与不同高度的窗光。'),
 ('shower','林间阵雨','观察轮胎接地处和路面低洼处的反射。'),
 ('crossing','蓝屿海峡','沿公路望向岛屿，比较山体轮廓和桥面尺度。'),
 ('terrace','灯塔与海岸线','留意落日附近的海雾和道路尽头的轮廓。'),
 ('panorama','山顶停车带','观察护栏、停车线和海拔较高时能看见的山脊。'),
 ('ravine','云背山道','山坡上的植被、岩壁与阴影。'),
 ('pass','杉岭转角','沿山势向下看，比较远近树群与裸岩的交界。'),
 ('gold','林中逆光','留意车头、风挡玻璃和林间透下的阳光。'),
 ('night','松涛雨夜','比较前灯下的道路、湿润的轮迹和侧面树影。'),
 ('midday','午后积云','比较云层与蓝天通过车身反射的明暗。'),
 ('ferry','望向码头','观察水面、路面和桥梁的比例关系。'),
 ('overcast','雨中的桥面','比较天空与积水之间的亮度关系。'),
 ('shoulder','林下近景','留意车尾高光与林下植被。'),
 ('dawn','海边清晨','日出时的环境光和车辆接触阴影。'),
 ('channel','暮色长桥','观察桥塔与海岸线。'),
 ('harbor','港湾入口','观察夕阳下的街区与远处港口。'),
 ('canopyWet','雨后林道','留意天空倒影与沥青纹理的边界。')
]

def same_lens(x,y):
    if x['programs']<4 or y['programs']<4:return False
    a,b=x['view'],y['view']
    c,d=x['projection'],y['projection']
    # Z clip distances may vary. Match eye/orientation and lateral projection.
    return (max(abs(a[i]-b[i]) for i in range(12))<1.e-5 and
            max(abs(a[i]-b[i]) for i in range(12,16))<.001 and
            max(abs(c[i]-d[i]) for i in [0,5,8,9,11,15])<1.e-5)

def generations(a,shot):
    pairs=[]
    left,right=a.iv,a.current
    x,y=load(left/'result.json'),load(right/'result.json')
    assert x['sha256']==original and x['generation']=='IV' and y['generation']=='V'
    for k in ('gpu','browser','quality','size','buffer'):assert x[k]==y[k],k
    for title in ['IV','V']:
        folder=left if title=='IV' else right
        keep(folder/'result.json',a.out/title/'result.json')
    for tag,name,note in generation_notes:
        old=x['shots'][tag]
        new=y['shots'][tag]
        assert old['command']==new['command']
        assert new['state']['model']==new['state']['paint']==0
        assert all(old['state'][f]==new['state'][f] for f in version_fields),tag
        if not same_lens(old['camera'],new['camera']):
            print('Excluded unmatched lens',tag)
            continue
        pairs.append(dict(title=name,note=note,pose=tag,command=old['command'],
            a=shot(left,tag,'IV'),b=shot(right,tag,'V')))
    assert len(pairs)>=6
    return pairs

def collect(a):
    out=a.out
    result={'compare':[]}
    sha=digest(root/'APEX.html')
    def shot(folder,name,label):
        f=load(folder/'result.json')
        assert not f['errors'] and 'failure' not in f,folder
        assert f['quality']==1 and f['size']==[1280,720],folder
        if label not in ('before','IV'):assert f['sha256']==sha,folder
        item=f['shots'][name]
        source=folder/(name+'.png')
        assert digest(source)==item['sha256']
        path=f'{label}/{name}.png'
        keep(source,out/path)
        return dict(path=path,build=f['sha256'],state=item['state'],sha256=item['sha256'])
    result['versions']=generations(a,shot)
    for base,script,name,title,note in pairs:
        left,right=a.collect/base,a.review/script
        one,two=load(left/'result.json'),load(right/'result.json')
        for k in ('gpu','browser','quality','size'):assert one[k]==two[k],(base,k)
        b=shot(right,name,'after')
        old=shot(left,name,'before')
        for field in fields:
            assert old['state'].get(field)==b['state'].get(field),(name,field,old,b)
        result['compare'].append(dict(title=title,note=note,source=base,script=script,pose=name,a=old,b=b))
    for label,folder,car in [('day',a.day,'Vela S'),('wet',a.wet,'Terra X')]:
        frames=load(folder/'frames.json')
        log=load(folder/'trip.json')
        finish=load(folder/'arrival.json')
        record=load(folder/'result.json')
        assert record['sha256']==sha and finish['hits']==0 and finish['arrived']==14
        times,rate=seconds(frames)
        images=[]
        for fname in ('frames','trip','result','arrival'):
            keep(folder/(fname+'.json'),out/label/(fname+'.json'))
        i=0
        for name in sorted(record['shots']):
            photo=shot(folder,name,label)
            num=int(name.split('-')[0])
            if num>2:
                i=len(frames)-1 if num>=22 else at_frame(frames,photo['state'],i)
            images.append(dict(**photo,title=captions[num-1],seconds=round(times[i]/1000,2) if num>2 else 0))
        result[label]=dict(car=car,shots=images,fps=rate,total=finish['trip'],mean=log['all']['fps'],
                           hits=finish['hits'],p95=log['all']['p95'])
    for name in ['slipleft','slipright','correctright','correctleft']:
        shot(a.review/'drift_glass',name,'drift')
    keep(a.review/'drift_glass/controls.json',out/'drift/controls.json')
    put(out/'record.json',result)
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--out',type=Path,default=root/'验收/V')
    for arg in ('collect','review','day','wet','iv','current'):p.add_argument('--'+arg,type=Path)
    a=p.parse_args()
    if a.collect and not all([a.review,a.day,a.wet,a.iv,a.current]):
        p.error('Please also specify --review --day --wet --iv --current')
    records=collect(a) if a.collect else load(a.out/'record.json')
    (a.out/'海岸手记.html').write_bytes(html(records).encode('utf8'))
    print('Album:',len(records['versions']),'IV to V pairs,',len(records['compare']),'pairs,',len(records['day']['shots'])+len(records['wet']['shots']),'drive images')
