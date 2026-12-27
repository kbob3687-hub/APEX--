import {canvas} from './graphics.js'
// Authored fictional businesses, no commercial logos or baked-in photographs.
// Eight columns share one texture across the whole trip. Glyphs are drawn on
// the local OS, with stroke width and spacing set for narrow shop fascia.
const letters=' "Yu Gothic","Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Microsoft YaHei",sans-serif'
const shops=[
 ['花野写真館','HANANO PHOTO','#273837','#e5ddd0'],['甲斐茶舗','KAI • GREEN TEA','#345d51','#eee6c9'],
 ['富士見薬局','くすり • 薬','#e5e5d6','#325a57'],['湖畔食堂','定食   うどん','#842929','#f4e3bd'],
 ['吉田織物','YOSHIDA TEXTILE','#f3e9dc','#383d59'],['髙橋時計店','TAKAHASHI','#2f4a6a','#e5dcbd'],
 ['山梨堂','文具   書籍','#e6d2ad','#563020'],['喫茶こもれび','COFFEE & CAKE','#674b36','#f8d7a3'],
 ['ふもと交通','TAXI','#18456d','#dbecf7'],['丸久呉服店','まるきゅう','#eadabc','#704228'],
 ['白樺理髪店','BARBER','#285f76','#f7efda'],['御菓子処 やまなみ','山梨名物','#523831','#f5dba9'],
 ['北口酒店','地酒   ワイン','#e4dcc1','#2d3d3f'],['吉田工芸','手仕事の店','#496251','#f5f1dc'],
 ['青空クリーニング','CLEANING','#e4e4d9','#215b92'],['手打ち そば','富士の湧水','#30343c','#e2c69d']]
