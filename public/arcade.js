import {actor} from './live.js'
import {rect,box,word,badge,ellipse,ink,blue,sun,pink,ice,snow,accents,clamp,penguin,fish,egg,thorn,platform,sparkle,copter,flake} from './art.js'
import {sound} from './audio.js'
import {advanced} from './advanced.js'
const {sin,cos,PI}=Math
const steer='A / D 좌우 이동'
const jump='S 앉기 · 떼면 일어서기'
const fly='W 양팔 들기 · 떼면 내리기'
function chip(c,x,y,label,bg=ink,col=snow,w=142){
  badge(c,x,y,w,28,bg);word(c,label,x,y+1,22,col,0,w-10)
}
function nest(c,x,y,z=1){
  c.save();c.translate(x,y);c.scale(z,z)
  ellipse(c,0,0,37,12,ink);ellipse(c,0,0,35,10,'#ac5030');ellipse(c,0,-3,32,7,'#7b3236')
  for(let j=0;j<9;j++){
    let a=j*8-32,h=1+5*cos(a/20)
    rect(c,a-3,h,8,3,j%2?'#ffc24b':'#ee983c');rect(c,a-2,h-4,8,3,'#ffdf80')
  }c.restore()
}
const rotors={
  title:'헬기 낚시',
  variants:[
    ['물고기 소나기','한 팔을 들면 그쪽으로, 내리면 가운데로! 황금 물고기는 3점!',steer],
    ['바람을 타고','물고기가 날리는 쪽 팔만 들어 헬기를 움직이세요.',steer],
    ['복어 주의보','물고기 쪽 팔만 드세요. 복어에 닿으면 2점 감점!',steer],
    ['황금 사냥','황금 물고기 쪽 팔만 드세요. 빨간 물고기는 1점 감점!',steer]
  ],
  cover(c,t){copter(c,70,41+sin(t*4)*5,1.6,0,t);fish(c,131,21+sin(t*3)*5,1.5,true)},
  make(v,p,add){
    const drops=[]
    let n=0,x=200,flash=-1,hurt=-1
    const path=[0,-1,1,0,1,1,-1,0,-1,1,0,0,1,-1,1,-1,-1,0,1,0,1,-1,0,-1,1]
    const getX=(a,t)=>200+a.lane*121+(v===1?sin(3.2*(t-a.birth)+a.birth)*39:0)
    return {
      update(dt,t,input){
        x+=(200+input.x*133-x)*(1-Math.exp(-16*dt))
        if(t>=n*(v===0?1.12:.92)){
          const lane=path[n%path.length]
          const d=(lane+1+(n%2?1:2))%3-1
          drops.push({lane,birth:t,gold:v===3||n%5===4})
          if(v>=2)drops.push({lane:d,birth:t,thorn:v===2})
          n++
        }
        for(let i=drops.length-1;i>=0;i--){
          let a=drops[i]
          a.x=getX(a,t)
          a.y=60+(t-a.birth)*(v===1?135:148)
          if(a.y>265 && a.y<339 && Math.abs(x-a.x)<51){
            const delta=a.thorn?-2:a.gold?3:v===3?-1:1
            if(delta>0)flash=t; else hurt=t
            add(delta,a.x,a.y-24);drops.splice(i,1)
          } else if(a.y>406)drops.splice(i,1)
        }
      },
      draw(c,t,m){
        // Leave space for the raised arm at the outer edge of each half.
        if(m.sprite)actor(c,p,m,t,200+(x-200)*.67,271,.75)
        for(let lane of [79,200,321])for(let j=0;j<9;j++)rect(c,lane-1,85+j*30+(t*58)%30,3,8,'#eeffff66')
        ellipse(c,x,370,51,6,'#226ccd60')
        for(let a of drops){
          if(a.thorn)thorn(c,a.x,a.y,1.8,t)
          else fish(c,a.x,a.y,1.9,a.gold,p?-1:1)
        }
        copter(c,x,309+sin(6*t)*3,2.05,p,t,{happy:t-flash<.4,hurt:t-hurt<.45})
        if(t-flash<.35)for(let s of [-1,1])sparkle(c,x+s*(45+60*(t-flash)),285-(t-flash)*80,1.4)
      }
    }
  }
}
const hatch={
  title:'알 낳기 대작전',
  variants:[
    ['알이 퐁퐁','앉았다 일어나면 알이 쏙! 다섯 알마다 하나는 황금알!',jump],
    ['딱 맞춰서','앉았다가 초록색 칸에 맞춰 일어나면 점수가 3배!',jump],
    ['황금알 충전','앉아서 충전! 초록색 칸에서 일어나면 황금알!',jump],
    ['쉿, 낮잠 시간','아기 펭귄이 깨어 있을 때만 앉았다 일어나요. 깨우면 2점 감점!',jump]
  ],
  cover(c,t){nest(c,111,67,.88);egg(c,106,51-Math.abs(sin(t*2))*32,1.6,true);penguin(c,42,47,1.65,1,{t,squat:(1+cos(4*t))/2})},
  make(v,p,add){
    let down=false,since=0,last=-1,count=0,eggs=[]
    const power=t=>clamp((t-since)/2.2)
    const meter=t=>v===1?.5+.48*sin(t*3.3):down?power(t):0
    const green=t=>v===1 ? Math.abs(meter(t)-.5)<.19 : meter(t)>=.56&&meter(t)<=.9
    const sleep=t=>v===3&&t%5>3.1
    return {
      update(dt,t,m){
        if(!down&&m.squat>.56&&t-last>.24){down=true;since=t;sound.play('egg',p)}
        if(down&&m.squat<.25){
          const gold=v===0?count%5===4:(v===1||v===2)&&green(t)
          const score=sleep(t)?-2:gold?3:v===2?0:1
          down=false;count++;last=t
          eggs.push({birth:t,gold,bad:score<=0})
          add(score,245,201)
        }
        eggs=eggs.filter(e=>t-e.birth<.65)
      },
      draw(c,t,m){
        let sl=sleep(t)
        if(m.sprite)actor(c,p,m,t,127,263+46*m.squat,.81)
        if(v===1||v===2){
          badge(c,200,125,226,25,'#34497f')
          const low=v===1?.31:.56,high=v===1?.69:.9
          rect(c,95+low*210,116,(high-low)*210,18,'#56f386')
          const x=95+210*meter(t)
          box(c,x-5,108,10,34,ink,2);rect(c,x-3,110,6,30,snow)
          const tip=v===2&&down&&meter(t)>.9?'시간 초과! 다시 충전해요':v===1||down?'초록색에서 일어나!':'앉아서 충전!'
          word(c,tip,200,162,22,'white',5)
        } else if(v===3)chip(c,m.sprite?282:200,136,sl?'자는 중':'깨어 있어요',sl?pink:'#65fda9',ink)
        else {
          for(let j=0;j<5;j++){egg(c,(m.sprite?210:128)+36*j,134,1.38,j===4);if(j<count%5)word(c,'+',(m.sprite?210:128)+36*j,132,26,'#53ff89',4)}
        }
        ellipse(c,130,350,66,9,'#246ccb66');ellipse(c,298,350,65,7,'#246ccb66')
        if(!m.sprite)penguin(c,130,286,3.95,p,{t,face:1,squat:m.squat,happy:t-last<.5,left:t-last<.48?.78:.13,right:t-last<.48?.78:.13})
        if(down)egg(c,m.sprite?149:187,322,1.8)
        penguin(c,300,311,1.95,1-p,{face:-1,t,blink:sl,happy:!sl&&t-last<.43})
        if(sl)word(c,'쿨쿨',325,255+4*sin(t*4),30,'white',5)
        nest(c,299,339,1.5)
        for(let e of eggs){
          let f=(t-e.birth)/.65,start=m.sprite?141:184
          egg(c,start+(298-start)*f,287-101*sin(PI*f)+29*f,1.85,e.gold)
        }
        if(!sl){
          const wait=v===1&&!green(t)||v===2&&meter(t)<.56
          word(c,!down?'앉아!':wait?'그대로!':'일어나!',m.sprite?277:127,(m.sprite?213:199)+sin(5*t)*3,26,sun,5)
        }
      }
    }
  }
}
const buffet={
  title:'파닥파닥 식당',
  variants:[
    ['점심시간','양팔을 어깨까지 들었다 내리면 먹이가 쏙!',fly],
    ['한 팔씩','화면에 나온 쪽 팔만 들었다 내리세요.','Q 왼팔 · E 오른팔'],
    ['왕물고기','게이지가 다 줄기 전에 양팔을 두 번 들었다 내리세요!',fly],
    ['편식 대장','물고기엔 양팔을 들었다 내리세요. 복어엔 멈춰요!',fly]
  ],
  cover(c,t){penguin(c,46,46,1.9,0,{t,left:.5+.38*sin(t*7),right:.5+.38*sin(t*7)});fish(c,92,21+sin(5*t)*8,1.2);penguin(c,120,55,1.2,1,{happy:true,t})},
  make(v,p,add){
    let lifted=false,last=-2,combo=-2,side=0,meals=[]
    const danger=t=>v===3&&t%4.5>2.7
    return {
      update(dt,t,m){
        const up=v===1?(side===0?m.left:m.right):Math.min(m.left,m.right)
        const low=v===1?up:Math.max(m.left,m.right)
        const other=side===0?m.right:m.left
        if(up>.54&&!lifted&&(v!==1||other<.33))lifted=true
        if(lifted&&low<.33){
          // In an alternating flap the next arm can already be raised on
          // the very frame the first one comes down. Keep that transition.
          lifted=false
          if(t-last<.12)return
          lifted=v===1&&other>.54
          last=t;side=1-side
          if(v===2&&t-combo>1.8){combo=t;sound.play('flap',p)}
          else{
            const bad=danger(t)
            add(bad?-2:v===2?3:1,272,191)
            combo=-2;meals.push({start:t,bad})
          }
        }
        meals=meals.filter(e=>t-e.start<.57)
      },
      draw(c,t,m){
        if(m.sprite)actor(c,p,m,t,145,269,.81,'wings')
        if(v===3){let hint=m.sprite?291:200;badge(c,hint,139,86,54,snow);if(danger(t))thorn(c,hint,140,1.9,t);else fish(c,hint,140,2)}
        else if(v===2){
          chip(c,200,128,t-combo<=1.8?'한 번 더!':'두 번 파닥!',sun,ink)
          rect(c,128,151,144,8,ink);rect(c,130,153,140*clamp(1-(t-combo)/1.8),4,'#5bffa9')
        } else chip(c,m.sprite?285:200,132,lifted?'팔 내려!':v===1?(side?'오른팔 들어!':'왼팔 들어!'):'양팔 들어!',snow,ink)
        ellipse(c,116,353,63,9,'#246ccb66');ellipse(c,311,353,48,6,'#246ccb66')
        const lift=clamp(1-(t-last)*3)
        if(!m.sprite)penguin(c,116,288-25*lift,4,p,{t,face:1,left:m.left,right:m.right,happy:lift>.3})
        if(lift>.3)for(let s of [-1,1])flake(c,116+s*(60-lift*20),347-lift*14,1.3)
        const happy=meals.some(e=>!e.bad&&t-e.start>.25)
        penguin(c,304,310-14*(happy?1:0),2.45,1-p,{t,face:-1,happy,hurt:danger(t),left:happy?.8:.3,right:happy?.8:.3})
        for(let e of meals){
          let f=(t-e.start)/.57,x=157+f*133,y=270-71*sin(PI*f)+f*30
          if(e.bad) thorn(c,x,y,1.3,t);else fish(c,x,y,v===2?2.3:1.5,v===2,-1)
        }
      }
    }
  }
}
const gates={
  title:'빙판 질주',
  variants:[
    ['지그재그','얼음벽이 뚫린 쪽 팔만 드세요.',steer],
    ['낮은 다리','기둥이 빨간 선에 닿기 전에 앉고, 지나면 일어나세요.',jump],
    ['허들 넘기','‘점프!’가 뜨면 양팔을 들고, 넘으면 내리세요.',fly],
    ['종합 장애물','한 팔은 이동, 양팔은 점프! 낮은 다리에선 앉으세요.', 'A / D 이동 · S 앉기 · W 점프']
  ],
  cover(c,t){platform(c,27,35,48);platform(c,133,35,48);penguin(c,80+sin(t*3)*14,44,1.8,1,{walk:1,t})},
  make(v,p,add){
    const seq=[0,1,0,0,1,1,0,1,0,1,1,0,0,1,0,0,1]
    let last=-1,hop=-1,raised=false,low=false,hit=-1,x=200,act=0,armed=true
    const type=()=>v===3?[0,1,2,0,2,1][act%6]:v
    const progress=t=>clamp((t-2*act)/1.87)
    const height=t=>sin(clamp((t-hop)/.93)*PI)
    return{
      update(dt,t,m){
        x+=((type()===0?200+116*m.x:200)-x)*(1-Math.exp(-14*dt))
        if(m.squat<.25)armed=true
        // A single high arm steers. From a turn, lifting the other arm jumps.
        const both=Math.min(m.left,m.right)
        if(!raised&&both>.55){raised=true;hop=t}
        if(both<.28)raised=false
        low=m.squat>.52
        if(progress(t)>=.84&&act!==last){
          const ok=type()===0?(seq[act]?x>253:x<147):type()===1?low&&armed:height(t)>.24
          if(!ok)hit=t
          if(type()===1)armed=false
          add(ok?2:-1,x,230);last=act
        }
        if(t>=2*(act+1))act++
      },
      draw(c,t,m){
        const kind=type(),dir=seq[act],f=progress(t),y=84+f*274,h=kind===2?height(t):0
        for(let s of [-1,1])for(let i=0;i<8;i++)rect(c,200+158*s,80+42*i+(t*140)%42,5,23,'#ffffff99')
        for(let j=0;j<12;j++)rect(c,12+j*32,312,18,4,pink)
        ellipse(c,x,343,51,8,'#3474d977')
        const obstacle=()=>{
          if(kind===0){
            platform(c,dir?121:279,y,244)
            for(let i=0;i<4;i++)flake(c,(dir?36:194)+i*56,y-8,1.8,blue)
          }else{
            if(kind===1){
              for(let j of [38,348])rect(c,j,y-47,14,48,ink)
            }
            const yy=y-(kind===1?50:4)
            box(c,31,yy-6,338,21,ink,3)
            rect(c,34,yy-3,332,15,kind===1?pink:sun)
            for(let i=0;i<10;i++)rect(c,48+32*i,yy-3,12,15,snow)
          }
        }
        if(f<.84||kind===2)obstacle()
        if(m.sprite)actor(c,p,m,t,200+(x-200)*.82,264-h*75+37*m.squat,.71)
        else penguin(c,x,292-h*83,3.1,p,{t,walk:1,left:m.left,right:m.right,squat:kind===1?m.squat:0,hurt:t-hit<.4})
        if(f>=.84&&kind!==2)obstacle()
        chip(c,200,111,kind===0?(dir?'오른팔!':'왼팔!'):kind===1?(!armed?'일어나!':f<.36?'준비!':'앉아!'):f<.46?'준비!':f>.84?'팔 내려!':'점프!',kind===2?sun:snow,ink,158)
      }
    }
  }
}
export const games=[rotors,hatch,buffet,gates,...advanced]
export const roundDuration=index=>index===2 ? 12 : 25
export function arcade(index,v,solo=false){
  const scores=[0,0],pop=[],game=games[index]
  const fields=scores.map((_,p)=>game.make(v,p,(n,x,y)=>{
    scores[p]=Math.max(0,scores[p]+n)
    pop.push({p,x,y,n,life:0});sound.play(n>1?'bonus':n>0?'hit':'miss',p)
  }))
  const duration=roundDuration(index)
  let tick=6
  return {
    duration,scores,
    update(dt,t,inputs){
      for(let i=pop.length-1;i>=0;i--){pop[i].life+=dt;if(pop[i].life>.76)pop.splice(i,1)}
      fields.forEach((f,p)=>f.update(dt,t,inputs[p]))
      const left=Math.ceil(duration-t)
      if(left<=5&&left<tick){tick=left;sound.play('tick')}
    },
    draw(c,t,inputs){
      c.save()
      for(let p=0;p<2;p++){
        c.save();c.translate(400*p,0)
        c.beginPath();c.rect(0,68,400,337);c.clip()
        c.save();fields[p].draw(c,t,inputs[p]);c.restore()
        for(let a of pop)if(a.p===p){
          c.globalAlpha=clamp((.76-a.life)*4)
          word(c,a.n===0?'실패':a.n>0?'+'+a.n:a.n,clamp(a.x,26,374),a.y-a.life*64,35,a.n>0?'#fff861':'#ff738a',5)
        }
        c.restore()
        badge(c,200+p*400,39,159,44,snow)
        box(c,125+p*400,21,53,36,accents[p],3)
        word(c,solo?(p?'봇':'나'):(p+1)+'P',152+p*400,40,26,p===1?ink:snow,0,46)
        word(c,String(scores[p]).padStart(2,'0'),229+p*400,41,41,ink)
      }
      for(let i=0;i<21;i++)rect(c,398,78+i*15,4,9,'#fff9')
      const left=Math.ceil(duration-t)
      badge(c,400,39,72,51,ink)
      word(c,left,400,40,42,left>5?sun:'#ff6474')
      rect(c,0,0,800,5,'#202756');rect(c,0,0,800*(1-t/duration),5,sun)
      c.restore()
    }
  }
}
