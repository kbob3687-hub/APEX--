// Kilometre posts on the compiled metric centre lines. An item in bays adds
// a real apron to the road, not a separate photo scene. Local +v is to the
// right of the digitised direction, irrespective of the direction of travel.
export const bays = [
  // edge, station, side, half span along road, depth including carriageway, use
  [0,10158,1,41,55,'oishi'],
  [3,347,-1,24,26,'oike'],
  [8,1392,1,34,44,'station'],
  [0,4213,1,22,20,'quay'],
  [24,175,1,15,16,'shop'],
  [13,457,-1,17,21,'mart'],
  [19,3158,-1,28,23,'forest'],
  [38,1179,1,22,23,'village'],
  [34,2380,1,31,15,'lake'],
  [33,4113,-1,24,21,'birch'],
  [35,3311,-1,16,25,'deck'],
  [35,4533,1,27,25,'pass'],
]
// Heading in geographical degrees describes the intended direction of the
// first departure. Discoveries are recorded only when stopped in the region.
export const places = [
  {id:'honcho',name:'富士吉田 · 本町通',jp:'本町通り',area:'富士吉田',category:'街景',edge:24,s:40,dir:1,radius:78,
    text:'顺着商店街往南看，电线和两列街灯会聚到山脚。向前是金鸟居。',lens:205,zoom:22},
  {id:'oishi',name:'河口湖 · 大石公园',jp:'大石公園',area:'河口湖',category:'湖岸',edge:0,s:10158,dir:1,radius:64,bay:0,
    text:'走到湖畔花圃，顺着芒草望向鹈岛和富士山。清晨的湖面最安静。',lens:185,zoom:23},
  {id:'bridge',name:'河口湖大桥',jp:'河口湖大橋',area:'河口湖',category:'桥梁',edge:2,s:455,dir:1,radius:107,
    text:'桥南的第一段缓坡。向北过桥看群山，返程时富士山在右前方。',lens:206,zoom:37},
  {id:'oike',name:'船津湖畔',jp:'船津浜',area:'河口湖',category:'码头',edge:3,s:347,dir:-1,radius:51,bay:1,
    text:'南岸的小码头。向北隔湖望见大桥，向南可以直接去车站。',lens:323,zoom:34},
  {id:'quay',name:'胜山南岸',jp:'勝山湖畔',area:'河口湖',category:'湖岸',edge:0,s:4213,dir:1,radius:50,bay:3,
    text:'绕湖西行。过了村庄，湖北观光公路会钻进山壁里的短隧道。',lens:27,zoom:36},
  {id:'station',name:'河口湖站前',jp:'河口湖駅前',area:'河口湖',category:'街景',edge:8,s:1392,dir:1,radius:65,bay:2,
    text:'沿站前小街慢行，能从屋檐与电线之间望见山脊。',lens:193,zoom:27},
  {id:'rail',name:'下吉田 · 铁路道口',jp:'下吉田の踏切',area:'富士吉田',category:'铁路',edge:25,s:561,dir:1,radius:66,
    text:'沿织物街前往富士急行线。在黄黑色警示柱前等候，把铁轨和街巷放进同一张照片。',lens:204,zoom:28},
  {id:'gate',name:'金鸟居',jp:'金鳥居',area:'富士吉田',category:'地标',edge:16,s:84,dir:-1,radius:99,
    text:'旧街与登山道的分界处。沿国道向南看，鸟居框住了远山。',lens:207,zoom:29},
  {id:'mart',name:'月江寺 · 街角商店',jp:'月江寺の売店',area:'富士吉田',category:'休息站',edge:13,s:457,dir:1,radius:48,bay:5,
    text:'找一个车位，听一会儿电车和过路汽车的声音。傍晚店里会亮起灯。',lens:210,zoom:32},
  {id:'forest',name:'东富士 · 杉林道',jp:'東富士の森',area:'东富士',category:'林间',edge:19,s:3158,dir:1,radius:58,bay:6,
    text:'上坡穿过杉林。这里是连接富士吉田和山中湖的国道 138 号。',lens:145,zoom:32},
  {id:'village',name:'忍野村',jp:'忍野村',area:'忍野',category:'村落',edge:38,s:1179,dir:1,radius:62,bay:7,
    text:'在水田和陡屋顶之间慢行。沿县道往南，可以绕到山中湖西口。',lens:221,zoom:28},
  {id:'nagaike',name:'山中湖 · 长池亲水公园',jp:'長池親水公園',area:'山中湖',category:'湖岸',edge:34,s:2380,dir:-1,radius:54,bay:8,
    text:'湖面就在停车场旁。朝西南看，雪峰倒映在湖里。',lens:240,zoom:23},
  {id:'birch',name:'旭日丘湖岸',jp:'旭日丘',area:'山中湖',category:'湖岸',edge:33,s:4113,dir:1,radius:55,bay:9,
    text:'沿湖向平野方向行驶，左手边的树林会逐渐让出湖景。',lens:304,zoom:34},
  {id:'panorama',name:'明神山观景台',jp:'山中湖明神山パノラマ台',area:'三国山地',category:'观景台',edge:35,s:3311,dir:-1,radius:45,bay:10,
    text:'停在发夹弯外侧的展望台。芒草背后，左边是富士山，右边是山中湖。',lens:266,zoom:27},
  {id:'mikuni',name:'三国峠',jp:'三国峠',area:'三国山地',category:'山口',edge:35,s:4533,dir:-1,radius:64,bay:11,
    text:'山梨与神奈川的县界。山口有安静的林间空地，回程再看一次山中湖。',lens:279,zoom:38},
]
export const destination=id=>places.find(p=>p.id===id)
export const fuji={x:-6607.1,z:9924.9,y:3768.4}
export const routeNames=['湖北观光公路','湖畔通','河口湖大桥','船津浜','湖东岸','船津','大桥通','车站北通','河口湖站前','富士全景道','国道 137 号','船津东','富士山站','月江寺','上吉田','北口本宫','金鸟居','御师町','富士见绕行线','东富士林道','','下吉田东','新仓通','鸟居地','本町通','下吉田','本町通','月江寺大街','本町通','织物街','下吉田南','山中湖西口','花之都公园道','山中湖环湖道','湖滨绿道','三国峠山路','下吉田','忍野村东','忍野村']