export function streetAtlas(q){
  const size=[1536,2048,3072,4096][q]
  return canvas(size,size,(c,w)=>{
    const scale=w/8/256
    c.scale(scale,scale)
    const rect=(x,y,w,h,ink)=>{c.fillStyle=ink;c.fillRect(x,y,w,h)}
    const disc=(x,y,r,ink)=>{c.fillStyle=ink;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
    const label=(s,x,y,w,h,ink,weight=850,font=letters)=>{
      if(!s)return
      c.font=weight+' 70px '+font
      const f=w/c.measureText(s).width
      c.save();c.translate(x,y)
      c.scale(f,h/70)
      c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle'
      c.fillText(s,0,2);c.restore()
    }
    const cell=(i,ink,fn)=>{
      c.save();c.translate(i%8*256,(i>>3)*256)
      c.beginPath();c.rect(0,0,256,256);c.clip()
      rect(0,0,256,256,ink);fn?.();c.restore()
    }
    cell(0,'#ffffff')
    cell(1,'#23322e',()=>{
      for(const [i,v] of Array.from('富士山').entries())label(v,128,44+i*79,152,72,'#ebc576',700,'serif')
    })
    cell(2,'#f1ebe1',()=>{
      rect(14,6,228,108,'#347c58');label('電力',128,62,186,66,'#faf9e9')
      label('山-15',128,166,198,59,'#2b3b3c');label('甲 045',128,221,176,28,'#363945')
    })
    cell(3,'#f5f0e6',()=>{
      label('ほんちょう',128,80,227,104,'#20252b')
      label('２丁目商店街',128,183,182,64,'#ac4536')
    })
    const drinks=['#499da2','#ba3a31','#e2c755','#377453','#77563c','#2e608a','#c4d2d3','#d66832']
    cell(4,'#b8c9bf',()=>{
      for(let i=0;i<3;i++){
        rect(0,i*84+2,258,61,'#82958c')
        for(let j=0;j<11;j++){
          const x=4+j*22.8,y=i*84+9
          const a=drinks[(i*3+j*5)%8]
          rect(x+1,y,15,49,'#d6d8cd');rect(x+5,y-4,7,7,a)
          rect(x,y+4,17,44,a);rect(x+2,y+4,3,42,'#ffffff54')
          rect(x,y+23,17,10,'#ffffffa1')
          rect(x+2,y+57,13,7,'#faf3d9');rect(x+4,y+73,11,4,j<7?'#5abde2':'#e55526')
        }
        rect(0,i*84,256,4,'#d8ffff')
      }
    })
    cell(5,'#c33124',()=>{label('みずの森',128,95,227,97,'#fff4de');label('FUJI SPRING',128,183,183,42,'#f0ca7d')})
    cell(6,'#b52a24',()=>{for(const [i,v]of Array.from('富士の水').entries())label(v,128,42+57*i,138,52,'#f5ecdb',700)})
    cell(7,'#1c1b1a',()=>{label('踏切注意',128,130,235,136,'#f4b846')})
    cell(8,'#ffbf27',()=>{label('非常ボタン',128,125,245,145,'#ad2019')})
    cell(9,'#473c32',()=>{label('山中湖明神山 パノラマ台',128,85,232,94,'#fbefdf');label('YAMANAKAKO   •   PANORAMA DAI',128,185,224,33,'#d5c09c')})
    cell(10,'#f1f4ef',()=>{label('富士吉田',128,95,179,114,'#325178');label('Fujiyoshida',128,190,149,47,'#354255')})
    for(let i=0;i<shops.length;i++){
      const [name,sub,bg,fg]=shops[i]
      cell(16+i,bg,()=>{
        if(!(i%4))disc(21,124,14,fg)
        label(name,i%4?112:128,126,i%4?188:163,148,fg)
        label(sub,222,129,47,56,fg,600)
        rect(6,223,244,5,fg)
      })
    }
    cell(32,'#42515a',()=>{
      const a=c.createLinearGradient(0,0,0,256)
      a.addColorStop(0,'#1b252c');a.addColorStop(.5,'#687881');a.addColorStop(1,'#2c3a3f')
      c.fillStyle=a;c.fillRect(0,0,256,256)
      for(let i=0;i<62;i++)rect(i*4,12,2,153,i%3?'#d5d8c336':'#c9bca51c')
      rect(126,4,3,250,'#263031')
    })
    cell(33,'#61513c',()=>{
      for(let x=0;x<9;x++)for(let y=0;y<7;y++)rect(x*28+3,y*37+3,25,33,(x+y)%3?'#a59478':'#9e907a')
    })
    cell(34,'#abaea7',()=>{
      disc(97,128,83,'#47504e')
      for(let j=0;j<11;j++){
        c.lineWidth=3;c.beginPath();c.arc(97,128,5+j*7,0,7);c.strokeStyle='#c5c6bb';c.stroke()
      }
      rect(194,44,53,14,'#426a79')
    })
    const interior=(ix)=>{
      const bg=c.createLinearGradient(0,0,0,256)
      bg.addColorStop(0,'#29343a');bg.addColorStop(.43,'#4a5a5c');bg.addColorStop(1,'#302b24')
      c.fillStyle=bg;c.fillRect(0,0,256,256)
      for(let i=0;i<4;i++)rect(20+59*i,26,38,3,'#fff1cb')
      if(ix===2){
        for(let x of [40,128,219])rect(x,2,5,253,'#435656')
        for(let h of [126,138])rect(2,h,252,4,'#ec9b41')
        label('いらっしゃいませ',128,104,132,16,'#ffffff')
        return
      }
      for(let i=0;i<3;i++){
        rect(0,164+28*i,258,3,'#9c9e91')
        for(let j=0;j<21;j++)rect(6+12*j,148+i*28,9,16,drinks[(j*3+i*5+ix)%8])
      }
      for(let i=0;i<3;i++){
        const x=5+((i*57+ix*38)%196)
        rect(x,68,43,62,'#e5debc');rect(x+3,71,37,27,i%2?'#a73625':'#296992')
        disc(x+20,114,9,'#ca994a')
      }
      rect(0,50,256,5,'#253136')
    }
    cell(35,'#283335',()=>interior(0))
    cell(36,'#c4956d',()=>{for(let j=0;j<26;j++)rect(j*10,0,5,256,'#6c392b')})
    cell(37,'#693433',()=>{disc(128,115,83,'#d6bd94');label('山',128,119,120,103,'#603431')})
    cell(38,'#f8e4c2',()=>{for(let j=0;j<4;j++)label('吉田商店'[j],128,39+59*j,174,53,'#652e23')})
    cell(39,'#d9d2ba',()=>{rect(7,9,242,75,'#7a2f24');label('本日',128,45,121,45,'#fff');label('おすすめ',129,151,215,44,'#161d20');label('700 円',128,213,156,46,'#943b2c')})
    cell(40,'#342a24',()=>{
      for(let i=0;i<16;i++)rect(i*16+3,12,11,178,'#9c937d')
      rect(122,0,12,256,'#31221c')
    })
    for(let i=1;i<4;i++)cell(40+i,'#243340',()=>interior(i))
    cell(44,'#e8eadd',()=>{
      rect(0,14,256,35,'#167270');rect(0,207,256,17,'#e28d2f');rect(0,230,256,15,'#007976')
      label('K O H A N    M A R T',83,132,104,114,'#1c5754')
      label('湖畔マート',191,127,61,90,'#2b544d')
    })
    cell(45,'#151817',()=>label('河口湖',128,120,197,142,'#ffad59'))
    cell(46,'#e9e8d9',()=>{label('注',128,69,169,94,'#c8381b');label('意',128,182,169,98,'#bf3829')})
  })
}
