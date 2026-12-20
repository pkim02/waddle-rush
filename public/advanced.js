import {actor} from './live.js'
import {ink, blue, sun, pink, ice, snow, accents, clamp, rect, box, badge, word,
  ellipse, penguin, sparkle, flag, thorn, snowball, platform, flake, fish} from './art.js'

const mint = '#41efae'
const rest = {x:0, left:0, right:0, squat:0, flap:0}
const sides = [-1,1]
const up = a => a >= .56
const down = a => a <= .27
const both = a => up(a.left) && up(a.right)
const lowered = a => down(a.left) && down(a.right)
const playerPose = (a,t) => ({left:a.left, right:a.right, squat:a.squat, t})
const laneX = i => 200 + 109 * i

function stamp(c, label, y, color=snow, width=150) {
  badge(c,200,y,width,31)
  word(c,label,200,y-1,27,color,0,width-12)
}
function meter(c,x,y,w,percent,color) {
  box(c,x-w/2-2,y-2,w+4,10,ink,2)
  if (percent > 0) rect(c,x-w/2,y,w*clamp(percent),6,color)
}
function burst(c,x,y,age,scale=1) {
  if (age < 0 || age >= .47) return
  const f = age/.47
  for (let i=0;i<7;i++) {
    const a = Math.PI*2*i/7 + f*.25
    const r = (12 + 46*Math.sqrt(f))*scale
    sparkle(c,x+Math.cos(a)*r,y+Math.sin(a)*r,(1.45-f)*scale)
  }
}
function arrow(c,x,y,dir,color,z=1) {
  c.save()
  c.translate(Math.round(x),Math.round(y))
  c.rotate(dir*Math.PI/2)
  c.scale(z,z)
  for (const k of [2,0]) {
    const col = k ? ink : color
    for (let j=0;j<4;j++) rect(c,-2-3*j-k,-10+3*j-k,4+6*j+2*k,4+2*k,col)
    rect(c,-5-k,1-k,10+2*k,10+2*k,col)
  }
  c.restore()
}

// The tips of the two fabric flags always refer to screen sides.
function coach(c,x,y,z,t,pose,p=0) {
  const crouched = pose === 4
  for (const s of sides) {
    const raised = !!(pose & (s<0 ? 1 : 2))
    c.save()
    c.translate(x,y + (crouched ? 7*z : 0))
    c.scale(s*z,z)
    c.translate(13,raised ? -3 : 2)
    c.rotate(raised ? .21 : crouched ? 1.39 : 1.73)
    flag(c,0,-21,1.22,s<0 ? 0 : 1)
    c.restore()
  }
  penguin(c,x,y,z,p,{face:1, t, left:pose&1 ? .84 : .08, right:pose&2 ? .84 : .08, squat:+crouched})
}
function matches(a, pose) {
  if (pose===4) return up(a.squat)
  return down(a.squat) && (pose&1 ? up : down)(a.left) && (pose&2 ? up : down)(a.right)
}

const flags = {
  title:'깃발 따라 하기',
  variants:[
    ['깃발 연습','깃발이 올라간 쪽 팔만 드세요. 빠르게 맞히면 점수가 2배!','Q 왼팔 · E 오른팔'],
    ['두 깃발','깃발 따라 팔을 드세요. 두 깃발이 올라가면 양팔!','Q 왼팔 · E 오른팔 · W 양팔'],
    ['코치 따라 하기','깃발이 올라간 쪽 팔을 드세요. 코치가 앉으면 같이 앉아요!','Q 왼팔 · E 오른팔 · W 양팔 · S 앉기'],
    ['청개구리','깃발과 반대쪽 팔을 드세요. 두 깃발이 올라가면 앉아요!','Q 왼팔 · E 오른팔 · S 앉기']
  ],
  make(v,p,add) {
    const pattern = ['121212121212','132123132312','124314234123','213123213132'][v]
    let index = -1, target = 0, hold = 0, got = false, scored = -1, previous = 0
    const length = 25/pattern.length
    return {
      update(dt,t,a=rest) {
        const n = Math.min(pattern.length-1,Math.floor(t/length))
        if (index!==n) {
          index = n
          const cue = +pattern[index]
          target = v===3 ? [0,2,1,4][cue] : cue
          got = false
          hold = 0
        }
        if (previous && !matches(a, previous)) previous = 0
        if (!got) {
          hold = !previous && matches(a,target) ? hold + dt : 0
          if (hold >= .17) {
            got = true
            previous = target
            scored = t
            add(t-index*length < .86 ? 2 : 1,323,300)
          }
        }
      },
      draw(c,t,a=rest) {
        c.save()
        const n = Math.max(index,0)
        const cue = +pattern[n]
        const help = v===3 ? cue===3 ? '앉아!' : '반대쪽!' : ['','왼팔!','오른팔!','양팔!','앉아!'][cue]
        const remain = 1-(t-n*length)/length
        platform(c,200,194,128)
        coach(c,200,154+Math.sin(t*4.5)*1.8,2.38,t,cue,1-p)
        stamp(c,got ? '정답!' : help,227,got ? mint : sun)
        meter(c,200,251,140,remain,remain<.25 ? pink : ice)
        platform(c,200,378,186)
        ellipse(c,200,377,48,4,'#80c4e8')
        if(a.sprite)actor(c,p,a,t,200,332+18*a.squat,.43)
        else penguin(c,200,325,3.2,p,{...playerPose(a,t),happy:got})
        for (const s of sides) {
          const a1 = s<0 ? a.left : a.right
          const active = up(a1)
          arrow(c,200+91*s,331-a1*34,active ? 0 : 2,active ? accents[s<0 ? 0 : 1] : snow,1.22)
        }
        burst(c,200,320,t-scored,1.35)
        c.restore()
      }
    }
  },
  cover(c,t) {
    c.save()
    platform(c,80,67,86)
    coach(c,80,41,1.54,t,[1,3,2,3][Math.floor(t*1.5)%4])
    c.restore()
  }
}

