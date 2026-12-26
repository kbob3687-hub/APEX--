"""The Vela S driving station, in the local reference frame of the driver's eyes.
blender -b --factory-startup --python-exit-code 1 -P cockpit.py
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from apex_mesher import *

centers.clear()
set_group("Cockpit")
centers["Cockpit"]=V((0,0,0))
mat("Suede","28272b",.08,.83)
mat("Leather","23252a",.09,.52)
mat("Trim","313039",.48,.26)
mat("Woven","333239",.44,.33)
mat("Pewter","6e7177",.75,.31)
mat("Dial","e73616",.48,.26)
mat("Thread","f04e32",.04,.67)
mat("Racelight","ff3715",.33,.32,2.7)
mat("Illum","f7ecde",.32,.21,1.2)
mat("Mirror","8d97a8",.91,.097)
A=seq(0,TAU,24)[:-1]
def lathe(m,c,sections,N=24):
    patch(m,lambda v,a:c+cylinder(v[0],a,v[1]),sections,seq(0,TAU,N)[:-1],True,True,True)
def stripe(m,pts,d):
    grid(m,[pts,[p+d for p in pts]])
def point(x,y,z):return vec(x,z,y)
def profile(m,c,w,h,r,sections):
    def rounded(v,a):
        x,y,t=a;k,d=v
        return c+point(((w*.5-r)*x+r*cos(t))*k,((h*.5-r)*y+r*sin(t))*k,d)
    arr=[]
    for i,(x,y) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
        arr.extend((x,y,t) for t in seq(i*pi*.5,(i+1)*pi*.5,5))
    patch(m,rounded,sections,arr,False,True,True)
def stitch(fn,N,r=.0008):
    for t in range(N):pipe("Thread",[fn(t/N),fn((t+.673)/N)],r,4,False)
# Wraparound dash pad, airbag cover, doors and A-pillar mouldings
def padding(x,t):
    z,h=spline([(0,-1.13,-.229),(.22,-.94,-.208),(.465,-.832,-.214),(.70,-.768,-.242),(.85,-.749,-.256),(1,-.763,-.296)],t)
    w=.058*gauss(x,.006,.26)+.024*gauss(x,.836,.352)
    return point(x,h+w*smooth(.13,.811,t)-.026*sin(x*4.25),z+.033*cos(6*x-.6))
X=seq(-.57,1.31,62)
patch("Leather",padding,X,seq(0,1,20))
pipe("Seal",[padding(x,.57) for x in X],.005)
stitch(lambda t:padding(lerp(-.54,1.215,t),.604)+point(0,.0018,0),141,.001)
def shoulder(x,t):
    return padding(x,1)+point(0,-.279*t,.066*t*t-.098*smooth(.256,.171,abs(x)))
patch("Suede",shoulder,X,[0,.36,.75,1])
def trim(x,t):
    return padding(x,1)+point(0,-.064*t,.018+.016*t+.014*sin(t*pi)-.134*smooth(.255,.177,abs(x)))
patch("Woven",trim,X,seq(0,1,8))
pipe("Piano",[trim(x,.007) for x in X],.012)
pipe("Pewter",[trim(x,.073)+point(0,0,.01) for x in X],.0044)
pipe("Racelight",[trim(x,.9)+point(0,0,.003) for x in X],.0021)
pipe("Trim",[trim(x,.971) for x in X],.006)
for s,dx in [(-1,0),(1,.718)]:
    def pillar(t,r):
        x,z,h=spline([(0,.511,-.907,-.33),(.23,.461,-.671,-.093),(.55,.43,-.476,.092),(.74,.421,-.385,.149),(1,.381,-.245,.184)],t)
        return point(dx+s*(x+.043*cos(r)),h+.054*sin(r),z+.036*sin(r))
    A1=seq(.041,1,21)
    patch("Suede",pillar,A1,seq(0,TAU,16)[:-1],ring=True)
    for t in (.15,1.22,2.323):
        pipe("Seal",[pillar(u,t) for u in A1],.008)
    patch("Trim",pillar,A1,seq(1.966,2.321,4))
    pipe("Pewter",[pillar(u,2.111) for u in A1],.0025)
    # Abutting speaker pod at the pillar foot
    orb("Suede",point(dx+s*.485,-.204,-.776),(.09,.052,.142),20,8)
    # door sill, speaker ledge, side window base and quarter glass
    def door(z,r):
        x,h=spline([(0,.585,-.209),(.167,.497,-.175),(.333,.462,-.18),(.5,.451,-.212),(.78,.467,-.36),(1,.486,-.631)],r)
        return point(dx+s*(x-.023*gauss(z,-.475,.156)),h-.034*gauss(z,-.373,.243),z)
    Z=seq(-.821,.1,25)
    patch("Leather",door,Z,seq(0,1,11))
    for t in (.229,.551):pipe("Piano",[door(z,t) for z in Z],.007)
    stitch(lambda u:door(lerp(-.829,-.23,u),.34),49,.001)
    patch("Woven",lambda z,r:door(z,r)-point(s*.004,0,0),Z,[.58,.68,.75])
    pipe("Racelight",[door(z,.612)-point(s*.008,0,0) for z in Z],.0024)
    # Sculpted aerodynamic side mirror
    c=point(dx+s*.636,-.122,-.67)
    pipe("Seal",[door(-.695,.35),c-point(s*.025,.044,.037)],.024,9)
    def oval(v,a):
        r,d=v
        return c+point(.113*r*cos(a),.052*r*sin(a)+s*.008*r*cos(a),d+s*.027*cos(a)*r)
    angles=seq(0,TAU,27)[:-1]
    patch("Piano",oval,[(0,-.06),(.812,-.054),(1,-.017),(1,.005),(.982,.013),(.9,.012),(.868,0)],angles,ring=True)
    patch("Mirror",oval,[(.926,.004),(.452,.011),(0,.014)],angles,ring=True)
    pipe("Mesh",[oval((.91,.009),a) for a in seq(0,TAU,28)],.0028)
# Eyebrow, carbon-fibre surround and driver LCD seat
def cowl(x,t):
    e=smooth(.144,.263,abs(x))
    h,z=spline([(0,-.204,-.993),(.248,-.171,-.886),(.653,-.14,-.693),(.87,-.143,-.629),(.98,-.148,-.624),(1,-.155,-.632)],t)
    return point(x,h-e*(.092+.046*t),z-e*.028)
X=seq(-.268,.268,50)
patch("Suede",cowl,X,seq(0,1,16))
pipe("Seal",[cowl(x,1) for x in X],.008,5)
stitch(lambda t:cowl(lerp(-.234,.234,t),.795)+point(0,.001,0),54,.0013)
patch("Woven",lambda x,r:lerp(cowl(x,1),point(x,-.176,-.76),r),X,[0,.44,1])
profile("Piano",point(0,-.246,-.714),.405,.166,.032,[(1,-.075),(1,.0),(.968,.008),(0,.008)])
profile("Alloy",point(0,-.246,-.714),.39,.152,.028,[(1,.009),(.986,.013),(.963,.01)])
# Instrument face inserted dynamically in Three.js at z=-.698
# Turbine air registers 
for p in [(-.343,-.271,-.652),(.31,-.289,-.677),(.501,-.27,-.697)]:
    c=point(*p)
    lathe("Piano",c,[(.091,-.105),(.085,-.033),(.081,-.011),(.078,-.002),(.065,.006),(0,.002)],38)
    lathe("Pewter",c,[(.078,-.013),(.077,.001),(.073,.006),(.068,.006),(.066,-.005)],36)
    lathe("Dial",c,[(.067,.004),(.065,.005),(.064,.001)],36)
    lathe("Shadow",c,[(.064,.004),(0,.004)])
    for a in seq(0,TAU,12)[:-1]:
        fin("Trim",[c+cylinder(r,a+k,z) for r,k,z in [(.021,0,.017),(.061,.405,.009),(.057,.521,.01),(.020,.12,.018)]],vec(0,-.008,0))
    lathe("Leather",c,[(.02,.008),(.022,.021),(.019,.024),(0,.024)])
    pipe("Pewter",[c+point(dx,0,.025) for dx in (-.018,.018)],.0034)
    for j in range(9):
        a=.672+.225*j
        pipe("Mesh",[c+cylinder(r,a,.005) for r in (.069,.074)],.0008,4)
# Driver-side activation key, bank of switches
for x,k in [(.264,"Dial"),(.337,"Trim"),(.405,"Trim"),(.474,"Trim")]:
    c=point(x,-.423,-.598)
    lathe("Piano",c,[(.039,-.084),(.041,-.015),(.036,.002),(0,.002)])
    lathe("Steel",c,[(.033,.001),(.032,.007),(.027,.008),(.026,.003)])
    lathe(k,c,[(.026,.003),(.026,.012),(.021,.019),(0,.02)])
    pipe("Illum",[c+vec(0,.02,h) for h in (.011,.021)],.0013)
# Paddles and steering column
lathe("Seal",point(0,-.331,-.466),[(.04,-.236),(.047,-.16),(.043,-.033),(.043,.026),(0,.027)])
for s in (-1,1):
    ribbon=[point(s*(x+.029),y,-.469) for x,y in [(.064,-.31),(.081,-.209),(.104,-.179),(.121,-.191),(.131,-.23),(.099,-.369),(.079,-.379),(.066,-.369)]]
    fin("Pewter",ribbon,point(0,0,-.01))
    pipe("Woven",ribbon+[ribbon[0]],.0032,5)
    pipe("Illum",[point(s*(x+.029),-.215,-.465) for x in (.092,.113)],.0016)
    if s>0:pipe("Illum",[point(s*.131,y,-.465) for y in (-.225,-.205)],.0016)

# Independent steering rim pivot. The game applies rake and steering lock.
set_group("Wheel");centers["Wheel"]=point(0,-.244,-.422)
def rim(a,b,d=0):
    base=.164+.003*cos(2*a)
    upper=smooth(.06,.711,sin(a))*smooth(1,.335,sin(a))
    bump=.006*upper
    r=base+(.019+bump+d)*cos(b)-bump
    return point(r*cos(a),max(-.124,base*sin(a))+(r-base)*sin(a),(.021+d)*sin(b))
R=seq(0,TAU,88)[:-1]
P=seq(0,TAU,13)[:-1]
patch("Suede",rim,R,P,ring=True,loop=True)
for a,b in [(.66,pi-.66),(3.759,TAU-.62)]:
    patch("Woven",lambda u,t:rim(u,t,.0011),seq(a,b,39),P,ring=True)
for a in (.66,pi-.66,3.759,TAU-.62):
    pipe("Pewter",[rim(a,v,.0012) for v in seq(0,TAU,15)],.0025)
for s in (-1,1):
    for a,b in [(1.512,1.626)]:
        patch("Dial",lambda u,t:rim(u,t,.002),seq(a,b,5),P,ring=True)
    a=0 if s>0 else pi
    for k in (-1,1):
        d=.18*k
        stitch(lambda t:rim(a+.615*(t*2-1),2.269+d,.0015),19,.00095)
    # Palm swell, steering spoke, control cluster and gloss trim bezel
    A=[point(x*s,y,z) for x,y,z in [(.033,.045,.018),(.077,.036,.014),(.134,.037,.003),(.156,.024,-.012),(.152,-.021,-.012),(.067,-.035,.014),(.045,-.023,.021)]]
    B=[p-point(0,0,.024) for p in A]
    prism("Woven",A,B)
    pipe("Pewter",[p+point(0,0,.002) for p in A[3:]],.0048,6)
    pipe("Trim",[p+point(0,0,.001) for p in A[0:4]],.0037,6)
    # Multifunction thumb pad
    c=point(.099*s,.005,.018)
    profile("Piano",c,.061,.044,.011,[(1,-.018),(.99,-.001),(.88,.004),(0,.005)])
    for sign in (-1,1):
        k=c+point(sign*.016,.002,.007)
        lathe("Trim",k,[(.012,-.005),(.011,.003),(.01,.005),(0,.005)],12)
        path1=[k+point(x*sign,y,.006) for x,y in [(-.002,.004),(.002,0),(-.002,-.004)]]
        pipe("Illum",path1,.00095,4)
    c=point(.074*s,-.047,.026)
    pipe("Piano",[c+point(0,.036,-.017),c-point(0,0,.013)],.021)
    lathe("Pewter",c,[(.018,-.017),(.021,-.006),(.02,.001),(.016,.004)])
    lathe("Dial" if s>0 else "Trim",c,[(.017,-.001),(.017,.009),(.014,.012),(0,.012)])
    for a in seq(0,TAU,14)[:-1]:
        pipe("Mesh",[c+cylinder(.0167,a,v) for v in (.003,.007)],.00093,4)
    pipe("Illum",[c+point(0,h,.013) for h in (.007,.014)],.00115)
    stripe("Alloy",[point(s*x,h,.005) for x,h in [(.039,-.046),(.031,-.074),(.024,-.122)]],point(-s*.013,0,-.006))
# Raised hexagonal airbag pad, brush-polished V mark and jacket seam
def core(v,a):
    r,d=v
    rad=.064*r*(1+.037*cos(6*a))
    return point(rad*cos(a),rad*.917*sin(a),d)
patch("Piano",core,[(0,-.006),(1,-.006),(1,.021),(.945,.034),(0,.034)],seq(0,TAU,36)[:-1],ring=True)
patch("Leather",core,[(.916,.03),(.89,.038),(.735,.044),(0,.046)],seq(0,TAU,36)[:-1],ring=True)
pipe("Pewter",[core((.937,.033),a) for a in seq(0,TAU,36)],.0022)
pipe("Seal",[core((.775,.044),a) for a in seq(0,TAU,36)],.001)
for s in (-1,1):
    fin("Steel",[point(x*s,y,.05) for x,y in [(0,-.022),(.024,.015),(.015,.015),(.0,-.01)]],point(0,0,-.003))
    fin("Dial",[point(x*s,y,.05) for x,y in [(0,-.002),(.01,.015),(.004,.015),(.0,.007)]],point(0,0,-.003))
write_asset("cockpit.glb","Cockpit.blend")

