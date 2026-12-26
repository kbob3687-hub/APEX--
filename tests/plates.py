"""Write actual Three.js canvas encodings, without restyling, at fixed poses.
Run "python tests/capture.py <folder> --plates" or call the verifier via audit.py.
"""
from pathlib import Path
import base64,io,hashlib,json

root=Path(__file__).resolve().parents[1]
scenes={
    'brake':('轮组','刹车盘、胎壁和卡钳','观察沉孔边缘的高光、胎侧文字和弧形拉丝。',['rotor','caliper','sidewall']),
    'hardware':('护栏','镀锌钢梁','观察折边、紧固件附近的亮度与金属表面起伏。',['rail']),
    'cut':('海崖','海岸岩体','观察背光岩面与破碎断面。未投射区域使用原始扫描。',['stone0','stone1','stone2']),
    'bank':('乱石','路肩岩块','看岩缝、岩石边缘与坡面的衔接。地形、日照与投影维持不变。',['stone1']),
    'road':('沥青','干燥路面','路面上的车辙、标线和斑驳底色仍由道路着色器生成。',['aggregate']),
    'woods':('林道','林道护栏、路面和岩体','观察阴影中的钢梁与路面。树冠、树影及车漆始终保持原状。',['rail','aggregate','stone0','stone1','stone2']),
    'lamp':('隧道','固定顶灯的漫反射','分开观察墙顶与路面的照明。灯具自身发光、实时车灯和车身高光始终保留。',['gallery','aggregate']),
    'rain':('湿路','积水下的沥青','积水、雨滴和镜面反射维持原状，路面的粗糙度和微观起伏随所选通道改变。',['aggregate']),
}
masks={'neutral':[0,0,0,0],'base':[0,1,1,1],'normal':[1,0,1,1],'roughness':[1,1,0,1],'ao':[1,1,1,0]}
def digest(data):return hashlib.sha256(data).hexdigest()
def capture(page,out,key,pose,info,about):
    import numpy as np
    from PIL import Image
    if key not in scenes:return
    folder=out/'plates'
    folder.mkdir(exist_ok=True)
    path=folder/'index.json'
    record=json.loads(path.read_text(encoding='utf8')) if path.exists() else dict(
        sha256=about['sha256'],gpu=about['gpu'],browser=about['browser'],q=about['q'],size=about['size'],shots={})
    assert record['sha256']==about['sha256'] and record['size']==[1280,720] and about['q']==1
    title,name,hint,items=scenes[key]
    def take():
        value=page.evaluate('apex.resample()')
        assert value.startswith('data:image/png;base64,')
        raw=base64.b64decode(value.split(',')[1])
        img=Image.open(io.BytesIO(raw)).convert('RGBA')
        assert img.size==(1280,720) and img.getextrema()[3]==(255,255)
        return raw,np.array(img.convert('RGB'),dtype='i2')
    def store(label,buf):
        file=key+'-'+label+'.png'
        (folder/file).write_bytes(buf)
        return dict(file=file,sha256=digest(buf))
    def knobs(entries):
        page.evaluate('rows=>{for(const [key,mask,lamp] of rows)apex.channels(key,mask,lamp)}',entries)
    raw,ref=take()
    assert np.array_equal(ref,take()[1])
    options={}
    if key=='lamp':
        settings={'both':items,'vault':['gallery'],'floor':['aggregate']}
        tests={k:[[m,[1]*4,0] for m in targets] for k,targets in settings.items()}
    else:
        tests={k:[[m,v,1] for m in items] for k,v in masks.items()}
    for label,changes in tests.items():
        knobs(changes)
        rawalt,alt=take()
        delta=np.abs(ref-alt)
        mx=delta.max(-1)
        options[label]=dict(**store(label,rawalt),changes=changes,
              changed=int((mx>0).sum()),delta3=int((mx>=3).sum()),peak=int(mx.max()),mae=round(float(delta.mean()),6))
        knobs([[m,[1]*4,1] for m in items])
    restored=take()[1]
    assert np.array_equal(ref,restored),'Frame changed while testing layers'
    record['shots'][key]=dict(title=title,name=name,hint=hint,items=items,pose=pose,state=info,original=store('original',raw),
                              options=options,control=0,restored=int(np.max(np.abs(restored-ref))))
    path.write_text(json.dumps(record,ensure_ascii=False,indent=1),encoding='utf8')
    print('Plates',key,[(l,r['delta3']) for l,r in options.items()],flush=True)

def render(path):
    data=json.loads((path/'index.json').read_text(encoding='utf8'))
    assert set(data['shots'])==set(scenes)
    source=(root/'tests/plates.html.in').read_text(encoding='utf8')
    return source.replace('/*PLATES*/',json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('</','<\\/'))

def verify(release,stats=False):
    base=release/'验收'
    path=base/'分层'
    log=json.loads((path/'index.json').read_text(encoding='utf8'))
    assert (base/'烘焙.html').read_text(encoding='utf8')==render(path)
    assert log['size']==[1280,720] and log['q']==1
    ref=json.loads((base/'720/v4/inspected/shots.json').read_text(encoding='utf8'))
    assert log['sha256']==ref['sha256']
    bank=json.loads((base/'slope/shots.json').read_text(encoding='utf8'))
    count=0
    for key,row in log['shots'].items():
        assert row['restored']==row['control']==0 and row['items']==scenes[key][3]
        screenshot=(bank if key=='bank' else ref)['shots'][key]
        assert row['pose']==screenshot['pose']
        for field in ('s','x','view','road','hour','dir','wet','kmh'):
            assert row['state'][field]==screenshot['state'][field],(key,field)
        assert set(row['options'])==({'both','vault','floor'} if key=='lamp' else set(masks))
        for tag,item in [('original',row['original']),*row['options'].items()]:
            file=path/item['file']
            assert file.parent==path and file.name==key+'-'+tag+'.png'
            raw=file.read_bytes()
            assert digest(raw)==item['sha256'] and raw[:8]==b'\x89PNG\r\n\x1a\n'
            assert int.from_bytes(raw[16:20],'big')==1280 and int.from_bytes(raw[20:24],'big')==720
            if stats:
                import numpy as np
                from PIL import Image
                im=Image.open(io.BytesIO(raw)).convert('RGBA')
                assert im.getextrema()[3]==(255,255)
                img=np.array(im.convert('RGB'),dtype='i2')
                if tag=='original':full=img
                else:
                    delta=np.abs(full-img)
                    mx=delta.max(-1)
                    assert int((mx>0).sum())==item['changed'] and int((mx>=3).sum())==item['delta3']
                    assert round(float(delta.mean()),6)==item['mae'] and int(mx.max())==item['peak']
            if tag!='original':
                assert 0<=item['delta3']<=item['changed']<=921600
                count+=1
    print('Layer comparison',len(scenes),'scenes',count,'isolated toggles',flush=True)
if __name__=='__main__':
    import argparse
    p=argparse.ArgumentParser()
    p.add_argument('--render',type=Path,help='Directory containing the 分层 subfolder')
    p.add_argument('--pixels',action='store_true')
    a=p.parse_args()
    if a.render:
        (a.render/'烘焙.html').write_text(render(a.render/'分层'),encoding='utf8')
    if a.pixels:verify(root,True)
