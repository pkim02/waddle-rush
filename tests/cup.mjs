import {strict as assert} from 'node:assert'
import {games,arcade,roundDuration} from '../public/arcade.js'
import {steer} from '../public/tracking.js'

// Reproduce real control inputs at the arcade boundary. The motion proxy samples
// at 15 Hz, with finite body movement speed, delayed camera updates and no
// assumption that arms reach exactly 0 or 1. No camera or browser needed.
const neutral = {x:0,squat:0,left:0,right:0,flap:0}
const sidePath = [0,-1,1,0,1,1,-1,0,-1,1,0,0,1,-1,1,-1,-1,0,1,0,1,-1,0,-1,1]
const gates = [0,1,0,0,1,1,0,1,0,1,1,0,0,1,0,0,1]
const high = (x,lo,hi) => +(x>=lo && x<hi)
const arms = n => ({left:n,right:n})
function desired(id,v,t,motion) {
  switch (id) {
    case 0: {
      const every = v===0 ? 1.12 : .92
      // Steer once the previous drop is out of reach.
      const which = Math.max(0,Math.floor((t-(motion ? 1.835 : 1.98))/every)+1)
      return {x:sidePath[which%sidePath.length]}
    }
    case 1: {
      const beat = 2*Math.PI/3.3
      if (v===0) return {squat: high(t%1.42,.25,.94)}
      if (v===1) return {squat: high((t+(motion?.22:0))%beat,.88,beat)}
      if (v===2) return {squat: high(t%2.44,.24,1.79)}
      return {squat: high(t%5,.24,.89) || high(t%5,1.63,2.26)}
    }
    case 2: {
      const cycle = .97
      const n = Math.floor(t/cycle), up = high(t%cycle,.1,.54)
      if(v===1) return n%2 ? {right:up} : {left:up}
      if(v===2) return arms(high(t%.72,.04,.37))
      if(v===3) return arms(high(t%4.5,.06,.42) || high(t%4.5,.85,1.19) || high(t%4.5,1.64,2))
      return arms(up)
    }
    case 3: {
      const n=Math.floor(t/2), time=t%2
      const action= v===3 ? [0,1,2,0,2,1][n%6] : v
      if(action===0) return {x:gates[n] ? 1 : -1}
      if(action===1) return {squat: high(time,.94,1.82)}
      return arms(high(time,1.03,1.63))
    }
  }
}
function controls(script, motion) {
  let a={...neutral}, frame=0
  return t => {
    if(!motion) a={...neutral,...script(t)}
    else while (frame/15<=t) {
      const sample = { ...neutral, ...script(Math.max(0,frame++/15-.05)) }
      // A movement plan becomes left/right arm heights before processing.
      // The player never directly controls x on the simulated camera path.
      if(sample.x<0) sample.left=1
      if(sample.x>0) sample.right=1
      for (const axis of ['left','right','squat']) {
        const target = axis==='squat' ? .87*sample.squat : .11+.64*sample[axis]
        const maxStep = axis==='squat' ? .25 : .24
        a[axis]+=Math.max(-maxStep,Math.min(maxStep,target-a[axis]))
      }
    }
    if(motion) a.x=steer(a.left,a.right,a.x)
    a.flap=(a.left+a.right)/2
    return {...a}
  }
}
function run(id,v,script,{fps=60,motion=false}={}) {
  const game = arcade(id,v), input = controls(script,motion)
  const ledger=[]
  let score=0,t=0
  const observed=games[id].make(v,0,(delta,x,y)=>{
    assert.ok(Number.isInteger(delta) && Number.isFinite(x) && Number.isFinite(y))
    score=Math.max(0,score+delta)
    ledger.push({delta,time:t})
  })
  assert.equal(game.duration,id===2 ? 12 : 25)
  assert.equal(game.duration,roundDuration(id))
  for(let j=1;j<=fps*game.duration;j++) {
    t=j/fps
    const a=input(t)
    game.update(1/fps,t,[{...a},{...a}])
    observed.update(1/fps,t,a)
    assert.equal(game.scores[0],game.scores[1],games[id].title+' parity at '+t)
    assert.equal(game.scores[0],score,games[id].title+' score at '+t)
  }
  return {score,ledger,hits:ledger.filter(e=>e.delta>0).length,loss:ledger.filter(e=>e.delta<0).length}
}
const report=[]
for(let id=0;id<4;id++)for(let v=0;v<4;v++) {
  const name=games[id].variants[v][0]
  const row={name}
  for(const motion of [false,true]) {
    const out=[]
    for (const fps of [15,24,60]){
      const {score,ledger,hits,loss}=run(id,v,t=>desired(id,v,t,motion),{fps,motion})
      assert.ok(score>=8,name+' score '+score+' at '+fps+' fps motion='+motion)
      assert.ok(hits>=7,name+' gesture cycles')
      assert.equal(loss,0,name+' unexpected penalty '+JSON.stringify(ledger.filter(e=>e.delta<0)))
      if(id===1 && (v===1 || v===2)) assert.ok(score>=hits*2.5,name+' meter bonus')
      if(id===3) assert.equal(hits,12,name+' all obstacles')
      out.push(score)
    }
    row[motion?'simulatedMotion':'keyboard']=out.join('/')
  }
  row.idle=run(id,v,()=>neutral).score
  if(id!==0)assert.equal(row.idle,0,name+' idle gain')
  report.push(row)
}
console.table(report)
console.log('Columns show 15/24/60 fps. All deliberate controls score, paired players agree on every frame, no penalties.')
const flap=t=>high(t%.94,.1,.51)
// Follow the live instructions rendered by the game with a 300ms reaction time.
const cues=[]
for (const v of [1,2]){
  const cue = v===1 ? '앉아!' : '점프!'
  const gate=games[3].make(v,0,()=>{})
  let onset
  for(let i=0;i<120;i++){
    const t=i/60
    const c=new Proxy({fillText(text){if (text===cue) onset=t}},{
      get(o,k){return o[k] ?? (()=>{})}
    })
    gate.draw(c,t,neutral)
    if (onset!==undefined) break
  }
  assert.ok(onset!==undefined,'Missing cue '+cue)
  for(const motion of [false,true]) {
    const script=t=>{
      const trigger=high(t%2,onset+.30,1.84)
      return v===1 ? {squat:trigger} : arms(trigger)
    }
    const scores=[15,24,60].map(fps=>run(3,v,script,{motion,fps}).score)
    assert.deepEqual(scores,[24,24,24])
    cues.push({cue,onset,trigger:onset+.30,control:motion?'motion':'keyboard',scores:scores.join('/')})
  }
}
console.table(cues)
assert.equal(run(2,1,t=>arms(flap(t))).hits,0,'Odd Wings requires separate arms')
// One fully raised arm and a low arm can average above .55. It is still
// steering and must never be mistaken for a two-arm jump.
assert.equal(run(3,2,t=>({left:high(t%2,1.05,1.68),right:.23})).hits,0)
assert.equal([0,1,2].reduce((t,index)=>t+roundDuration(index),0),62)


// The timed egg instruction must agree with the scoring window.
function chargingCues(variant,t) {
  const lane=games[1].make(variant,0,()=>{})
  const m={...neutral,squat:1}, labels=[]
  for(let j=0;j<=Math.floor(60*t);j++) lane.update(1/60,j/60,m)
  const c=new Proxy({fillText(s){labels.push(s)}},{get:(o,key)=>o[key]??(()=>{})})
  lane.draw(c,t,m)
  return labels
}
assert.ok(chargingCues(1,.45).includes('그대로!'))
assert.ok(chargingCues(1,.95).includes('일어나!'))
assert.ok(chargingCues(2,1.5).includes('일어나!'))
assert.ok(chargingCues(2,2.2).some(s=>s.includes('시간 초과')))
