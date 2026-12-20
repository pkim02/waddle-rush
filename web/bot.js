import {steer} from './tracking.js'

// The rival rehearses the same cue sheets as the two-player games. Only its
// movement goes to the game, so collisions, timers and points use the same rules.
const fishLanes = [0,-1,1,0,1,1,-1,0,-1,1,0,0,1,-1,1,-1,-1,0,1,0,1,-1,0,-1,1]
const gaps = [-1,1,-1,-1,1,1,-1,1,-1,1,1,-1,-1]
const flags = ['121212121212','132123132312','124314234123','213123213132']
const serves = ['1212212112122121','1321232131321232','1242142141242141','1231213213212312312123']
const ledges = [0,-1,0,1,0,-1,1,0,1,-1,0,1,0,-1,0,1,-1,0,-1,1,0]
const green = [3.16,2.78,3.47,2.93,3.2]
const leftArm = 1, rightArm = 2, both = 3, crouch = 4
const between = (t,from,to) => t>=from && t<to
const wrongArm = target => target===leftArm ? rightArm : leftArm
const approach = (value,target,step) => value + Math.max(-step,Math.min(step,target-value))

// A permutation of twelve beats spreads lapses out across each round.
// Timing varies between cues but stays consistent across different frame rates.
const beat = n => (7*n+3)%12
const hesitation = n => .04*Math.sin(3.9*n+.8)