// Amber is a grace period. Red checks displacement from a frozen pose, so
// small camera jitter can't steadily accumulate into a movement penalty.
function traffic(c,x,y,z,phase) {
  c.save()
  c.translate(x,y)
  c.scale(z,z)
  badge(c,0,0,107,37)
  for (let i=0;i<3;i++) {
    const x1 = (i-1)*34
    const live = phase===i
    ellipse(c,x1,0,14,14,live ? snow : blue)
    ellipse(c,x1,0,12,12,live ? [mint,sun,pink][i] : '#192864')
    if (live) rect(c,x1-6,-7,5,4,snow)
  }
  c.restore()
}
const freeze = {
  title:'그대로 멈춰라',
  variants:[
    ['왼팔 오른팔','초록불엔 한 팔씩 번갈아! 노란불엔 멈추고 빨간불엔 얼음!','A / D 번갈아 누르기'],
    ['앉고 서기','초록불엔 앉았다 일어나세요. 노란불에 멈추고 빨간불엔 얼음!','S 앉기 · 떼면 일어서기'],
    ['날갯짓','초록불엔 양팔을 파닥! 노란불엔 멈추고 빨간불엔 얼음!','W 양팔 들기 · 떼면 내리기'],
    ['동작 바꾸기','초록불엔 동작 따라 하기! 노란불엔 멈추고 빨간불엔 얼음!','A / D 번갈아 · S 앉기 · W 양팔']
  ],
  make(v,p,add) {
    let round = -1, phase = 0, action = 0, progress = 0, last = 0, moved = false
    let locked = null, caught = false, hit = -1, next = 0, slide = 0, priorSide = 0
    return {
      update(dt,t,a=rest) {
        slide += (a.x-slide)*(1-Math.exp(-dt*15))
        const cycle = Math.min(4,Math.floor(t/5))
        const local = t-5*cycle
        const green = [3.16,2.78,3.47,2.93,3.2][cycle]
        const side = a.x<-.52 ? -1 : a.x>.52 ? 1 : 0
        if (cycle!==round) {
          round = cycle
          moved = caught = false
          locked = null
          action = v===3 ? [0,2,1,0,2][round] : v
          // Carry a held arm through red without scoring it again on green.
          last = action===0 ? priorSide : 0
        }
        priorSide=side
        phase = local<green ? 0 : local<green+.56 ? 1 : 2
        progress = phase===0 ? 1-local/green : phase===1 ? 1-(local-green)/.56 : (5-local)/(4.44-green)
        if (phase===0) {
          let move = 0
          if (action===0) move = side
          if (action===1) move = up(a.squat) ? 1 : down(a.squat) ? -1 : 0
          if (action===2) move = both(a) ? 1 : lowered(a) ? -1 : 0
          // Always re-arm on release, even during a scoring cooldown.
          if (move && move!==last && (t>=next || (action!==0 && move===-1))) {
            if (action===0 || (move===1 && last===-1)) {
              moved = true
              hit = t
              add(action===1 ? 2 : 1,a.x>0 ? 87 : 313,299)
              next = t + (action===1 ? .33 : .21)
            }
            last = move
          }
        } else if (phase===2) {
          if (!locked) locked = {}
          // Camera steering is discrete. Judge the underlying arm movement
          // so jitter around a steering threshold cannot break a freeze.
          const axes = a.points ? ['left','right','squat'] : ['left','right','squat','x']
          if (!caught) for (const k of axes) {
            // Ignore a missing arm both when setting and comparing the pose.
            const arm=k==='left' ? 0 : k==='right' ? 1 : -1
            if (arm>=0 && a.points?.length && !a.points[3+arm] && !a.points[5+arm]) continue
            locked[k]??=a[k]
            if (Math.abs(locked[k]-a[k])>(k==='x'?.56:.42)) {
              caught = true
              add(-1,a.x>0 ? 87 : 313,299)
              break
            }
          }
        }
      },
      draw(c,t,a=rest) {
        c.save()
        const x = 200+slide*108
        const message = phase===0 ? ['팔 번갈아!','앉고 서기!','양팔 파닥!'][action] : phase===1 ? '멈춰!' : caught ? '걸렸다!' : '얼음!'
        const color = [mint,sun,pink][phase]
        traffic(c,200,119,1.75,phase)
        stamp(c,message,180,phase===2 ? snow : color)
        meter(c,200,205,140,progress,color)
        platform(c,200,367,330)
        ellipse(c,x,366,51,4,'#84cede')
        if (phase===2 && !caught) {
          box(c,x-64,238,128,122,blue,12)
          box(c,x-60,242,120,114,ice,10)
          box(c,x-53,248,106,99,'#60cfee',8)
          rect(c,x-42,245,45,4,snow)
        }
        if(a.sprite)actor(c,p,a,t,x,306+23*a.squat,.55)
        else penguin(c,x,308,3.55,p,{...playerPose(a,t),walk:phase===0 ? Math.abs(a.x) : 0,
          happy:t-hit<.28,hurt:caught})
        if (phase===2 && !caught) {
          for (const s of sides) flake(c,x+52*s,298+s*46,2)
        } else if (phase===0) {
          if (action===0) {
            for (const s of sides) arrow(c,200+s*145,234,s,s===last ? ice : sun,1.23)
          } else {
            const dir = (last===1)===(action===1) ? 0 : 2
            for (const s of sides) arrow(c,clamp(x+95*s,30,370),273+4*Math.sin(t*7),dir,sun,1.3)
          }
        }
        if (moved && phase===0) burst(c,x,302,t-hit,1.3)
        c.restore()
      }
    }
  },
  cover(c,t) {
    c.save()
    const green = t%3<1.9
    platform(c,80,68,112)
    traffic(c,80,14,.62,green ? 0 : 2)
    penguin(c,80+(green ? Math.sin(t*6)*20 : 0),47,1.28,1,{t,left:green?.84:0,right:green?.84:0,walk:+green})
    if (!green) for (const s of sides) flake(c,80+34*s,44+s*8,1.5)
    c.restore()
  }
}

