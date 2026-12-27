// Each driver station shares an LCD aperture, tell-tales, turn arrows and
// refresh budget. Draw only simulated values. Angles use the wheel/tyre model
// in radians, sign positive to the right. North matches the chart's -Z axis.
const {PI,sin,cos,round,abs,min,max}=Math
const rad=180/PI
const points=['N','NE','E','SE','S','SW','W','NW']
const digit=n=>('0'+n).slice(-2)
const orange='#ffb955',ice='#7be2ea',white='#f6f7eb',muted='#aab7ba',alert='#ff5833'
export function telemetry(d,sys,p){
  if(d.model===1)return round(rad*d.slipAngle)
  if(d.model===2)return Math.floor(sys.hour*60)%1440
  if(d.model!==3)return 0
  const h=((round(rad*(p.heading+d.yaw))%360)+360)%360
  const slope=p.grade*cos(d.yaw)+p.bank*sin(d.yaw)
  return h+360*round(100*slope)
}

export function driverDials(g,d,red,reading) {
  const gear=d.gear<0?'R':String(d.gear)
  const drive=d.gear<0?'':d.manual?'M':'D'
  const speed=String(round(abs(d.speed)*3.6))
  const rpm=min(1,d.rpm/d.spec.redline)
  const gearColor=d.shifting>0?alert:white
  const energy=d.boosting?white:ice
  const nitro=d.nitro
  const text=(v,x,y,size,colour=white,weight=700,font='Arial',limit=600)=>{
    g.font=weight+' '+size+'px '+font+', sans-serif'
    g.textAlign='center'
    g.fillStyle=colour
    g.fillText(v,x,y,limit)
  }
  const mark=(t,x,y,w,h)=>{
    g.fillStyle=t
    g.fillRect(x,y,w,h)
  }
  const line=(colour,x,y,u,v,w=3)=>{
    g.strokeStyle=colour;g.lineWidth=w
    g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
  }
  g.save()
  if(d.model===1){
    // Kite R. A climbing shift rail and a signed slip readout; keep
    // three digits clear at full speed and leave the lamp windows open.
    for(let j=0;j<46;j++){
      const t=j/45, x=133+11.1*j,y=85-39*min(1,t*2.76)
      const shade=t>=.86?alert:t>.72?orange:'#ffecd0'
      g.globalAlpha=rpm>=t?1:.213
      line(shade,x,y,x+5,y-25,8)
    }
    g.globalAlpha=1
    for(let i=1;i<=7;i++){
      const t=i*1000/d.spec.redline
      text(i,133+t*499,115-39*min(1,t*2.76),26,t>.86?alert:muted)
    }
    text(drive,165,152,36,muted,700)
    text(gear,223,188,104,d.shifting>0?alert:orange,800)
    text(speed,389,182,128,white,900,'Arial',198)
    text('km/h',554,137,37,muted,700)
    text(d.boosting?'BOOST':'N₂O',548,175,28,energy)
    mark('#263643',494,186,107,11)
    mark(energy,494,186,nitro*107,11)
    const lit=abs(reading)>=8
    const pos=405+max(-30,min(30,reading))*2.43
    text('SLIP',213,226,27,lit?orange:muted)
    text((reading>0?'+':'')+reading+'°',293,226,35,lit?orange:white)
    mark('#344252',328,208,154,9)
    mark(orange,min(pos,405),208,abs(405-pos),9)
    mark('#cfdde1',403,204,4,16)
    mark(lit?orange:white,pos-4,202,8,21)
  }else if(d.model===2){
    // Aster GT. Two analogue sweeps flank the speedometer. The small
    // running clock follows the world's time without a separate wall timer.
    const nacre='#ebd6b9',pale='#a1d7e1'
    function sweep(x,value,left){
      const start=.73*PI,end=2.27*PI,at=start+value*(end-start)
      const colour=left?(red?alert:nacre):pale
      const y=132,R=66
      function arc(r,w,c,a,b){
        g.strokeStyle=c;g.lineWidth=w
        g.beginPath();g.arc(x,y,r,a,b);g.stroke()
      }
      arc(R,6,'#4c5e71',start,end)
      arc(R,8,colour,start,at)
      if(left)arc(R+7,4,'#b24931',start+.842*(end-start),end)
      for(let i=0;i<=24;i++){
        const a=start+i*(end-start)/24,c=cos(a),s=sin(a)
        const r=R-(i%3===0?16:10)
        line(i%3?'#818b93':white,x+c*(R-6),y+s*(R-6),x+c*r,y+s*r,i%3?1.72:3)
      }
      line(white,x+cos(at)*(R-17),y+sin(at)*(R-17),x+cos(at)*(R+6),y+sin(at)*(R+6),4.7)
    }
    sweep(222,rpm,true)
    sweep(545,nitro,false)
    text(drive+gear,222,149,52,gearColor,600)
    text('RPM',222,201,27,nacre)
    text(String(round(100*nitro)),545,149,49,white,600)
    text(d.boosting?'BOOST':'N₂O',545,201,27,pale)
    text(speed,384,157,102,white,600,'Arial',166)
    text(digit(Math.floor(reading/60))+':'+digit(reading%60),384,56,33,nacre,500)
    text('km/h',384,200,34,muted,500)
    for(const x of [-1,1])line('#8b7f6f',384+56*x,46,384+101*x,46,2)
  }else{
    // Terra X. Percentage grade is measured along the car, not always
    // along the reference spline (e.g. turning onto the car-park ramp).
    const h=(reading%360+360)%360,grade=round((reading-h)/360)
    const compass=points[round(h/45)%8]
    const lime='#e6b46c',sand='#faf4e9'
    text(compass+'  '+('00'+h).slice(-3)+'°',317,50,34,sand,700)
    text((grade>0?'+':'')+grade+'%',489,50,35,lime)
    line(lime,415,50,438,33,4)
    line(lime,415,50,438,50,4)
    line(lime,438,33,438,50,4)
    for(let i=0;i<22;i++){
      const on=rpm*22>i
      mark(on?(i>=18?alert:lime):'#38444a',178,181-5.75*i,i%4===0?42:34,4.3)
    }
    text(drive,239,97,33,muted)
    text(gear,264,177,92,gearColor,900)
    text(speed,411,171,132,sand,900,'Arial',201)
    text('km/h',564,156,34,muted)
    text('RPM',199,218,25,lime)
    text(d.boosting?'BOOST':'N₂O',545,218,29,energy)
    for(let i=0;i<22;i++)mark(i/22<nitro?energy:'#38444a',251+11.11*i,201,9,12)
  }
  g.restore()
}