export function makeBot(index,variant,level=1) {
  const v=variant
  const tune=(easy,normal,hard)=>level===0 ? easy : level===2 ? hard : normal
  const precision=tune(5,8,11)
  const reaction=tune(.61,.43,.27)
  let x=0, squat=0, left=0, right=0
  // Summit Hop pauses its bounce clock while a missed landing is retried.
  let height=0, attempt=0, air=0, falling=0
  return function move(dt,t) {
    let direction=0, pose=0
    switch(index) {
      case 0: { // Chopper Catch
        const interval=v===0 ? 1.12 : .92
        // Crosswind drops fall more slowly. Let the previous fish clear
        // before changing lanes, even when frames are sparse.
        const switchAt=v===1 ? 2.12 : tune(2.03,1.98,1.94)
        const n=Math.max(0,1+Math.floor((t-switchAt)/interval))
        const target=fishLanes[n%fishLanes.length]
        direction=target
        if(beat(n)>=precision) {
          const decoy=(target+1+(n%2 ? 1 : 2))%3-1
          // Sometimes dodge too far and miss both targets.
          direction=v>=2 && beat(n)!==10 ? -target-decoy : decoy
        }
        break
      }
      case 1: { // Egg Pop
        if(v===3) {
          const cycle=tune(2.75,1.39,.96)
          const awake=t%5
          if(awake<2.87 && between(awake%cycle,.18,.18+cycle*.48)) pose=crouch
          break
        }
        const cycle=v===0 ? tune(3.02,1.91,1.24) : v===1 ? tune(3,2,2)*Math.PI/3.3 : tune(3.21,2.74,2.37)
        const n=Math.floor(t/cycle), local=t%cycle
        const onTime=beat(n)<(v===1 ? tune(3,5,10) : precision)
        // For Lucky Bounce begin rising just before the center of the meter.
        const start=v===1 ? cycle-1.03 : reaction
        const end=v===0 ? start+cycle*.46 :
          v===1 ? cycle-(onTime ? .17 : .47) : start+(onTime ? 1.5 : .91)
        if(between(local,start,end+hesitation(n))) pose=crouch
        break
      }
      case 2: { // Snack Flap
        if(v<2) {
          const cycle=tune(2.19,1.39,.92)
          const n=Math.floor(t/cycle)
          if(between(t%cycle,reaction,cycle*.75+hesitation(n)))
            pose=v===0 ? both : n%2 ? rightArm : leftArm
        } else if(v===2) {
          const local=t%tune(4.63,3.13,2.04)
          if(between(local,.26,.67) || between(local,1.16,1.57)) pose=both
        } else {
          const local=t%4.5
          if(local<2.45 && between(local%tune(2.65,1.24,.84),.14,.55)) pose=both
        }
        break
      }
      case 3: { // Ice Slalom
        const n=Math.floor(t/2), local=t%2
        const kind=v===3 ? [0,1,2,0,2,1][n%6] : v
        const correct=beat(n)<tune(7,9,11)
        const delay=reaction+hesitation(n)
        if(kind===0 && local>delay) direction=correct ? gaps[n] : -gaps[n]
        if(kind===1 && between(local,correct ? .63+delay : 1.61,1.88)) pose=crouch
        if(kind===2 && between(local,correct ? .88+delay*.67 : .31,1.65)) pose=both
        break
      }
      case 4: { // Flag Frenzy
        const pattern=flags[v], length=25/pattern.length
        const n=Math.min(pattern.length-1,Math.floor(t/length)), cue=+pattern[n]
        const target=v===3 ? [0,2,1,4][cue] : cue
        const fast=beat(n)<tune(1,5,9)
        if(between(t-n*length,(fast ? .36 : .88)+hesitation(n),1.67))
          pose=beat(n)<tune(7,10,11) ? target : wrongArm(target)
        break
      }
      case 5: { // Frost Freeze
        const n=Math.min(4,Math.floor(t/5)), local=t-n*5
        const kind=v===3 ? [0,2,1,0,2][n] : v
        const active=local-reaction
        if(active>=0 && local<green[n]+.12) {
          if(kind===0) direction=Math.floor(active/tune(.98,.64,.44))%2 ? 1 : -1
          if(kind===1 && active%tune(2.56,1.56,1.1)<.61) pose=crouch
          if(kind===2 && active%tune(1.87,1.12,.75)<.37) pose=both
        }
        // A late, stray gesture costs the same point as a human false start.
        if(n<tune(2,1,0) && between(local,green[n]+.66,green[n]+.99)) {
          if(kind===0) direction=1
          else pose=kind===1 ? crouch : both
        }
        break
      }
      case 6: { // Snow Volley
        const pattern=serves[v], interval=25/pattern.length
        const n=Math.min(pattern.length-1,Math.floor(t/interval))
        const target=+pattern[n]
        const contact=(n+1)*interval-.32
        const early=beat(n)<tune(1,4,9) ? 0 : .17
        const windup=target===crouch ? .13 : .08
        if(between(t,contact-early-windup+hesitation(n)*.35,contact+.14))
          pose=beat(n)<tune(6,9,11) ? target : wrongArm(target)
        break
      }
      case 7: { // Summit Hop
        const period=[1.35,1.24,1.58,1.50][v]
        if(falling) {
          falling+=dt
          if(falling>.46) falling=0
          break
        }
        air+=dt
        const next=height+1, target=ledges[next%ledges.length]
        const onCourse=beat(attempt)<precision
        if(air>reaction*.87+hesitation(attempt)) {
          direction=onCourse ? target : target===0 ? -1 : 0
          if(v===2 && next%3!==2) pose=crouch
          if(v===3 && target===0 && onCourse) pose=both
        } else direction=ledges[height%ledges.length]
        if(air>=period) {
          attempt++
          if(onCourse) { air-=period; height++ }
          else { air=0; falling=.001 }
        }
        break
      }
    }
    // Move the arms first and use the camera's actual steering thresholds.
    // Crouching and steering are independent on the red landing platforms.
    if(direction) pose |= direction<0 ? leftArm : rightArm
    squat=approach(squat,pose&crouch ? .91 : 0,dt*4)
    left=approach(left,pose&leftArm ? .86 : .04,dt*6)
    right=approach(right,pose&rightArm ? .86 : .04,dt*6)
    x=steer(left,right,x)
    return {x,squat,left,right,flap:(left+right)/2,ready:true}
  }
}
