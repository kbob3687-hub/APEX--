// Fictional homologation sheets. Axle distances, tyre radius and camera are
// metres. Each entry's redline wheel speeds are in m/s, in forward gears.
export const cars = [
  {
    name:'Vela S', type:'中置超跑', motor:'V8', drive:'RWD', mass:1480, kw:614, colour:0,
    detail:'中置八缸，转向直接。出弯时逐步加油，给后轮留一点抓地力。',
    gears:[0,27.7,39.8,51.5,63.5,75.2,86.7,98.2],idle:970,redline:8600,
    rate:1,brakes:13.6,drag:.00056,launch:11.55,torque:415,grip:1,wet:.17,
    rotate:1,flex:1,corner:.216,lf:1.49,lr:1.23,front:205,rear:238,inertia:1.78,
    radius:.358,track:.851,wheel:1.35,width:1.04,length:2.28,eye:1.069,
    banks:[0,1,1,0,1,0,0,1],resonance:1,bypass:.00091,pipe:1,intake:1,boost:0,
  },
  {
    name:'Kite R', type:'后驱漂移跑车', motor:'I6 T', drive:'RWD', mass:1290, kw:335, colour:4,
    detail:'轻量双门，后桥限滑。约 70 km/h 入弯，轻点手刹，反打控制角度。',
    gears:[0,20.9,31.8,43.1,54.9,68.8,82.4],idle:1030,redline:7930,
    rate:1.14,brakes:12.75,drag:.00057,launch:8.64,grip:.933,wet:.193,
    rotate:1.32,flex:1.08,corner:.247,lf:1.311,lr:1.353,front:197,rear:192,inertia:1.53,
    radius:.345,track:.816,wheel:1.332,width:.948,length:2.222,eye:1.125,
    banks:[0,1,0,1,0,1],resonance:1.21,bypass:.00038,pipe:1.17,intake:1.21,boost:.95,
  },
  {
    name:'Aster GT', type:'性能轿车', motor:'V6 TT', drive:'AWD', mass:1795, kw:397, colour:2,
    detail:'双涡轮六缸，四轮驱动。中段加速平顺，湿地起步有充足牵引力。',
    gears:[0,17.9,26.3,36.9,47.2,57.3,68.4,78.9,88.7],idle:810,redline:7350,
    rate:.94,brakes:12.4,drag:.000477,launch:10.55,grip:.952,wet:.133,
    rotate:.79,flex:1.17,corner:.211,lf:1.3756,lr:1.5204,front:194,rear:239,inertia:2.07,
    radius:.348,track:.821,wheel:1.448,width:.947,length:2.405,eye:1.193,
    banks:[0,1,1,0,1,0],resonance:.89,bypass:.00131,pipe:.86,intake:.9,boost:.42,
  },
  {
    name:'Terra X', type:'四驱 SUV', motor:'I4 T', drive:'AWD', mass:2210, kw:285, colour:1,
    detail:'高坐姿，长行程悬架。重心较高，进弯前提早刹车，留意车身侧倾。',
    gears:[0,15.85,23.9,31.6,39.5,48.4,55.9,63,71.5],idle:735,redline:6420,
    rate:.79,brakes:10.97,drag:.000599,launch:7.48,grip:.844,wet:.119,
    rotate:.62,flex:1.68,corner:.201,lf:1.33,lr:1.556,front:161,rear:205,inertia:2.41,
    radius:.397,track:.865,wheel:1.443,width:1.009,length:2.422,eye:1.492,
    banks:[0,1,1,0],resonance:.79,bypass:.00045,pipe:.74,intake:.78,boost:.59,
  },
]
for(const p of cars){
  p.base=p.lf+p.lr
  p.frontLoad=p.lr/p.base
  p.rearLoad=p.lf/p.base
  p.torque??=1000*p.kw/p.mass
  p.speed=p.gears.length-1
}
export const motorForce=(spec,gear,rpm)=>gear<0?5.6:Math.min(spec.launch,
  spec.torque*(1.018-.97*Math.pow(rpm/spec.redline-(spec.drive==='AWD'?.61:.72),2))/spec.gears[gear])
export const lateralLimit=(v2,spec)=>(13.7+.00063*v2)*.975*spec.grip