function ring(c,x,y,active) {
  ellipse(c,x,y,30,30,ink)
  ellipse(c,x,y,27,27,active ? mint : ice)
  ellipse(c,x,y,20,20,blue)
  ellipse(c,x,y,16,16,'#3e70c9')
}
function volleyBall(c,x,y,z,danger,t) {
  for(let i=1;i<=3;i++) {
    const r = (5-i)*z*.65
    rect(c,x-r,y-(13+6*i)*z,r*2,r*2,danger ? '#ae63f0' : snow)
  }
  if (danger) thorn(c,x,y,z,t)
  else snowball(c,x,y,z)
}
const volley = {
  title:'눈덩이 치기',
  variants:[
    ['한 개씩','눈덩이가 고리에 닿으면 그쪽 팔을 들었다 내리세요.','Q 왼쪽 치기 · E 오른쪽 치기'],
    ['한 개? 두 개?','고리에 닿으면 한 개는 한 팔로, 두 개는 양팔로 치세요!','Q 왼팔 · E 오른팔 · W 양팔'],
    ['복어 피하기','눈덩이는 한 팔로 치고 복어는 앉아서 피해요. 맞으면 1점 감점!','Q 왼팔 · E 오른팔 · S 앉기'],
    ['눈보라','눈덩이가 고리에 닿을 때 치고 얼른 팔을 내려요!','Q 왼팔 · E 오른팔 · W 양팔']
  ],
  make(v,p,add) {
    // The same clock, serve pattern and contact window apply to both lanes.
    const serves = ['1212212112122121','1321232131321232','1242142141242141','1231213213212312312123'][v]
    const step = 25/serves.length
    const window = v===3 ? .235 : .285
    let index = 0, offset = -1, result = 0, strike = -1, bonus = false, armed = false
    const rise = [-2,-2], ready = [false,false]
    return {
      update(dt,t,a=rest) {
        const n = Math.min(serves.length-1,Math.floor(t/step))
        if (index!==n) {
          // Account for a miss even if a slow frame crosses the next serve.
          if (!result && serves[index]==='4') add(-1,200,240)
          index=n
          result=0
          armed=false
        }
        const target = +serves[index]
        offset = t-(index*step+step-.32)
        if (lowered(a) && down(a.squat)) armed=true
        for (let i=0;i<2;i++) {
          const amount = i ? a.right : a.left
          if (down(amount)) ready[i]=true
          if (ready[i] && up(amount)) {
            ready[i]=false
            rise[i]=t
          }
        }
        if (result) return
        // A staggered pair is valid if both lifts are inside the ring.
        const firstRise=Math.min(...rise)
        const pair=both(a) && (t-firstRise<.24 || firstRise>=t-offset-window)
        const hit = [false, up(a.left) && down(a.right) && t-rise[0]<.12,
          up(a.right) && down(a.left) && t-rise[1]<.12, pair, up(a.squat)][target]
        if (Math.abs(offset)<=window && hit && armed && (target===4 || down(a.squat))) {
          result=1
          strike=t
          bonus = target===3 || Math.abs(offset)<.115
          add(bonus ? 2 : 1,200,226)
        } else if (offset>window) {
          result=-1
          if (target===4) add(-1,200,240)
        }
      },
      draw(c,t,a=rest) {
        c.save()
        const target = +serves[index]
        const danger = target===4
        const live = Math.abs(offset)<=window
        const label = result===1 ? bonus ? '완벽해!' : '좋았어!' : result<0 ? '아깝다!' :
          !armed ? '차렷!' : danger ? '앉아!' : live ? '지금!' : ['','왼팔!','오른팔!','양팔!'][target]
        platform(c,200,379,215)
        const active = !result && live
        for (const s of sides) ring(c,200+78*s,257,active && !!(target & (s<0?1:2)))
        if(a.sprite)actor(c,p,a,t,200,295+35*a.squat,.7)
        else penguin(c,200,325,3.23,p,{...playerPose(a,t),happy:result===1,hurt:result<0})
        const positions = danger ? [0] : target===3 ? [-1,1] : [target===1?-1:1]
        for (const s of positions) {
          const x = 200+s*78
          const flight = 1 + offset/(step-.32)
          const y = 145 + 112*flight*flight
          if (!result) volleyBall(c,x,y,2.2,danger,t)
          if (result===1) burst(c,x,257,t-strike,1.02)
        }
        stamp(c,label,97,result>0 ? mint : danger ? pink : live ? sun : snow,137)
        c.restore()
      }
    }
  },
  cover(c,t) {
    c.save()
    platform(c,80,69,85)
    penguin(c,80,48,1.27,0,{t,left:.79,right:.79,happy:true})
    for (const s of sides) {
      const time = (t+.18*s)%1
      volleyBall(c,80+34*s,35-Math.abs(Math.sin(time*Math.PI))*22,1.07,false,t)
    }
    c.restore()
  }
}

