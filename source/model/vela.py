"""Build the original Vela S coupe using Blender 4.3 or newer.
Usage: blender -b --factory-startup --python-exit-code 1 -P vela.py
The source defines lofts, trims and machining in metres. No external assets.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from apex_mesher import *

# Main skin. A station controls width, deck height, fender peak and tumblehome.
stations=[
(-2.30,.941,.584,.638,.481),(-2.18,.969,.617,.714,.545),
(-1.89,.984,.656,.796,.612),(-1.56,.991,.684,.838,.638),
(-1.32,.991,.703,.839,.641),(-1.03,.982,.729,.816,.646),
(-.81,.967,.748,.798,.648),(-.45,.948,.759,.789,.652),
(-.08,.946,.763,.799,.659),(.32,.973,.788,.838,.677),
(.66,.997,.832,.888,.705),(.98,1.018,.866,.922,.721),
(1.41,1.023,.892,.931,.729),(1.68,1.017,.892,.914,.717),
(1.975,1.002,.888,.897,.694),(2.185,.985,.895,.898,.691),
(2.3,.965,.914,.908,.689)]
from functools import lru_cache
@lru_cache(None)
def section(z):
    w,c,f,b=spline(stations,z)
    hood=smooth(-.78,-1.28,z)*smooth(-2.3,-1.87,z)
    door=smooth(-1.1,-.7,z)*smooth(1.1,.75,z)
    vent=gauss(z,.659,.29)*.08
    return [(i,x*w,h) for i,(x,h) in enumerate([
    (0,c),(.31,c-.004),(.482,c-.012-hood*.016),
    (.603,lerp(c,f,.205)-.008),(.73,lerp(c,f,.732)),
    (.827,f),(.911,f-.011),(.967,lerp(f,b,.233)),
    (.994,lerp(f,b,.605)),(1,b),(.996,b-.025),
    (.982-vent*.41,b-.069),(.972-door*.013-vent,.407),
    (.956-door*.051-vent*.66,.303),(.955-door*.033,.232),
    (.977,.175),(.972,.139)])]
def endBow(x,front): return (.247 if front else -.217)*(abs(x)/(.941 if front else .965))**4
def skin(s,z,t,lift=0):
    x,h=spline(section(z),t)
    d=z+endBow(x,z<0)*smooth(1.86,2.3,abs(z))
    p=vec(s*x,d,h)
    if lift:
        da=skin(s,z+.0001,t)-skin(s,z-.0001,t)
        db=skin(s,z,min(t+.0001,16))-skin(s,z,max(t-.0001,0))
        p+=da.cross(db).normalized()*(s*lift)
    return p

def archCut(z,H):
    a=3;b=16; prof=section(z)
    for _ in range(18):
        k=(a+b)*.5
        if spline(prof,k)[1]>H: a=k
        else: b=k
    return b
def arches(s):
    events=[]
    for a,b in ((-2.30,-1.762),(-.938,.938),(1.762,2.3)):
        events.extend((z,16.) for z in seq(a,b,round((b-a)/.043)))
    for k in (-1.35,1.35):
        frame=[]
        for angle in seq(-pi/2,pi/2,48):
            z=k+.412*sin(angle)
            t=archCut(z,.358+.397*cos(angle))
            events.append((z,t))
            frame.append((z,t))
        left,right=frame[0][0],frame[-1][0]
        frame=[(left,t) for t in seq(16,frame[0][1],5)[:-1]]+frame+[(right,t) for t in seq(frame[-1][1],16,5)[1:]]
        edge=[skin(s,z,t)+vec(-s*.0003,0,0) for z,t in frame]
        inner=[p+vec(-s*.225,0,0) for p in edge]
        grid("Paint",[edge,[p+vec(-s*.009,0,-.004) for p in edge]],s>0)
        grid("Seal",[[p+vec(-s*.009,0,-.004) for p in edge],inner],s>0)
        mesh("Shadow",inner,[tuple(range(len(inner)))],s<0)
        pipe("Paint",edge,.0068,6)
    
    # End columns overlap exactly at the vertical lip of each wheel arch.
    events.sort(key=lambda e: (round(e[0],5),e[1]*(-1 if 0<e[0]<1.35 or e[0]<-1.35 else 1)))
    cols=[]
    faces=[]; verts=[]
    for z,T in events:
        parts=[t for t in seq(0,16,40) if t<T-.001]+[T]
        cols.append((len(verts),len(parts),T))
        verts.extend(skin(s,z,t) for t in parts)
    for (a,n,_),(b,m,_) in zip(cols,cols[1:]):
        for j in range(max(n,m)-1):
            ids=(a+min(j,n-1),b+min(j,m-1),b+min(j+1,m-1),a+min(j+1,n-1))
            face=tuple(dict.fromkeys(ids))
            if len(face)>=3: faces.append(face)
    mesh("Paint",verts,faces,s<0)
for s in (-1,1):arches(s)

# Four blended glazing patches plus buttresses. Window edges are shared curves
# rather than floating decals on the upper hull.
canopy=[
(-.995,.765,.224,.733,.79),
(-.89,.751,.185,.812,.819),
(-.60,.712,.135,1.009,.962),
(-.302,.654,.104,1.159,1.097),
(-.121,.62,.086,1.204,1.148),
(.122,.606,.061,1.227,1.169),
(.408,.602,.036,1.222,1.166),
(.598,.598,.017,1.205,1.149),
(.803,.580,.002,1.152,1.102),
(1.182,.551,-.012,1.025,.992),
(1.539,.512,-.02,.911,.899),
(1.59,.507,-.020,.889,.878)]
def roof(s,z,r,lift=0):
    w,off,H,K=spline(canopy,z)
    return vec(s*r*w,z+off*r*r,lerp(H,K,.69*r*r+.31*r**6)+lift)
def flank(s,z,r,lift=0):
    a=roof(s,z,1)
    b=skin(s,-a.y,4.62-.31*smooth(.48,1.58,z))
    P=lerp(a,b,r)
    return P+vec(s*(r*(1-r)*(.051+.06*smooth(.45,1.56,z))+lift),0,0)
for s in (-1,1):
    for m,a,b in [("Glass",-.995,-.151),("Piano",-.151,-.128),("Paint",-.128,.526),("Piano",.526,.562),("Glass",.562,1.59)]:
        patch(m,lambda z,r:roof(s,z,r),seq(a,b,max(2,int((b-a)/.04))),seq(0,1,13),s<0)
    # Side glass enclosing sail and cowl
    patch("Paint",lambda z,r:flank(s,z,r),seq(-.995,1.59,61),seq(0,1,9),s<0)
    def edges(z):
        return spline([(-.836,.70,.702),(-.774,.40,.815),(-.598,.213,.89),(-.2,.126,.926),(.06,.11,.904),(.38,.122,.837),(.587,.171,.761),(.814,.323,.62),(.978,.467,.471)],z)
    def window(z,r,lift=.006):return flank(s,z,lerp(*edges(z),r),lift)
    A=seq(-.836,.978,45)
    patch("Glass",window,A,seq(0,1,8),s<0)
    for r in (0,1):
        pipe("Seal",[window(z,r,.008) for z in A],.009,6)
    pipe("Piano",[window(.373+.103*r,r,.012) for r in seq(0,1,7)],.0135,7)
    pipe("Piano",[roof(s,z,1,.002) for z in seq(-.937,1.53,41)],.0075)
    pipe("Paint",[roof(s,z,1)+vec(s*.005,0,-.003) for z in seq(-.899,.624,29)],.009)
    pipe("Piano",[roof(s,-.938,r,.003) for r in seq(0,1,20)],.014)
    # Rear service louvres in bronzed glass
    for z in (1.073,1.205,1.337,1.469):
        patch("Carbon",lambda r,d:roof(s,z+d,r,.008+.415*d),seq(.0,1.004,13),[0,.065],s>0,False)
        pipe("Mesh",[roof(s,z+.063,r,.034) for r in seq(.0,1.004,14)],.004,5)
    # Ram vents amid the buttresses and piloted cover retaining strips
    pipe("Piano",[roof(s,1.556,r,.01) for r in seq(0,1,16)],.013)
    def ventDeck(z,r,lift=.005):
        a,b=spline([(1.596,2.23,2.244),(1.639,1.915,2.42),(1.831,1.922,2.89),(2.065,2.04,3.229),(2.096,2.187,3.142),(2.108,2.931,2.932)],z)
        return skin(s,z,lerp(a,b,r),lift)
    patch("Shadow",ventDeck,seq(1.596,2.108,23),seq(0,1,5),s<0)
    for r in (0,1):
        pipe("Piano",[ventDeck(z,r) for z in seq(1.596,2.108,21)],.006)
    for z in seq(1.663,2.064,8):
        patch("Mesh",lambda dz,r:ventDeck(z+dz,r,.009+.37*dz),[0,.023],seq(0,1,4),s<0)
    # body seams
    def seam(m,points,r=.0037,lift=.002):
        pipe(m,[skin(s,z,t,lift) for z,t in path(points)],r,5)
    seam("Seal",[(-.83,4.63),(-.87,6.71),(-.882,8.55),(-.86,11.08),(-.824,13.45),(-.734,14.13),(-.55,14.28),(-.064,14.11),(.103,13.48),(.275,12.374),(.489,10.305),(.685,8.12),(.75,6.28),(.789,4.55)])
    seam("Seal",[(-.873,4.62),(-1.16,4.4),(-1.691,3.85),(-2.025,3.035),(-2.144,2.19),(-2.17,1.4),(-2.171,0)],.003)
    seam("Seal",[(1.544,2.39),(1.665,2.77),(1.97,3.71),(2.198,4.052),(2.204,2.29),(2.199,0)],.003)
    seam("Carbon",[(.202,7.95),(.346,7.931)],.016)
    seam("Alloy",[(.205,7.92),(.34,7.899)],.009,.014)
    # Carved side engine inlet
    intake=[(.185,13.17,13.19),(.32,12.505,13.359),(.475,10.941,13.32),(.6,9.779,13.04),(.747,9.163,12.438),(.823,8.826,11.68),(.858,8.715,10.81),(.907,8.613,8.643)]
    def scoop(z,r,d=.006):
        a,b=spline(intake,z)
        return skin(s,z,lerp(a,b,r),d)
    A=seq(.183,.912,32)
    patch("Shadow",scoop,A,seq(0,1,10),s<0)
    pipe("Carbon",[scoop(z,1,.012) for z in A],.009)
    pipe("Paint",[scoop(z,0,.01) for z in A],.005)
    patch("Carbon",lambda z,r:scoop(z,r,.019+smooth(.32,.74,z)*.026),seq(.295,.822,20),[.58,.68],s<0)
    for r0 in (.245,.407,.572,.738):
        pipe("Mesh",[scoop(z,r0,.017) for z in seq(.546,.838,10)],.0038)
    # Half-round machined lip on door intake 
    pipe("Alloy",[scoop(z,.945,.008) for z in seq(.398,.897,14)],.0038)
    # Machined lateral sill with visually separated gloss lip
    patch("Carbon",lambda z,r: vec(s*(.898+.101*r+.03*abs(z)**2),z,.163-.044*r+.054*smooth(.17,.964,z)*r),seq(-.92,.916,29),[0,.7,1],s<0)
    pipe("Piano",[vec(s*(1.0+.03*abs(z)**2),z,.119+.054*smooth(.17,.964,z)) for z in seq(-.92,.916,21)],.013)
    # Mirrors
    pipe("Piano",[skin(s,-.612,5.32),vec(s*.926,-.55,.868),vec(s*1.001,-.523,.909)],.023,8)
    orb("Piano",vec(s*1.038,-.519,.926),(.125,.076,.057),20,9)
    orb("Paint",vec(s*1.045,-.533,.946),(.124,.076,.041),21,9)
    orb("Alloy",vec(s*1.04,-.455,.927),(.092,.015,.036),16)
    pipe("Amber",[vec(s*1.129,-.551,.93),vec(s*1.156,-.526,.932)],.005,5)
# Flat floor
fin("Shadow",[vec(x,z,.13) for x,z in ((-.921,-2.109),(-.921,2.1),(.921,2.1),(.921,-2.109))],vec(0,0,.038))

# Fascias follow the fore/aft bow of the outer skin. Lighting and trim layers
# sit at explicit depths; a continuous swept cavity is pressed into each face.
RIM=[(0,.822,.601),(.232,.824,.60),(.37,.831,.569),(.623,.849,.527),(.774,.857,.496),(.864,.854,.554),(.921,.786,.663),(.931,.736,.739)]
def face(d,x,h,lift=0):
    border=smooth(.932,.754,abs(x))
    if d>0:
        hi,lo=spline(RIM,abs(x))
        recess=.061*smooth(hi+.035,hi-.022,h)*smooth(lo-.051,lo+.029,h)
        recess+=.036*smooth(.661,.412,h)
        lip=.018*gauss(h,.876,.032)*smooth(.899,.865,h)-.156*smooth(.386,.121,h)-.041*gauss(h,.385,.092)*gauss(abs(x),.637,.245)
    else:
        recess=.037*smooth(.545,.398,h)
        lip=.035*gauss(h,.182,.06)
    return vec(x,d*(2.3+border*(lip-recess)+lift)+endBow(x,d<0),h)
for d in (-1,1):
    for s in (-1,1):
        def cap(u,t):
            edge=skin(s,2.3*d,t); radius=skin(s,2.3*d,6)
            top=skin(s,2.3*d,u)
            x=edge.x*top.x/radius.x
            h=edge.z+(top.z-radius.z)*smooth(8.3,6,t)
            return face(d,x,h,0)
        patch("Paint",cap,seq(0,6,38),seq(6,16,48),s*d>0)
def rear(x,h,d=0):return face(1,x,h,d)
def nose(x,h,d=0):return face(-1,x,h,d)
def rearPanel(x,t,d=.007):
    a,b=spline(RIM,abs(x))
    return rear(x,lerp(a,b,t),d)
X=seq(-.931,.931,90)
patch("Piano",rearPanel,X,seq(0,1,18),True)
patch("Shadow",lambda x,t:rearPanel(x,t,.012),seq(-.902,.902,64),seq(.30,.974,12),True)
for t in (0,1):
    pipe("Carbon",[rearPanel(x,t,.012) for x in X],.013,6)
pipe("Steel",[rearPanel(x,0,.011) for x in seq(-.83,.83,51)],.004)
# Center strut & integrated stop strip
pipe("Piano",[rear(x,.876,.007) for x in seq(-.284,.284,14)],.012)
pipe("Brake",[rear(x,.876,.019) for x in seq(-.26,.26,12)],.006)
# Woven heat shield under louvers. Staggered pressed diagonals.
for s in (-1,1):
    for i in range(25):
        x=s*(.325+i*.0207)
        for sign in (1,-1):
            patch("Mesh",lambda t,r:rearPanel(x+s*(t-.62)*.088*sign+r,t,.015),seq(.417,.871,5),[0,.0026],s>0)
    for t in (.455,.649,.824):
        pipe("Piano",[rearPanel(x,t,.029) for x in seq(s*.308,s*.864,24)],.008)
    # Side seals give the intake mesh a precise, shadowed internal boundary
    for x in (.292,.859):
        pipe("Piano",[rearPanel(s*x,t,.022) for t in seq(.334,.924,12)],.009)
    # Two-level running light with internal stepped elements, black blade and red lens.
    def strip(m,A,knots,d0,d1,t=6):
        def line(x,r):
            top,base=spline(knots,abs(x))
            return rear(s*x,lerp(top,base,r),lerp(d0,d1,r))
        patch(m,line,A,seq(0,1,t),s>0)
    lens=[(0,.783,.752),(.245,.783,.745),(.481,.792,.709),(.737,.829,.709),(.825,.833,.705),(.887,.806,.74),(.921,.743,.737)]
    strip("Lens",seq(0,.921,39),lens,.022,.039)
    led=[(0,.776,.766),(.293,.777,.767),(.503,.782,.768),(.739,.814,.794),(.823,.82,.796),(.885,.786,.759),(.921,.743,.74)]
    strip("Tail",seq(0,.921,42),led,.04,.047,4)
    # Short luminous tapered fins, individually recessed in a second lens.
    for i in range(9):
        x0=.445+i*.043
        patch("Brake",lambda u,r:rear(s*(x0+.034*u+.039*r),.714+.042*u+.008*r+.017*i/9,.052),[0,1],[0,1],s<0)
        patch("Tail",lambda u,r:rear(s*(x0+.034*u+.016*r),.713+.041*u+.004*r+.017*i/9,.054),[0,1],[0,1],s<0)
    # Pressed extraction slit pointing into the corners of the tail
    pipe("Carbon",[rear(s*x,h,.061) for x,h in path([(.351,.698),(.54,.683),(.785,.681),(.886,.712),(.92,.737)],4)],.011)
    # Carbon trailing edge and profile of the upturned spoiler
    def lip(x,t):
        return skin(s,2.3,5.88*x)+vec(0,(t*.202-.126)*(1-x**6),.002+.049*t*(1-x**3))
    patch("Carbon",lip,seq(0,1,28),[0,.85,1],s>0)
    patch("Piano",lambda x,r:lip(x,1)-vec(0,r*.09,r*.04),seq(0,1,28),[0,1],s<0)
    pipe("Piano",[lip(x,1) for x in seq(0,1,25)],.009)
    # Rear wheel reflector
    pipe("Lens",[rear(s*x,h,.015) for x,h in path([(.821,.412),(.868,.435),(.901,.464)])],.012)
    pipe("Brake",[rear(s*x,h,.024) for x,h in path([(.826,.415),(.868,.435),(.901,.464)])],.0045)
    # Rear wheel heat extraction
    def fender(z,r):
        t=lerp(10.5,14.9,r)
        return skin(s,z,t,.005)
    patch("Shadow",fender,seq(1.88,1.992,6),seq(0,1,16),s<0)
    for z in (1.901,1.942,1.985):
        pipe("Carbon",[fender(z,r) for r in seq(.017,.983,8)],.009)

# Diffuser moulding: an upturned carbon tray with eight true aerodynamic strakes.
def val(x,r,d=.014):
    y=spline([(0,.556),(.273,.547),(.367,.481),(.48,.471),(.633,.484),(.79,.459),(.844,.339),(.93,.225)],abs(x))[0]
    return rear(x,lerp(y,.133+.021*(abs(x)/.93)**4,r),d+r*.027)
patch("Carbon",val,seq(-.93,.93,68),seq(0,1,18),True)
pipe("Piano",[val(x,0,.024) for x in seq(-.911,.911,64)],.011)
pipe("Piano",[val(x,1,.025) for x in seq(-.93,.93,52)],.014)
for s in (-1,1):
    for x in (.089,.246,.426,.817):
        p=val(x*s,1,.047 if x<.766 else .024)
        high=.287 if x<.8 else .213
        pts=[vec(x*s,1.82,.123),p+vec(0,.025,-.019),p+vec(0,.059,.019),p+vec(0,.157 if x<.8 else .046,high-.135),p+vec(0,-.143,high-.117)]
        fin("Piano",pts,vec(s*.013,0,0))
    # Sunken exhaust sockets and the heat-shield brow
    def shield(r,a):
        x=.633+(.184*r)*copysign(abs(cos(a))**.76,cos(a))
        y=.354+(.118*r)*copysign(abs(sin(a))**.76,sin(a))
        return rear(s*x,y,.054+.018*r)
    patch("Shadow",shield,[0,.35,.655,.942,1],seq(0,TAU,40)[:-1],s<0,ring=True)
    pipe("Piano",[shield(1,a) for a in seq(0,TAU,32)],.012)
    pipe("Mesh",[shield(.988,a) for a in seq(0,pi,18)],.005)
    # Exhaust tips: shadowed interior and concentric rolled metal rim
    for x in (.561,.716):
        c=rear(x*s,.352,.063)
        def exhaust(v,a):
            r,depth=v
            return c+vec(r*cos(a),depth+.436*r*sin(a)-s*.185*r*cos(a),r*sin(a))
        def tube(m,sections):
            patch(m,exhaust,sections,seq(0,TAU,28)[:-1],False,True,True)
        tube("Shadow",[(0,.026),(.06,.026),(.06,.055)])
        tube("Piano",[(.087,-.096),(.085,.025),(.081,.047)])
        tube("Alloy",[(.08,.016),(.076,.056),(.072,.06)])
        tube("Steel",[(.072,.06),(.065,.06),(.061,.052)])
    # Upturned diffuser plane and central vent
    def diffuser(x,r):
        y0=.273+.041*smooth(.23,.382,x)-.076*smooth(.436,.812,x)
        return rear(x*s,lerp(y0,.139,r),.069+.035*r)
    patch("Shadow",diffuser,seq(0,.751,32),seq(0,1,7),s>0)
    pipe("Piano",[diffuser(x,0) for x in seq(0,.757,26)],.011)
    pipe("Piano",[diffuser(x,1) for x in seq(0,.751,23)],.013)
    for h in (.297,.316,.335):
        pipe("Piano",[rear(x*s,h,.069) for x in seq(0,.31,12)],.006,5)
# Typeface for rear script & plate; local grid 4 x 6
alphabet={
'A':[[(0,0),(1.84,6),(2.16,6),(4,0)],[(.68,1.72),(3.32,1.72)]],
'P':[[(0,0),(0,6),(3.45,6),(4,5.42),(4,3.47),(3.46,2.92),(0,2.92)]],
'E':[[(4,0),(0,0),(0,6),(4,6)],[(0,3),(3.27,3)]],
'X':[[(0,0),(4,6)],[(0,6),(4,0)]],
'V':[[(0,6),(2,0),(4,6)]],
'L':[[(0,6),(0,0),(4,0)]],
'S':[[(4,6),(0,6),(0,3),(4,3),(4,0),(0,0)]],
'7':[[(0,6),(4,6),(1,0)]],
'0':[[(.4,0),(0,.4),(0,5.6),(.4,6),(3.6,6),(4,5.6),(4,.4),(3.6,0),(.4,0)]],
' ':[]
}
def text(m,word,anchor,w,h,spacing,stroke,slope=0):
    for i,k in enumerate(word):
        for line in alphabet[k]:
            poly=[anchor+vec((i-.5*(len(word)-1))*spacing+w*(x-2)/4+slope*(y-3)/6,0,h*(y-3)/6) for x,y in line]
            pipe(m,poly,stroke,6)
            for p in poly:
                orb(m,p,(stroke,stroke,stroke),5,3)
text("Badge","VELA",rear(0,.671,.034),.045,.037,.104,.0049,.011)
def plate(m,c,w,h,r):
    pts=[]
    for x,z,start in [(1,1,0),(-1,1,pi/2),(-1,-1,pi),(1,-1,1.5*pi)]:
        pts.extend(c+vec((w*.5-r)*x+r*cos(a),0,(h*.5-r)*z+r*sin(a)) for a in seq(start,start+.5*pi,4))
    fin(m,pts,vec(0,-.008,0))
pc=rear(0,.439,.042)
plate("Piano",pc,.537,.153,.021)
plate("Steel",pc+vec(0,.004,0),.50,.122,.014)
plate("Seal",pc+vec(0,.008,0),.490,.113,.012)
plate("Amber",pc+vec(-.222,.011,0),.024,.096,.003)
text("Badge","APEX 07",pc+vec(.013,.018,0),.043,.066,.061,.0056,.013)
for s in (-1,1):orb("Alloy",pc+vec(s*.231,.013,.031),(.005,.006,.005),6,4)
# Front wings, brake inlets and headlamp nacelles
for s in (-1,1):
    def fog(x,r):
        a,b=spline([(0,.408,.164),(.31,.42,.164),(.498,.499,.169),(.617,.474,.18),(.825,.517,.242),(.89,.469,.33),(.917,.416,.413)],x)
        return nose(s*x,lerp(a,b,r),.008)
    patch("Shadow",fog,seq(0,.917,42),seq(0,1,16),s<0)
    for r in (0,1):pipe("Carbon",[fog(x,r) for x in seq(0,.917,35)],.012)
    for x in seq(.036,.412,8): pipe("Mesh",[fog(x,r) for r in seq(.09,.92,9)],.004)
    for r in (.22,.44,.66,.8):
        pipe("Carbon",[fog(x,r) for x in seq(.525,.875,14)],.013)
    pipe("Paint",[fog(.43+.155*r,r) for r in seq(-.05,1.055,15)],.029)
    def splitter(x,r):
        return nose(x*s,.142+.065*smooth(.541,.926,x),r*.079)
    patch("Carbon",splitter,seq(0,.916,23),[0,1],s<0)
    pipe("Piano",[splitter(x,1) for x in seq(0,.916,24)],.018)
    def lamp(x,r,lift=.01):
        a,b=spline([(2.779,-2.193,-2.195),(3.48,-2.246,-2.163),(4.796,-2.252,-2.105),(5.844,-2.22,-2.009),(6.5,-2.146,-1.938),(6.794,-2.011,-1.918),(6.905,-1.898,-1.893)],x)
        return skin(s,lerp(a,b,r),x,lift)
    patch("Piano",lamp,seq(2.779,6.905,33),seq(0,1,8),s>0)
    for r in (0,1):
        pipe("Seal",[lamp(x,r,.009) for x in seq(2.78,6.905,30)],.007)
    pipe("Head",[lamp(x,.133,.017) for x in seq(3.02,6.769,31)],.01)
    pipe("Head",[lamp(x,.807,.018) for x in seq(4.92,6.712,11)],.008)
    for t in (4.259,4.846,5.425):
        pipe("Steel",[lamp(t,r,.012) for r in (.33,.733)],.014,9)
        pipe("Head",[lamp(t,r,.013) for r in (.32,.705)],.012,9)
    pipe("Amber",[lamp(6.732,r,.017) for r in (.33,.804)],.005)
    # Hood air extractors
    def slot(z,r,d=.006):
        t=2.587-((z+1.66)*.67)
        return skin(s,z,t+(r-.5)*(.4+.273*sin((z+1.637)*5.49)),d)
    patch("Carbon",slot,seq(-1.65,-1.133,21),[0,.5,1],s<0)
    for z in seq(-1.601,-1.206,6):
        pipe("Mesh",[slot(z,r,.011) for r in (.056,.948)],.009)
    pipe("Steel",[skin(s,-2.19,0,.013),skin(s,-2.124,.126,.014)],.008)

# Forged split-spoke wheels, cross-drilled ceramic discs, yellow fixed monobloc
# calipers, machined spoke facets and machined rolled alloy lips.
for s,side in [(-1,"L"),(1,"R")]:
    for axle,z0,w0,offset in [("F",-1.35,.131,.851),("R",1.35,.154,.861)]:
        name=axle+side; group="Wheel"+name;set_group(group)
        centers[group]=vec(s*offset,z0,.358)
        def wheel(x,r,a): return vec(s*x,r*sin(a),r*cos(a))
        def lathe(m,L,N=48):
            patch(m,lambda v,a:wheel(v[0],v[1],a),L,seq(0,TAU,N)[:-1],s>0,True,True)
        W=w0
        profile=[(-W,.281),(-W-.003,.306),(-W,.335),(-W+.012,.351),(-W+.027,.357),(-W+.036,.358)]
        # Four high-speed longitudinal channels
        for r in (-.068,-.021,.021,.068):
            profile.extend([(r-.007,.358),(r-.005,.35),(r+.005,.35),(r+.007,.358)])
        profile.extend([(W-.028,.358),(W-.012,.35),(W,.333),(W+.002,.315),(W,.299),(W-.003,.281)])
        lathe("Tire",profile,56)
        for a in seq(0,TAU,40)[:-1]:
            # Siped shoulders, molded lettering relief and center block grooves
            for b in (-1,1):
                patch("Seal",lambda k,q:wheel(b*lerp(.077,W-.008,k),lerp(.3586,.3494,k),a+b*(q+k*.064)),[0,.42,.78,1],[0,.014],s>0)
        lathe("Seal",[(W+.001,.324),(W+.0036,.32),(W+.0031,.313),(W+.001,.311)],56)
        lathe("Piano",[(-W*.8,.283),(W-.003,.286),(W+.005,.28),(W+.003,.268),(W-.008,.259),(-W*.82,.259)],56)
        lathe("Alloy",[(W+.004,.28),(W+.008,.276),(W+.007,.266),(W+.003,.265)],56)
        lathe("Steel",[(W+.006,.281),(W+.007,.279)],56)
        lathe("Carbon",[(-W,.257),(-W,0)],36)
        lathe("Ceramic",[(W-.092,.208),(W-.071,.214),(W-.066,.208),(W-.066,.082),(W-.080,.074)],42)
        lathe("Carbon",[(W-.062,.093),(W-.052,.083),(W-.036,.069),(W-.035,.012)],24)
        for a in seq(0,TAU,23)[:-1]:
            for k in range(3):
                p=wheel(W-.065,.19-.018*k,a-.046*k)
                mesh("Carbon",[p+vec(0,.005*cos(u),.005*sin(u)) for u in seq(0,TAU,5)[:-1]],[(0,1,2,3,4)],s>0)
        for i in range(5):
            a=i*TAU/5
            for b in (-1,1):
                bar=[(W+.001,.047,.22,.249),(W+.005,.096,.136,.14),
                     (W+.013,.155,.105,.08),(W+.013,.231,.236,.055),(W+.002,.279,.315,.085)]
                def ray(v,k):
                    x,r,theta,w=v
                    return wheel(x-.016*abs(k)**2,r,a+b*(theta+k*w))
                patch("Piano",ray,bar,[-1.15,-1,-.35,.35,1,1.15],s*b>0)
                patch("Alloy",lambda v,t:ray(v,t)+vec(s*.0012,0,0),bar,[-.9,-.41,.24],s*b>0)
                patch("Steel",lambda v,t:ray(v,t)+vec(s*.0019,0,0),bar,[-.93,-.76],s*b>0)
                for k in (-1.15,1.15):
                    edge=[ray(v,k) for v in bar]
                    grid("Carbon",[edge,[p+vec(-s*.031,0,0) for p in edge]],s*b*k>0)
            p=wheel(W+.006,.048,a)
            orb("Piano",p,(.01,.011,.011),7,4)
            orb("Steel",p+vec(s*.006,0,0),(.008,.007,.007),6,3)
        lathe("Alloy",[(W-.025,.063),(W+.006,.059),(W+.008,.029),(W+.006,.018)],24)
        lathe("Piano",[(W+.009,.029),(W+.012,.026),(W+.012,0)],24)
        pipe("Caliper",[wheel(W+.014,.019,a) for a in (-.709,pi,.709)],.003,5)
        group="Steer"+name if axle=="F" else "Vela";set_group(group)
        c=vec(s*offset,z0,.358);centers[group]=c if group!="Vela" else V((0,0,0))
        start=1.47 if axle=="F" else -1.47
        def brake(v,a):return c-centers[group]+wheel(*v,a)
        patch("Caliper",brake,[(W-.113,.24),(W-.062,.241),(W-.042,.225),(W-.041,.158),(W-.052,.136),(W-.108,.142)],seq(start-.412,start+.412,9),s>0)
        for a in (start-.34,start+.34):
            pipe("Caliper",[brake((W-.078,r),a) for r in (.17,.208)],.034,7)
        pipe("Piano",[brake((W-.039,.198),a) for a in seq(start-.237,start+.237,6)],.008,6)
write_asset("vela.glb","VelaS.blend")

