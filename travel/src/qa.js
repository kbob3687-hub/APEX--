import {lens} from './world.js'
import {rad,point} from './region.js'
import {itinerary} from './navigation.js'
import {neutral} from './drive.js'
export function inspector(ctx){
  const {map,car,trav,state,renderer}=ctx
  const gl=renderer.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info')
  let site=map.places[0]
  const find=id=>map.places.find(p=>p.id===id)
  const api={
    ctx,renderer:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
    status:ctx.status,sites:map.places.map(p=>p.id),
    set(opts={}){
      if(opts.place){
        site=find(opts.place)
        if(!site)throw Error('Unknown site')
        ctx.snap(site,opts.dir)
      }
      if(opts.edge!==undefined){
        const r=map.edges[opts.edge],p=r.sample(opts.s,opts.side??-r.lane*(opts.dir||1),opts.dir||1)
        trav.teleport(p.x,p.z,p.heading,r.i)
      }
      if(opts.lot){
        const l=site.lot,p=point(l.p,opts.u||0,(opts.v??l.depth-5)*l.sign)
        trav.teleport(p.x,p.z,(opts.hdg??site.lens)*rad,site.edge)
      }
      if(opts.time!==undefined)trav.seconds=opts.time
      if(opts.hdg!==undefined)trav.drive.yaw=trav.drive.course=opts.hdg*rad
      if(opts.paint!==undefined)car.paint(opts.paint)
      if(opts.car!==undefined)trav.drive.model=opts.car
      for(const k of ['mode','weather','hour','back','mirror','zoom','lights'])if(k in opts)state[k]=opts[k]
      if(opts.lens||opts.orbit){
        state.mode=4
        state.orbit={...lens(site),scenic:!!opts.lens,...(opts.lens||opts.orbit)}
        for(const k of ['yaw','pitch'])if(opts.lens?.[k]!==undefined)state.orbit[k]=opts.lens[k]*rad
      }
      car.cut()
      ctx.draw(0,true)
      return ctx.status()
    },
    navigate(a,b,fast=false){
      const src=find(a),goal=find(b),path=itinerary(map,src,goal,fast)
      ctx.snap(src,path.order[0].dir)
      trav.goto(goal,fast)
      const error=trav.engage()
      ctx.draw(0,true)
      return {error,...ctx.status()}
    },
    advance(ticks=1,frames=1,controls=neutral){
      for(let j=0;j<frames;j++){
        for(let i=0;i<ticks;i++)trav.tick(1/120,{...neutral,...controls})
        ctx.draw(ticks/120)
      }
      return ctx.status()
    },
    capture(){
      ctx.draw(0)
      return renderer.domElement.toDataURL('image/png').split(',')[1]
    },
    async settle(n=4){
      for(let i=0;i<n;i++){
        ctx.draw(0)
        await new Promise(r=>requestAnimationFrame(r))
      }
      return ctx.status()
    }
  }
  window.fuji=api
}
