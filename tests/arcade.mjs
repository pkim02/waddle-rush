import assert from 'node:assert/strict'
import {advanced} from '../public/advanced.js'
import {games} from '../public/arcade.js'
import {steer} from '../public/tracking.js'

// Korean labels retain the Latin keycaps so both players see their own keys.
for (const {title,variants} of games) {
  assert.match(title, /[가-힣]/)
  for (const [name,description,keys] of variants) {
    assert.match(name, /[가-힣]/)
    assert.match(description, /[가-힣]/)
    assert.doesNotMatch(description+keys, /엉덩|골반|좌우로 흔들/)
    assert.match(keys, /[가-힣]/)
    assert.match(keys, /\b[QWEASD]\b/)
    const second=keys.replace(/\b[QWEASD]\b/g,k=>({Q:'U',W:'I',E:'O',A:'J',S:'K',D:'L'})[k])
    assert.doesNotMatch(second, /[QWEASD]/)
  }
}

const zero={left:0,right:0,flap:0,squat:0,x:0};
for(const [game,entry] of advanced.entries()) for(const [v,[label,rule,hint]] of entry.variants.entries()) {
  const totals=[]
  for(const fps of [15,24,60]) {
    let lastDirection=0
    const points = [0,0,0], ids=[0,0,0], round=Array.from({length:3},(_,p)=>entry.make(v,p%2,(delta,x,y)=>{
      assert.ok(x>=0&&x<=400&&y>=74&&y<395)
      points[p]=Math.max(0,points[p]+delta)
      ids[p]++
    }))
    for(let j=0;j<=fps*25;j++){
      let t=j/fps, a={...zero}
      const arm=code=>{a.left=+(code&1);a.right=+!!(code&2);a.squat=+(code===4);a.flap=(a.left+a.right)/2}
      if(game===0){
        const sequence=['121212121212','132123132312','124314234123','213123213132'][v]
        const n=Math.max(0,Math.min(sequence.length-1,Math.floor((t-.29)/(25/sequence.length))))
        arm(v===3?[0,2,1,4][+sequence[n]]:+sequence[n])
      } else if(game===1) {
        const cycle=Math.min(4,Math.floor(t/5)), action=v===3?[0,2,1,0,2][cycle]:v
        if(t%5<2.7){
          const high=+((t%.86)>.43)
          if(action===0) a.x=high?1:-1
          if(action===1) a.squat=high
          if(action===2) arm(3*high)
        }
      } else if(game===2) {
        const seq=['1212212112122121','1321232131321232','1242142141242141','1231213213212312312123'][v]
        const period=25/seq.length
        const n=Math.min(seq.length-1,Math.floor(t/period))
        if (t-n*period>period-.38&&t-n*period<period-.15)arm(+seq[n])
      } else {
        const route=[0,-1,0,1,0,-1,1,0,1,-1,0,1,0,-1,0,1,-1,0,-1,1,0]
        const period=[1.35,1.24,1.58,1.50][v]
        const n=Math.floor(Math.max(0,t-.16)/period)+1
        a.x=route[n%route.length]
        if(v===2 && n%3!==2) arm(4)
        if(v===3 && a.x===0) arm(3)
      }
      // Keyboard player and arm-only steering player share the same targets.
      // The latter's direction must be physically achievable with that pose.
      const left = a.x<0 ? .76 : a.left ? .76 : .08
      const right = a.x>0 ? .76 : a.right ? .76 : .08
      const x = steer(left,right,lastDirection)
      lastDirection=x
      const motion={left,right,x,squat:.89*a.squat,flap:(left+right)/2,points:[]}
      if(game===3) assert.equal(motion.x,a.x,'Every ledge must be reachable with the required pose')
      round[0].update(1/fps,t,a)
      round[1].update(1/fps,t,motion)
      round[2].update(1/fps,t,zero)
    }
    assert.equal(points[0],points[1]);assert.equal(points[2],0)
    assert.equal(ids[0],ids[1])
    if(game===3) assert.equal(ids[1],Math.floor(25/[1.35,1.24,1.58,1.5][v]),'No missed landings')
    assert.ok(points[0]>9);assert.ok(rule.length<=94)
    totals.push(points[0])
  }
  console.log(label,rule.length,hint,totals)
}

// Both down and both up center the penguin, but only a raised pair can
// collect the gold fish. Verify the player can recover on the next bounce.
for(const fps of [15,24,60]){
  const awards=[]
  const climb=advanced[3].make(3,0,delta=>awards.push(delta))
  let previous=0
  for(let step=1;step<=5.3*fps;step++){
    const t=step/fps
    const left=t<1.7 || t>3.6 ? .8 : .08
    const right=t>3.6 ? .8 : .08
    const x=steer(left,right,previous)
    previous=x
    climb.update(1/fps,t,{x,left,right,flap:(left+right)/2,squat:0})
    if(t>3.1 && t<3.5) assert.deepEqual(awards,[1])
  }
  assert.deepEqual(awards,[1,2])
}

// Edge-triggered gestures occasionally straddle the end of a cooldown.
function replay(game,variant,fps,end,pose) {
  const events=[]
  const lane=games[game].make(variant,0,n=>events.push(n))
  let x=0
  for(let j=0;j<=fps*end;j++){
    const t=j/fps
    const a={...zero,...pose(t)}
    x=steer(a.left,a.right,x)
    lane.update(1/fps,t,{...a,x,flap:(a.left+a.right)/2})
  }
  return events
}
for(const fps of [10,15,24,30,60,120]){
  const fast=t=>+((t+.001)%.3>=.1)
  const flaps=replay(5,2,fps,3,t=>({left:fast(t),right:fast(t)}))
  assert.deepEqual(flaps,Array(10).fill(1),'Every rapid flap must count at '+fps+' fps')
  const squats=replay(5,1,fps,3,t=>({squat:+((t+.001)%.4>=.1)}))
  assert.deepEqual(squats,Array(8).fill(2))
  assert.deepEqual(replay(5,0,fps,25,()=>({left:1})),[1],'A held arm earns no repeat points')
  const contact=2*25/16-.32
  const double=skew=>replay(6,1,fps,3.1,t=>({left:+(t>contact-skew),right:+(t>contact+.105)}))
  assert.deepEqual(double(.18),[2],'Both arms were lifted in the live ring')
  assert.deepEqual(double(.9),[],'Pre-holding one arm must not count')
  const alternate=t=>+((t+.001)%.4<.2)
  const bites=replay(2,1,fps,3,t=>({left:alternate(t),right:1-alternate(t)}))
  assert.deepEqual(bites,Array(15).fill(1),'Direct arm changes must survive a low frame rate')
}
// A missing wrist and elbow report .43 even if a player has not moved.
const redPose=t=>{
  const hidden=t>=4.2&&t<4.6
  const points=Array(13).fill([.5,.5])
  if(hidden) points[3]=points[5]=null
  return {left:hidden?.43:0,points}
}
assert.deepEqual(replay(5,2,15,4.9,redPose),[])
assert.deepEqual(replay(5,2,15,4.9,t=>({...redPose(t),right:t>4.6?1:0})),[-1])
console.log('Rapid gestures, missed detections, held poses and staggered volleys passed.')
