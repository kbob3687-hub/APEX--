"""Counterbalance startup, switching, and thermal bias when costing the steering rig."""
from coast_run import Run
import statistics

with Run('Steering animation budget') as r:
    r.k.press('Enter')
    r.js('apex.density(0)')
    r.pose(0,27,5,2.2,17.82,settle=3100)
    status=True
    result={'on':[],'off':[]}
    for j,on in enumerate([False,True,True,False,True,False,False,True]):
        if status!=on:
            r.k.press('k')
            status=on
        r.wait(860)
        assert r.js('apex.vehicle().gloves')==on
        label='on' if on else 'off'
        result[label].append(r.time(label+str(j),3300)['fps'])
    for label,rows in result.items():print(label,statistics.median(rows))
