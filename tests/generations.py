"""Repeat original APEX IV and V photographic views in the same offline browser.
Run once per build. For each shot read back the actual camera uniforms used by
the main WebGL pass in addition to the road and weather controls.
"""
from coast_run import Run

# label, road, S, hour, rain, azimuth, height, radius, FOV, X
poses=[
    ('cape',0,23,18,0,.628,1.17,6.06,42,2.21),
    ('timberline',0,1570,14.87,0,-.462,1.28,5.856,51,2.2),
    ('approach',0,393,17.96,0,.361,1.461,6.3,44,2.2),
    ('shoulder',0,1448,16.95,0,.68,1.048,5.96,41,3.1),
    ('shower',0,1368,15.4,1,-2.441,1.42,5.76,42,2.21),
    ('crossing',3,704,14,0,2.1,3.57,9.6,56,2.2),
    ('overcast',0,391,15.78,1,.392,1.085,6.48,54,2.21),
    ('midday',3,708,13.23,0,2.45,1.085,6.48,54,2.21),
    ('downtown',4,362,19.87,0,.672,1.5,6.5,42,2.21),
    ('panorama',2,445,17.5,0,1.18,4.4,9.6,60,-16),
    ('gold',0,1540,16.7,0,-2.619,.87,5.894,42,2.21),
    ('pass',2,139,16.3,0,-.752,7.78,17,65,2.2),
    ('harbor',1,532,17.77,0,.53,1.91,6.4,51,2.2),
    ('ferry',3,655,17.99,0,1.29,2.2,5.25,51,2.2),
    ('dawn',0,258,6.09,0,-.846,1.085,6.48,54,2.21),
    ('ravine',0,1881,16.42,0,.08,2.21,6.9,59,2.2),
    ('night',0,1540,21.55,1,-.462,1.28,5.856,51,2.2),
    ('canopyWet',0,1717,9.07,1,.61,1.36,6.27,42,2.22),
    ('terrace',0,158,18,0,.59,1.65,6.39,48,2.2),
    ('channel',3,356,18.87,0,-.31,1.26,6.5,49,2.2),
]

# Issue a real unjittered draw after recording the photograph. The dominant
# view/projection pair across shader programs excludes the sky and screen quads.
camera="""()=>{
    const gl=document.querySelector('#game').getContext('webgl2')
    const seen=new Set(),use=gl.useProgram
    gl.useProgram=function(p){if(p)seen.add(p);return use.call(this,p)}
    try{apex.resample()}finally{delete gl.useProgram}
    const pairs=new Map()
    for(const p of seen){
        if(!gl.isProgram(p))continue
        const a=gl.getUniformLocation(p,'viewMatrix')
        const b=gl.getUniformLocation(p,'projectionMatrix')
        if(!a||!b)continue
        const v=Array.from(gl.getUniform(p,a)), f=Array.from(gl.getUniform(p,b))
        if(f[11]!==-1)continue
        const key=JSON.stringify([v,f])
        if(!pairs.has(key))pairs.set(key,{view:v,projection:f,programs:0})
        pairs.get(key).programs++
    }
    if(gl.getError())throw Error('Uniform readback failed')
    return [...pairs.values()].sort((a,b)=>b.programs-a.programs)[0]
}"""

if __name__=='__main__':
    with Run('跨版本同机位对照') as r:
        assert r.a.quality==1 and r.results['buffer']==[1280,720]
        r.k.press('Enter')
        r.wait(660)
        current=r.js('!!apex.vehicle')
        if current:r.js('()=>{apex.density(0);apex.model(0,0)}')
        r.results['generation']='V' if current else 'IV'
        for tag,n,s,h,rain,a,y,d,f,x in poses:
            r.js("""p=>{apex.climate(p[2],p[3],0);apex.nav(p[0],p[1],4,p[8],1,p[4],p[5],p[6],p[7])}""",
                 [n,s,h,rain,a,y,d,f,x])
            r.wait(950)
            if current:
                r.p.wait_for_function("""()=>{const v=apex.vehicle()
                  return v.capture.faces===6&&v.capture.weight>=.99&&v.shutter?.samples===v.shutter?.required}""",timeout=32000)
            r.shot(tag,330)
            shot=r.results['shots'][tag]
            shot['camera']=r.js(camera)
            shot['command']=[n,s,h,rain,a,y,d,f,x]
            if current:
                assert shot['state']['model']==shot['state']['paint']==0
                assert shot['state']['station']==s
            # IV exposes only S, X and the active road. Retain the original schema.
            assert shot['state']['s']==s and shot['state']['x']==x and shot['state']['kmh']==0
            assert shot['camera'] and shot['camera']['programs']>=4
            r.report()
