
  // Local probe runs only in an isolated test build outside outputs.
  if(qa) {
  window.galleryEvents = []; const seen = new Set(), gl = renderer.getContext(), log = []
  window.traceCosts = log
  const drawCall = renderer.renderBufferDirect
  let drawName='', ctr=0, last=0
  const logEvent=(label,ms,...args)=>{
    if(drive.s<2280||drive.s>2380)return
    log.push([+drive.s.toFixed(2),label,+ms.toFixed(2),drawName,...args])
  }
  for(const name of ['getProgramParameter','getShaderParameter','compileShader','linkProgram','texImage2D','texSubImage2D','generateMipmap','bufferData','bufferSubData']){
    const call=gl[name]
    gl[name]=function(...args){
      if(drive.s<2280||drive.s>2380)return call.apply(this,args)
      const t=performance.now(),r=call.apply(this,args),ms=performance.now()-t
      if(ms>1||!['getProgramParameter','getShaderParameter','bufferSubData'].includes(name))logEvent(name,ms,args[1]?.byteLength || args[2]?.byteLength || 0)
      return r
    }
  }
  renderer.renderBufferDirect=function(cam,scene,geometry,mat,object,group){
    if(mat.name==='Cycles gallery | permanent luminaires' && window.galleryEvents.length<16)
      window.galleryEvents.push({s:drive.s,visible:object.frustumCulled,camera:cam.parent===scene,rt:!!renderer.getRenderTarget(),boot:!window.apex})
    const key=geometry.id+' '+mat.id+' '+(renderer.getRenderTarget()?'RT':'Main')
    const old=seen.has(key)
    if(!old)seen.add(key)
    if(drive.s<2280||drive.s>2380)return drawCall.apply(this,arguments)
    if(drive.s!==last) {
      if(drive.s>2325&&drive.s<2340)logEvent('frame',0,ctr,renderer.info.programs.length)
      last=drive.s;ctr=0
    }
    const triangles=(group?.count ?? (geometry.index?.count||geometry.attributes.position.count))/3 * (object.count??1)
    drawName=(object.name||object.parent?.name||'object')+' | '+mat.name+' '+mat.type+' '+key
    const t=performance.now()
    const result=drawCall.apply(this,arguments)
    const ms=performance.now()-t
    if(!old||ms>.85||(!renderer.getRenderTarget()&&triangles>=12000&&drive.s>2331&&drive.s<2335))
      logEvent(old?'draw':'FIRST',ms,triangles,object.count||1,mat.map?.image?.width||0,geometry.attributes.position.count,object.parent?.id,object.position.toArray().map(x=>+x.toFixed(2)))
    if(!renderer.getRenderTarget())ctr+=triangles
    return result
  }
  }
