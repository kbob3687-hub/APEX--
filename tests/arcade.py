"""The main H1/D4 shopping waterfront, without passing traffic."""
from coast_run import Run
def opts(p):
    p.add_argument('--time',action='store_true')
with Run('滨海廊街',opts) as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    def picture(tag,road,s,h,rain,view,x=2.21):
        r.pose(road,s,view,x,h,rain,settle=1170)
        r.shot(tag)
        if r.a.time and tag in ['belvedere','store','shore']:r.time(tag,4580)
    picture('belvedere',4,177,20.65,1,0)
    picture('store',4,177,14.3,0,5)
    picture('sails',4,240,17.83,0,5)
    picture('avenue',4,339,19.7,0,0)
    picture('shore',1,398,15.27,0,0)
    picture('night',1,714,21.7,1,5)
    picture('south',1,1037,17.7,0,5)
    picture('porch',4,190,17.83,0,5)
    r.k.down(']')
    r.shot('front',1030)
    r.k.up(']')
    assert not r.errors