const summit = {
  title:'빙산 점프',
  variants:[
    ['정상을 향해','다음 발판 쪽 팔만 드세요. 양팔을 내리면 가운데로 가요.','A / D 이동 · 떼면 가운데로'],
    ['떠다니는 얼음','발판 쪽 팔만 드세요. 한가운데 착지하면 2배!','A / D 이동 · 떼면 가운데로'],
    ['사뿐히 착지','발판 쪽 팔만 드세요. 빨간 발판엔 앉고 파란 발판엔 서세요.','A / D 이동 · S 앉기'],
    ['황금 물고기','옆으로 갈 땐 한 팔만, 가운데 황금 물고기엔 양팔!','A / D 이동 · W 양팔 들기']
  ],
  make(v,p,add) {
    const route = [0,-1,0,1,0,-1,1,0,1,-1,0,1,0,-1,0,1,-1,0,-1,1,0]
    const period = [1.35,1.24,1.58,1.50][v]
    const width = v===1 ? 74 : 94
    const direction = n => route[n%route.length]
    // Both raised arms always steer to the center. Gold must be reachable
    // with that single gesture, without also asking for a lateral input.
    const special = n => n>0 && (v===2 ? n%3!==2 : v===3 && direction(n)===0)
    const center = (n,t) => laneX(direction(n)) + (v===1 && n>0 ? Math.sin(t*3.1+n*1.5)*31 : 0)
    let level=0, x=200, age=0, hit=-2, falling=0, fallX=0, scroll=0
    const acceptable = a => {
      if (v===2) return special(level+1) ? up(a.squat) : down(a.squat)
      if (v===3) return special(level+1) ? both(a) : !both(a)
      return true
    }
    return {
      update(dt,t,a=rest) {
        if (falling) {
          falling+=dt
          if (falling>.46) {
            falling=0
            x=center(level,t)
            age=0
          }
          return
        }
        // Absolute steering keeps neutral, full left and full right reachable
        // with either keyboard controls or a single raised arm.
        x+=(laneX(a.x)-x)*(1-Math.exp(-dt*13))
        scroll = Math.max(0,scroll-dt/.35)
        age+=dt
        if (age>=period) {
          const target=center(level+1,t)
          if (Math.abs(x-target)<=width/2+4 && acceptable(a)) {
            age-=period
            level++
            hit=t
            scroll=1
            const perfect = v===1 && Math.abs(x-target)<=20
            add(special(level) || perfect ? 2 : 1,x,226)
          } else {
            falling=.001
            fallX=x
          }
        }
      },
      draw(c,t,a=rest) {
        c.save()
        const next=level+1
        const aim=center(next,t)
        const ready = Math.abs(x-aim)<=width/2+4 && acceptable(a)
        const hint = falling ? '다시 도전!' : v===2 ? special(next) ? '앉아!' : '일어나!' :
          v===3 && special(next) ? '양팔 들어!' : ['왼팔!','가운데!','오른팔!'][direction(next)+1]
        const color = special(next) ? v===3 ? sun : pink : ice
        stamp(c,hint,102,falling ? snow : ready ? mint : color,164)
        if (v>=2 && !falling) arrow(c,200+112*(direction(next)||1),102,direction(next)||2,color,1.1)
        meter(c,200,127,152,1-clamp(age/period),ready ? mint : sun)
        const offset = 92*scroll*scroll*(3-2*scroll)
        c.save()
        c.beginPath()
        c.rect(0,141,400,252)
        c.clip()
        for (let j=3;j>=-1;j--) {
          const n=level+j
          const y=367-92*j-offset
          if (n<0 || y>395 || y<125) continue
          const px=center(n,t)
          const w=n>0 ? width : 117
          c.globalAlpha = j>1 ? .68 : 1
          platform(c,px,y,w)
          if (v===1 && n>0) rect(c,px-20,y+4,40,6,sun)
          if (special(n)) {
            const shade=v===3 ? sun : pink
            rect(c,px-w/2+1,y+4,w-2,6,shade)
            for(let k=-1;k<=1;k++) rect(c,px+k*18-3,y+4,6,5,snow)
            if(v===3 && n>level) fish(c,px,y-20,1.39,true)
          }
          if(j===1 && !falling) {
            for(const s of sides) arrow(c,px+s*(w*.5-5),y-18+Math.sin(7*t)*3,2,ready ? mint : color,.79)
          }
        }
        c.globalAlpha=1
        const u=clamp(age/period)
        const foot=falling ? 275+falling*288 : 367-offset-92*u-4*83*u*(1-u)
        const pos=falling ? fallX : x
        if(a.sprite)actor(c,p,a,t,pos,foot-43+9*a.squat,.28)
        else penguin(c,pos,foot-33,2.02,p,{
          ...playerPose(a,t),left:v===3 ? a.left : .3+Math.sin(u*Math.PI)*.48,
          right:v===3 ? a.right : .3+Math.sin(u*Math.PI)*.48,
          face:x>aim ? -1 : 1,happy:t-hit<.48,hurt:!!falling
        })
        burst(c,center(level,t),361-offset,t-hit,.82)
        c.restore()
        c.restore()
      }
    }
  },
  cover(c,t) {
    c.save()
    platform(c,33,65,48)
    platform(c,121,48,53)
    const u=.5-.5*Math.cos(t*3.7)
    penguin(c,33+88*u,48-17*u-22*Math.abs(Math.sin(t*3.7)),1.06,1,
      {t,face:Math.sin(t*3.7)<0 ? -1 : 1,left:.71,right:.71})
    sparkle(c,143,20+4*Math.sin(t*5),1.17)
    c.restore()
  }
}

export const advanced = [flags, freeze, volley, summit]
