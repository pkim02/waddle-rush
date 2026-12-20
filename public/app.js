import {poseTitle,judgeName,instructions,privacy,judgeError,submitPoses} from './pose-judge.js'
import {makeBot} from './bot.js'
import {logo} from './logo.js'
import {button as btn,tool,icon} from './icons.js'
import {sound} from './audio.js'
import {Tracker} from './tracking.js'
import {arcade,games,roundDuration} from './arcade.js'
import {drawSheet,makePoseOff} from './pose.js'
import {clamp,ink,sun,pink,ice,snow,accents,box,badge,word,stick,penguin,rect,sparkle} from './art.js'
const $=s=>document.querySelector(s)
const screen=$('#screen'),bar=$('#bar'),canvas=$('#game'),c=canvas.getContext('2d'),video=$('video')
const weather=$('#weather'),wc=weather.getContext('2d')
const tracker=new Tracker(), keys=new Set()
let testingMotion=false,realigning=false,betweenPaused=false
let state,mode,device,index=0,variant=0,muted=false,cam=false,run,elapsed,clock=0,hold=0,clockTick,request
let rounds=[],previews=[],lastFrame=0,grace=0,final,setupVersion=0,stepTime=0
let reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
let players=[null,null],torso=[0,0],repeatUntil=0,repeatArmed=false,showPlayers=true
let solo=new URLSearchParams(location.search).get('solo')==='1',level=1,bot,botInput
const levels=['쉬움','보통','어려움']
const humanSlots=()=>solo?[players[0]]:players
const allReady=()=>humanSlots().every(m=>m?.ready)
const label=p=>solo?(p?'봇':'나'):(p+1)+'P'
const winner=(a,b)=>a===b?'무승부!':solo?(a>b?'이겼어요!':'봇 승리!'):(a>b?'1P':'2P')+' 승리!'
function selectMode(value){
  solo=value
  const url=new URL(location.href)
  if(solo)url.searchParams.set('solo','1')
  else url.searchParams.delete('solo')
  history.replaceState(null,'',url)
  toolbar()
}
function choice(id,text,on,i=''){
  return btn(id,text,i,on?'selected':'').replace('<button ','<button aria-pressed="'+on+'" ')
}
function modePicker(){
  return '<div class="opponents" role="group" aria-label="플레이 인원">'+
    choice('solo','혼자 하기',solo,'bot')+choice('duo','둘이 하기',!solo,'players')+'</div>'
}
function difficulty(){
  if(!solo)return ''
  return '<div class="difficulty" role="group" aria-label="봇 난이도"><span>'+icon('bot')+'봇 난이도</span>'+
    levels.map((name,i)=>choice('level'+i,name,level===i)).join('')+'</div>'
}
function actorInputs(){
  if(!showPlayers || !tracker.cutout || pose())return players
  return players.map((m,i)=>{
    if(!m?.ready)return m
    const q=m.points
    const measured=((q[7][1]+q[8][1])-(q[1][1]+q[2][1]))*.5
    if(!torso[i])torso[i]=measured
    else if(m.squat<.18)torso[i]+=.02*(measured-torso[i])
    return {...m,solo,sprite:tracker.cutout,torso:clamp(torso[i],.11,.55),aspect:aspect()}
  })
}
const aspect=()=>video.videoWidth/video.videoHeight||16/9
const pose=()=>mode==='astra'
const cup=()=>mode==='cup'
// The cup includes squats. Let only arm-only free challenges use chest-up tracking.
const armsOnly=()=>mode==='free'&&[
  [0,1,2,3],[],[0,1,2,3],[0,2],[0,1],[0,2],[0,1,3],[0,1,3]
][index].includes(variant)
const seeArms=m=>!!(m?.points[3]&&m.points[4]&&m.points[5]&&m.points[6])
const poseReady=()=>!pose()||humanSlots().every(seeArms)
const steers=()=>!pose()&&(index===0||index===7||index===3&&(variant===0||variant===3))
const challenge=()=>games[index].variants[variant]
const picture=i=>'<canvas width="160" height="80" data-preview="'+i+'" class="example" aria-hidden="true"></canvas>'
const banner=msg=>'<div class="pretitle">'+msg+'</div>'
const panel=(msg,cls='')=>'<section class="panel '+cls+'">'+msg+'</section>'
const how=()=>pose()?'찰칵 소리가 날 때까지 자세를 유지하세요.':challenge()[1]
const other=str=>str.replace(/\b[QWEASD]\b/g,k=>({Q:'U',W:'I',E:'O',A:'J',S:'K',D:'L'})[k])
const keyTips=()=>'<div class="keys"><div><span class="tag">'+label(0)+'</span>'+challenge()[2]+'</div>'+
  (solo?'':'<div><span class="tag two">2P</span>'+other(challenge()[2])+'</div>')+'</div>'
