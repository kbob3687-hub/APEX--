"""Assess sky and reflected environment with the same station and lens."""
from coast_run import Run
def options(p):p.add_argument('--time',action='store_true')
with Run('逐时天空与环境光',options) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.wait(520)
    for name,road,s,view,h,rain,a in [
        ('rise',0,258,4,6.09,0,-.846),('morning',0,269,4,8.18,0,-.72),
        ('cumulus',3,708,4,13.23,0,2.45),('high',3,187,5,15.4,0,0),
        ('half',0,391,4,16.48,0,.392),('ember',0,391,4,17.79,0,.392),
        ('set',0,391,4,18,0,.392),('storm',0,391,4,15.78,1,.392),
        ('twilight',0,391,4,18.39,0,.392),('moon',0,391,4,21,0,.392)]:
        r.js('([road,s,v,h,rain,a])=>{apex.climate(h,rain);apex.nav(road,s,v,2.21,1,a,1.085,6.48,54)}',[road,s,view,h,rain,a])
        r.shot(name,1310)
        if r.a.time and name in ('cumulus','high','storm'):r.time(name,4360)
    assert not r.errors
