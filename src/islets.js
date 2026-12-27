
// Vary both the gradients of the rock projection and the vegetation coverage
// in metres. The same functions describe the silhouettes and the tree sites.
export const islands=[
  [-709,-854,317,429,126,0x85867a],
  [-873,-70,234,247,141,0x969495],
  [-1310,-325,627,540,241,0x9b988c],
  [-240,-2430,638,340,232,0x86867b],
  [1210,-2791,1410,529,317,0x78818b],
  [2855,-545,670,1620,368,0x928890],
  [906,2145,1354,706,298,0x808e86],
  [-930,1501,750,800,201,0x84867c],
  [-253,-473,76,117,22,0x9c816e],
]
export const vessels=[
    [-113,-298,17,474,0,.0091,2.4],[-167,-662,8,15,1,.004,0],[-258,-841,16,18,1,.002,1.5],
    [673,-2019,556,93,0,.009,0],[821,-1854,37,16,1,.004,.58],[624,-1886,14,44,1,.003,1],
    [798,1137,483,79,0,.012,3.64],[539,1034,23,31,1,.004,1.5],[931,1015,16,16,1,.004,4],
    [1926,-324,44,403,0,.012,3.58],[1889,-501,34,16,1,.004,1.2]
  ]
export function isletRadius(x,z,a){
  return 1+.13*Math.sin(a*5+x)+.097*Math.cos(a*7+z)+.041*Math.cos(a*13+x)
}
export function atSea(X,Z,clearance=20){
  for(const [x,z,rx,rz] of islands){
    const a=(X-x)/(rx+clearance),b=(Z-z)/(rz+clearance)
    if(a*a+b*b<1.73&&Math.hypot(a,b)<isletRadius(x,z,Math.atan2(b,a)))return false
  }
  return true
}