const title=()=>pose()?poseTitle:games[index].title
const ambient=Array.from({length:37},()=>[Math.random(),Math.random(),Math.random(),Math.random()])
const moving=()=>['play','count','lost'].includes(state)
const live=()=>moving()||state==='pause'
function toolbar(){
  let left=state==='home'?modePicker():moving()?tool('pause','일시 정지 (Esc)','pause'):state==='pause'?'':tool('back',state==='result'?'메인으로':'뒤로','back')
  bar.className=live()?'playing':''
  bar.innerHTML=left+'<div class="right">'+tool('mute',muted?'소리 켜기':'소리 끄기',muted?'muted':'volume')+(document.fullscreenEnabled&&!live()?tool('full',document.fullscreenElement?'전체 화면 종료':'전체 화면',document.fullscreenElement?'shrink':'full'):'')+'</div>'
}
function show(s,html=''){
  state=s
  document.body.className=s==='home'?'home':s==='pause'?'paused':''
  canvas.hidden=!live()
  screen.innerHTML=html
  toolbar()
  previews=[...screen.querySelectorAll('[data-preview]')].map(el=>[el.getContext('2d'),games[Number(el.dataset.preview)]])
  sound.scene(moving()?'game':s==='pause'||s==='setup'||s==='judging'?'off':'menu')
}
function stop(){
  realigning=false;betweenPaused=false
  setupVersion++
  cam=false;players=[null,null];tracker.stop()
  request?.abort();request=null
  keys.clear()
}
function home(){
  stop();rounds=[];run=null;bot=null;mode=null;final=null
  show('home','<canvas id="logo" role="img" aria-label="뒤뚱뒤뚱 러시!"></canvas><div class="menu">'+btn('cup','펭귄컵','trophy','gold')+btn('free','자유 대전','game')+btn('astra',poseTitle,'star','dark astra')+'</div>')
  logo($('#logo'))
}
function free(){
  stop();mode='free';rounds=[]
  show('free','<h1 class="outline">자유 대전</h1><div class="gallery">'+games.map((g,i)=>'<button class="tile" data-act="pick'+i+'">'+picture(i)+g.title+'</button>').join('')+'</div><div class="outline sub">미니게임 8개 &nbsp; / &nbsp; 도전 32개</div>')
}
function brief(){
  stop();rounds=[]
  const camera=btn('cam','카메라로 시작','camera','gold')
  const keyboard=btn('keys','키보드','key')
  let body
  if(pose()){
    body=banner(solo?'나 vs 봇':'둘이서 도전')+'<h2>'+poseTitle+'</h2><canvas id="demopose" width="360" height="86" style="width:40%"></canvas><p class="instructions">'+instructions+'</p>'+
    '<p class="note">'+privacy+'</p>'+difficulty()+'<div class="actions">'+btn('cam','포즈 대결 시작','star','gold')+'</div>'
  }else if(cup()){
    index=0;variant=0
    const actions=['한 팔로 조종','앉았다 일어나기','양팔 퍼덕이기']
    body=banner('세 판 중 더 많이 이기면 우승!')+'<h2>펭귄컵</h2><div class="row cup-list">'+[0,1,2].map(i=>'<div class="col"><span>'+games[i].title+' · '+roundDuration(i)+'초</span>'+picture(i)+'<strong>'+actions[i]+'</strong></div>').join('')+'</div>'+
      '<p class="instructions steering">왼팔을 들면 왼쪽, 오른팔을 들면 오른쪽!<br>두 팔을 내리면 가운데로 돌아와요.</p>'+
      difficulty()+'<div class="actions">'+camera+keyboard+'</div><p class="note">'+(solo?'왼쪽은 나, 오른쪽은 봇이에요.':'두 사람이 나란히 서세요.')+' 카메라 영상은 이 기기에서만 처리해요.</p>'
  }else{
    const g=games[index]
    body='<div class="row">'+picture(index)+'<div class="speech">'+banner('자유 대전  /  '+roundDuration(index)+'초')+'<h2>'+g.title+'</h2></div></div><div class="variants">'+g.variants.map(([name],i)=>btn('var'+i,name,'',i===variant?'selected':'')).join('')+'</div><p class="instructions">'+how()+'</p>'+keyTips()+difficulty()+'<div class="actions">'+camera+keyboard+'</div><p class="note">카메라 영상은 이 기기에서만 처리해요.</p>'
  }
  show('brief',panel(body,solo?'brief single':'brief'))
  if(pose()){
    const k=$('#demopose').getContext('2d')
    for(let i=0;i<3;i++)penguin(k,50+130*i,43,2.4,i%2,{left:[.86,.8,.24][i],right:[.86,.13,.9][i],happy:i===1})
  }
}
function cameraError(message){
  stop()
  show('error',panel('<h2>카메라를 켤 수 없어요</h2><p id="error"></p><div class="actions">'+btn('cam','다시 시도','camera','gold')+(pose()?btn('home','메인으로','home'):btn('keys','키보드','key'))+'</div>','loading'))
  $('#error').textContent=message
}
async function camera(){
  stop();device='camera'
  const ver=setupVersion
  show('loading',panel('<h2>카메라 준비 중</h2><div class="meter"></div><p>카메라 접근을 허용해 주세요. '+(solo?'움직일 공간을 확보하고 화면 중앙에 서세요.':'팔을 벌릴 수 있게 간격을 두고 나란히 서세요.')+'</p>'+btn('back','취소'),'loading'))
  try{
    await tracker.start(video,solo,{armsOnly:armsOnly()})
    if(ver!==setupVersion)return
    cam=true;hold=0
    setup()
  }catch(err){if(ver===setupVersion)cameraError(err.message)}
}
function setup(){
  hold=0;torso=[0,0];testingMotion=false
  renderSetup()
}
const helpStand=()=>armsOnly()?'머리와 두 팔이 보이게 1초간 서세요.':'머리부터 무릎까지 보이게 1초간 서세요.'
function renderSetup(){
  const heading=testingMotion?'동작 테스트':solo?'화면 중앙에 서세요':'나란히 서세요'
  const switchMode=!solo&&!testingMotion&&!realigning&&!rounds.length?btn('switchSolo','혼자 하기','bot','mini'):''
  const keyboard=!pose()&&!testingMotion&&!realigning?btn('keys','키보드','key','mini'):''
  show('setup',panel('<h2>'+heading+'</h2><canvas id="monitor" width="768" height="432" aria-label="카메라 미리 보기"></canvas><div id="prompt" class="sub" aria-live="polite">'+helpStand()+'</div><div class="row">'+btn('reset','위치 조정','','mini')+btn('check',testingMotion?'테스트 종료':'동작 테스트','','mini')+btn('start',realigning?'계속하기':'시작','play','gold mini')+switchMode+keyboard+'</div>','setup'))
  $('[data-act="start"]').disabled=true
}
function drawPreview(k,w,h,x,y){
  if(video.readyState>=2&&video.videoWidth){
    k.save();k.translate(x+w,y);k.scale(-1,1);k.drawImage(video,0,0,w,h);k.restore()
  }
  if(!solo)for(let i=0;i<24;i++)rect(k,x+w/2-1,y+i*h/24,3,h/44,snow)
  const small=w<500
  humanSlots().forEach((m,p)=>{
    const cx=x+w*(solo?.5:p?.75:.25)
    if(m)stick(k,m.cropped?m.points.slice(0,7):m.points,x,y,w,h,accents[p],!m.cropped)
    const text=!m?'인식 대기':!m.ready?'잠깐 멈춰요':pose()&&!seeArms(m)?'손을 보여요':'준비 완료'
    const bw=Math.min(small?130:176,w*(solo?.9:.47)),cy=y+(small?17:32)
    badge(k,cx,cy,bw,small?25:36,accents[p])
    word(k,label(p)+'  '+text,cx,cy,small?18:24,p?ink:snow,0,bw-12)
  })
}
function meters(k,m,p){
  const cx=solo?384:192+p*384
  const span=solo?140:86
  const hand=i=>m.points[5+i]||m.points[3+i]
  const data=[['왼팔',hand(0)?m.left:null],['방향',m.x,true],['오른팔',hand(1)?m.right:null],...(armsOnly()||pose()?[['양팔',hand(0)&&hand(1)?Math.min(m.left,m.right):null]]:[['앉기',m.squat]])]
  badge(k,cx,391,span*4+16,66,ink)
  for(const [i,[name,n,bipolar]] of data.entries()){
    const x=cx+(i-1.5)*span,w=span-14
    const active=n!==null&&(bipolar?!!n:i===3?n>.56:n>.54||m.x===(i===0?-1:1))
    word(k,name,x,375,21,active?'#6fffc7':snow)
    if(n===null){word(k,'안 보여요',x,403,18,'#ff96a3');continue}
    if(bipolar)word(k,n<0?'왼쪽':n>0?'오른쪽':'가운데',x,403,23,active?'#70ffb3':sun)
    else{
      box(k,x-w/2,396,w,13,'#354778',2)
      rect(k,x-w/2,396,w*clamp(n),13,active?'#70ffb3':sun)
    }
  }
}
function monitor(dt){
  const k=$('#monitor').getContext('2d'),a=aspect()
  const w=Math.min(768,432*a),h=w/a,x=(768-w)/2,y=(432-h)/2
  rect(k,0,0,768,432,ink)
  drawPreview(k,w,h,x,y)
  const ready=allReady()
  const handsReady=poseReady()
  const raised=!testingMotion&&ready&&handsReady&&humanSlots().every(m=>Math.max(m.left,m.right)>.8)
  hold=raised?hold+dt:0
  let msg=helpStand()
  if(!solo && humanSlots().filter(Boolean).length===1)msg=realigning||rounds.length?'한 명씩 양쪽에 서세요.':'한 명씩 양쪽에 서세요. 혼자라면 ‘혼자 하기’를 누르세요.'
  if(ready){
    msg=solo?'한 손을 1초간 들거나 ‘시작’을 누르세요.':'둘 다 한 손씩 1초간 들거나 ‘시작’을 누르세요.'
    if(realigning)msg=solo?'한 손을 1초간 들거나 ‘계속하기’를 누르세요.':'한 손씩 1초간 들거나 ‘계속하기’를 누르세요.'
    if(testingMotion){
      humanSlots().forEach((m,p)=>meters(k,m,p))
      msg=pose()?'양팔을 움직여 보세요. 팔꿈치와 손목까지 보여야 해요.':'한쪽 팔을 들어 방향을 바꿔 보세요. 양팔을 내리면 가운데!'
    }else if(!handsReady){
      msg='두 손과 팔꿈치가 모두 보이도록 한 걸음 뒤로 가세요.'
    }
  }
  if($('#prompt').textContent!==msg)$('#prompt').textContent=msg
  const start=$('[data-act="start"]')
  const enabled=ready&&handsReady
  if(start.disabled===enabled)start.disabled=!enabled
  if(raised){
    box(k,192,392,384,20,ink);rect(k,196,396,376*clamp(hold/.94),12,sun)
    if(hold>=.94)begin()
  }
}
function startKeys(){
  if(pose())return
  stop();device='keys'
  show('keyboard',panel(picture(index)+banner(cup()?'펭귄컵  /  '+(index+1)+'라운드 (총 3라운드)':challenge()[0].toUpperCase())+'<h2>'+games[index].title+'</h2><p class="instructions">'+how()+'</p>'+keyTips()+btn('start','시작하기','play','gold'),'brief'))
}
function keyInputs(){
  const on=(...list)=>list.some(k=>keys.has(k))?1:0
  return [['KeyA','KeyD','KeyS','KeyW','KeyQ','KeyE'],['KeyJ','KeyL','KeyK','KeyI','KeyU','KeyO']].map(([l,r,d,u,q,e],p)=>{
    const both=on(u,p?'ArrowUp':'')
    const left=both||on(q),right=both||on(e)
    return {ready:true,left,right,flap:(left+right)*.5,x:on(r,p?'ArrowRight':'')-on(l,p?'ArrowLeft':''),squat:on(d,p?'ArrowDown':'')}
  })
}
function begin(){
  if(cam&&(!allReady()||!poseReady()))return setup()
  if(realigning){
    realigning=false;grace=0;keys.clear()
    return countdown(3)
  }
  run=pose()?makePoseOff(solo,level):arcade(index,variant,solo)
  bot=solo&&!pose()?makeBot(index,variant,level):null
  botInput={x:0,squat:0,left:0,right:0,flap:0,ready:true}
  elapsed=0;grace=0;keys.clear()
  countdown(3)
}
function countdown(seconds){
  clock=seconds;clockTick=0;show('count')
}
function hint(){
  if(device==='keys'){
    for(const p of [0,1]){
      badge(c,p*400+200,423,362,35)
      const key=challenge()[2]
      word(c,solo&&p?'봇    '+levels[level].toUpperCase():label(p)+'    '+(p?other(key):key),p*400+200,423,26,p?sun:snow,0,345)
    }
  }else{
    const a=aspect()
    const w=Math.min(126,76*a),h=w/a
    badge(c,400,393,w+5,h+5)
    c.save();c.translate(400+w/2,393-h/2);c.scale(-1,1);c.drawImage(video,0,0,w,h);c.restore()
    for(const p of [0,1]){
      if(players[p]){const m=players[p];stick(c,m.cropped?m.points.slice(0,7):m.points,400-w/2,393-h/2,w,h,accents[p],!m.cropped)}
    }
    const short=[
      ['한 팔로 조종','한 팔로 조종','복어는 피해요','황금 물고기만!'],
      ['앉았다 일어나기','초록색에 일어나요','앉아서 힘 모으기','잘 때는 쉬어요'],
      ['두 팔 퍼덕이기','한 팔씩 번갈아','두 번씩 퍼덕여요','복어가 뜨면 멈춰요'],
      ['한 팔로 이동','앉아서 피해요','두 팔 들고 점프','신호에 맞춰 이동'],
      ['깃발 따라 하기','깃발 따라 하기','펭귄 따라 하기','반대 팔을 들어요'],
      ['양팔을 번갈아','초록불에 앉기','초록불에 퍼덕이기','빨간불에 멈춰요'],
      ['원 안에서 쳐요','양쪽 원을 봐요','가시가 오면 앉아요','원 안에서 쳐요'],
      ['한 팔로 이동','한가운데로!','빨간 발판에 앉기','황금 발판은 만세']
    ][index][variant]
    const dir=m=>m.x<0?'왼쪽':m.x>0?'오른쪽':'가운데'
    const cue=(p)=>steers()&&players[p] ? dir(players[p]) : title()
    badge(c,177,423,285,35);word(c,cue(0),177,423,30,snow,0,268)
    badge(c,623,423,285,35);word(c,steers()&&!solo?cue(1):short,623,423,30,sun,0,268)
  }
}
// Keep the movement directions on screen for the whole countdown, including
// after a pause. Each sample faces the same way as the mirrored camera image.
function steeringGuide(){
  for(const dir of [-1,0,1]){
    const cx=400+dir*208
    if(solo&&players[0]?.x===dir)box(c,cx-102,176,204,141,'#66ffce',7)
    box(c,cx-98,180,196,133,'#25367d',6)
    const color=dir?sun:ice
    const line=(x,y,a,b,col)=>{
      c.beginPath();c.moveTo(cx+x,225+y);c.lineTo(cx+a,225+b)
      c.lineWidth=8;c.lineCap='round';c.strokeStyle=col;c.stroke()
    }
    rect(c,cx-9,222,18,34,snow)
    box(c,cx-10,196,20,20,snow,6)
    for(let s of [-1,1]){
      const up=dir===s,col=up?color:snow
      line(s*6,1,s*20,up?-12:12,col)
      line(s*20,up?-12:12,s*24,up?-29:27,col)
    }
    if(dir){
      line(dir*46,-2,dir*72,-2,color)
      line(dir*60,-14,dir*72,-2,color)
      line(dir*60,10,dir*72,-2,color)
    }
    word(c,['왼팔 들기','양팔 내리기','오른팔 들기'][dir+1],cx,284,36,color,0,184)
  }
}
function tutorial(){
  const guide=cam&&steers()
  rect(c,0,0,800,450,'#0b144d77')
  badge(c,400,226,666,guide?304:266)
  word(c,title(),400,guide?126:136,47,ice,0,474)
  box(c,637,guide?92:110,72,70,sun,8)
  word(c,clockTick,673,guide?128:146,78,ink)
  if(guide){
    steeringGuide()
    const tips={
      0:['물고기를 잡으세요! 황금 물고기는 3점!','바람에 날리는 물고기를 잡으세요!','물고기를 잡고 복어는 피하세요!','황금 물고기만 잡으세요!'],
      3:['얼음벽 사이로 지나가세요!','','','앉아서 피하고 양팔을 들어 점프!'],
      7:['다음 발판 위에 착지하세요!','발판 가운데에 착지하면 2배!','빨간 발판은 앉고 파란 발판은 서요!','가운데 황금 발판에서는 만세!']
    }
    word(c,tips[index][variant],400,343,36,snow,0,625)
    return
  }
  let lines
  if(pose())lines=['가운데 포즈를 따라 하세요','찰칵 소리가 날 때까지 멈춰요!']
  else if(!cam)lines=solo?[challenge()[2]]:['1P   '+challenge()[2],'2P   '+other(challenge()[2])]
  else if(index===1&&!variant)lines=['앉았다 일어나세요!','일어날 때마다 알이 퐁!']
  else if(index===2&&!variant)lines=['두 팔을 어깨까지 들고','아래로 내려 먹이를 주세요!']
  else{
    const s=how()
    const cuts=Array.from(s.matchAll(/ /g),m=>m.index)
    const cut=cuts.sort((a,b)=>Math.abs(a-s.length/2)-Math.abs(b-s.length/2))[0]
    lines=s.length<20||!cut?[s]:[s.slice(0,cut),s.slice(cut+1)]
  }
  lines.forEach((line,i)=>word(c,line,400,lines.length===1?252:220+i*65,47,i?sun:snow,0,622))
}
function round(dt){
  const inputs=cam?[...actorInputs()]:keyInputs()
  const ready=!cam||allReady()
  if(!ready){
    inputs.forEach((m,p)=>{if(!m?.ready)torso[p]=0})
    grace+=dt
    if(grace>.35&&state!=='lost')show('lost')
    if(state==='lost'){
      c.clearRect(0,0,800,450)
      badge(c,400,225,480,319)
      word(c,armsOnly()?'머리와 두 팔을 보여 주세요':'화면 안으로 돌아와 주세요',400,95,34,snow)
      const a=aspect(),w=Math.min(406,194*a),h=w/a
      drawPreview(c,w,h,(800-w)/2,216-h/2)
      word(c,solo?'중앙에 서서 잠깐 멈추면 다시 시작해요':'각자 자기 쪽에 서서 잠깐 멈춰 주세요',400,343,23,ice)
    }
    return
  }
  grace=0
  if(state==='lost'){countdown(2);return}
  if(state==='count'){
    clock-=dt
    if(clock<=0){show('play');sound.play('go')}
    else if(Math.ceil(clock)!==clockTick){clockTick=Math.ceil(clock);sound.play('tick')}
  }
  if(state==='play'){
    elapsed=Math.min(run.duration,elapsed+dt)
    if(bot)botInput=inputs[1]=bot(dt,elapsed)
    run.update(dt,elapsed,inputs,aspect())
    if(elapsed>=run.duration){finish();return}
  }
  c.clearRect(0,0,800,450)
  if(bot&&state==='count')inputs[1]=botInput
  run.draw(c,elapsed,inputs,aspect())
  if(!pose())hint()
  if(state==='count'){
    tutorial()
  }else if(elapsed<.55)word(c,'시작!',400,196,82,sun,9)
}
function pause(){
  if(!moving())return
  keys.clear()
  sound.play('pause')
  show('pause',panel('<h2>일시 정지</h2><p class="instructions">'+how()+'</p>'+(cam?(pose()?'':btn('avatar',showPlayers?'펭귄으로 보기':'내 모습 보기','camera','mini')):keyTips())+btn('resume','계속하기','play','gold')+'<div class="row">'+(cam?btn('recenter','위치 조정','camera','mini'):'')+btn('restart','라운드 재시작','','mini')+btn('exit','나가기','home','mini')+'</div>','loading'))
}
function finish(){
  if(pose()){
    stop();return submit()
  }
  rounds.push([...run.scores])
  if(cup()&&index<2){
    const [a,b]=run.scores
    sound.play(a===b?'tie':'win');index++
    stepTime=7;betweenPaused=false
    show('between',panel(banner(index+'라운드  /  '+label(0)+' '+a+'   –   '+b+' '+label(1))+'<h2>'+winner(a,b)+'</h2><div class="row">'+picture(index)+'<div class="speech">'+banner('다음 경기  /  '+(index+1)+'라운드 · '+roundDuration(index)+'초')+'<h2>'+title()+'</h2></div></div><p class="instructions">'+how()+'</p>'+(cam?'':keyTips())+btn('skip','7초 후 시작','play','gold'),'brief'))
    return
  }
  if(cam){
    hold=0;repeatArmed=false
    repeatUntil=performance.now()+15000
  }else stop()
  const scores=cup()?[0,1].map(p=>rounds.filter(r=>r[p]>r[1-p]).length):run.scores
  result(scores)
}
async function submit(){
  request?.abort()
  const active=request=new AbortController()
  show('judging',panel('<h2>포즈 채점 중</h2><canvas id="sheet" width="420" height="300"></canvas><div class="meter"></div><p class="note">세 가지 포즈를 비교하고 있어요…</p>'+btn('home','취소','','mini'),'judge'))
  drawSheet($('#sheet').getContext('2d'),run.poses,solo)
  try{
    const verdict=await submitPoses(run.poses,active.signal)
    if(request!==active)return
    result(verdict.scores,verdict.comment)
  }catch{
    if(active.signal.aborted)return
    show('unavailable',panel('<h2>채점을 마치지 못했어요</h2><canvas id="sheet" width="420" height="300"></canvas><p class="note">'+judgeError+'</p><div class="actions">'+btn('retry','다시 채점','star','gold mini')+btn('home','메인으로','home','mini')+'</div>','judge'))
    drawSheet($('#sheet').getContext('2d'),run.poses,solo)
  }
}
function rematchGesture(dt,now){
  if(!cam||state!=='result')return
  if(now>=repeatUntil||document.hidden){
    stop()
    $('#repeat')?.remove()
    return
  }
  const active=allReady()
  if(active && humanSlots().every(m=>m.flap<.35))repeatArmed=true
  const up=repeatArmed && active && humanSlots().every(m=>Math.max(m.left,m.right)>.8)
  hold=up?hold+dt:0
  $('#repeat span').textContent=(repeatArmed?(solo?'한 손을 들면 다시 대결해요.':'둘 다 한 손을 들면 다시 대결해요.'):'두 팔을 내려 주세요.')+'  ·  '+Math.ceil((repeatUntil-now)/1000)+'초 후 카메라 꺼짐'
  $('#repeatmeter i').style.width=(100*clamp(hold/1.1))+'%'
  if(hold>=1.1)action('again')
}
function result(scores,comment){
  const [a,b]=scores
  final=scores
  const win=winner(a,b)
  const summary=cup()?'<div class="points">'+rounds.map(([x,y],i)=>games[i].title+' &nbsp; '+x+' – '+y).join('<br>')+'</div>':pose()?'<p id="verdict"></p>':''
  show('result',panel(banner(cup()?'펭귄컵  /  승리한 라운드 수':pose()?judgeName+'  /  10점 만점':title().toUpperCase()+'  /  '+challenge()[0].toUpperCase())+'<h1>'+win+'</h1><canvas id="podium" width="400" height="125"></canvas>'+summary+(cam?'<div id="repeat"><span></span><div id="repeatmeter"><i></i></div></div>':'')+'<div class="actions">'+btn('again','한 판 더','play','gold')+(mode==='free'?btn('free','자유 대전','game'):btn('home','메인으로','home'))+'</div>','result'))
  if(pose())$('#verdict').textContent=solo?comment.replace(/1P|P1/g,'플레이어').replace(/(?:2P|P2)(가|는|를|와|로)?/g,(_,p)=>'봇'+({가:'이',는:'은',를:'을',와:'과',로:'으로'}[p]||'')):comment
  sound.play(a===b?'tie':'win')
}
function podium(t){
  const k=$('#podium').getContext('2d')
  k.clearRect(0,0,400,125)
  word(k,'VS',200,68,36,'#4b74b5')
  for(let p=0;p<2;p++){
    let x=104+p*192,won=final[p]>=final[1-p],bounce=won?Math.abs(Math.sin(t*5))*10:0
    penguin(k,x,48-bounce,2.21,p,{t,left:won?.88:.1,right:won?.88:.1,happy:won,blink:!won})
    badge(k,x,100,125,34,accents[p]);word(k,label(p)+'    '+final[p],x,101,33,p?ink:snow)
    if(won)for(let s of [-1,1])sparkle(k,x+59*s,42+s*7+Math.sin(t*7)*7,1.43)
  }
}
function back(){
  if(state==='home')return
  if(state==='pause'){countdown(2);return}
  if(moving()){pause();return}
  if(state==='setup'&&realigning){realigning=false;return countdown(3)}
  if(['loading','setup','error','keyboard'].includes(state)){brief();return}
  if(state==='brief'&&mode==='free'){free();return}
  home()
}
function action(id){
  sound.unlock()
  if(!['mute','pause'].includes(id))sound.play(id==='back'?'back':'click')
  if(id==='mute'){muted=!muted;sound.mute(muted);toolbar();return}
  if(id==='full'){
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
    else document.documentElement.requestFullscreen().catch(()=>{})
    return
  }
  if(id==='solo'||id==='duo')return selectMode(id==='solo')
  if(id==='switchSolo'){rounds=[];if(cup())index=0;selectMode(true);return camera()}
  if(id.startsWith('level')){
    level=Number(id.slice(-1))
    document.querySelectorAll('.difficulty button').forEach((el,i)=>{
      el.classList.toggle('selected',i===level);el.setAttribute('aria-pressed',String(i===level))
    })
    return
  }
  if(id==='back')return back()
  if(id==='home')return home()
  if(id==='free')return free()
  if(id==='cup'||id==='astra'){mode=id;index=0;variant=0;brief();return}
  if(id.startsWith('pick')){index=Number(id.slice(4));variant=0;brief();return}
  if(id.startsWith('var')){variant=Number(id.slice(3));brief();$('[data-act="'+id+'"]').focus({preventScroll:true});return}
  if(id==='keys')return startKeys()
  if(id==='cam')return camera()
  if(id==='start'||id==='restart')return begin()
  if(id==='pause')return pause()
  if(id==='exit')return mode==='free'?free():home()
  if(id==='avatar'){showPlayers=!showPlayers;return countdown(2)}
  if(id==='resume')return countdown(2)
  if(id==='check'){testingMotion=!testingMotion;hold=0;renderSetup();return}
  if(id==='reset'){tracker.recalibrate();players=[null,null];torso=[0,0];hold=0;return}
  if(id==='recenter'){realigning=true;tracker.recalibrate();players=[null,null];return setup()}
  if(id==='skip'){betweenPaused=false;return begin()}
  if(id==='again'){
    rounds=[];if(cup())index=0
    if(device==='keys')startKeys()
    else if(cam&&allReady())begin()
    else if(cam)setup()
    else camera()
    return
  }
  if(id==='retry')submit()
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]')
  if(el&&!el.disabled)action(el.dataset.act)
})
document.addEventListener('fullscreenchange',toolbar)
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(e.key==='Escape'){if(!e.repeat)action('back');return}
  if((e.code==='Space'||e.code==='KeyP')&&(moving()||state==='pause')){
    e.preventDefault();if(!e.repeat)action(state==='pause'?'resume':'pause');return
  }
  if(e.code==='Enter'&&!e.repeat&&document.activeElement===document.body){
    const primary=screen.querySelector('.gold:not(:disabled)')
    if(primary){e.preventDefault();primary.click()}
  }
  if(moving()&&device==='keys'){
    if(e.code.startsWith('Arrow'))e.preventDefault()
    keys.add(e.code)
  }
})
window.addEventListener('keyup',e=>keys.delete(e.code))
function suspend(){
  keys.clear()
  if(moving())pause()
  else if(state==='between'){
    betweenPaused=true
    $('[data-act="skip"]').lastChild.textContent='다음 경기 시작'
  }
}
window.addEventListener('blur',suspend)
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();if(document.hidden&&state==='result'&&cam)rematchGesture(0,Infinity)})
window.addEventListener('pagehide',stop)
window.addEventListener('pageshow',e=>{if(e.persisted)home()})
function animate(now){
  const dt=clamp((now-lastFrame)/1000,0,.1);lastFrame=now
  const t=now/1000
  if(cam){
    if(video.srcObject?.active)players=tracker.update(now)
    if(!video.srcObject?.active && state==='result'){stop();$('#repeat')?.remove()}
    else if(video.srcObject?.active!==true){cameraError('카메라 연결이 끊어졌어요. 다시 연결한 뒤 시도해 주세요.')}
  }
  if(state==='setup')monitor(dt)
  else if(moving())round(dt)
  else if(state==='between'&&!betweenPaused){
    stepTime-=dt
    if(stepTime<=0)begin()
    else $('[data-act="skip"]').lastChild.textContent=Math.ceil(stepTime)+'초 후 시작'
  }
  else if(state==='result'){podium(reduced?0:t);rematchGesture(dt,now)}
  for(let [ctx,g] of previews){
    ctx.clearRect(0,0,160,80);ctx.save();g.cover(ctx,reduced?0:t);ctx.restore()
  }
  const w=Math.ceil(innerWidth/2.5),h=Math.ceil(innerHeight/2.5)
  if(weather.width!==w||weather.height!==h){weather.width=w;weather.height=h}
  wc.clearRect(0,0,w,h)
  if(!reduced&&!live())for(let [x,y,v,q] of ambient){
    const rx=x*w+Math.sin(t+v*12)*7,ry=((y*h+t*(8+14*v))%(h+5))-3
    if(state==='result')rect(wc,rx,ry,4,2+Math.sin(t*4+q)*2,[sun,pink,ice,snow][Math.floor(v*4)])
    else if(q>.78&&Math.sin(t*3+x*18)>.4)sparkle(wc,x*w,y*h,.5)
    else rect(wc,rx,ry,v>.6?2:1,v>.6?2:1,'#ffffffac')
  }
  requestAnimationFrame(animate)
}
home()
requestAnimationFrame(animate)
