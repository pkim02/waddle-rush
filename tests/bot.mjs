import assert from 'node:assert/strict'
import {makeBot} from '../public/bot.js'
import {steer} from '../public/tracking.js'
import {games,arcade} from '../public/arcade.js'

// Run the real two-player clock. Mirroring the controls into P1 confirms that
// the rival gets exactly the same points and penalties as a live player.
const rates=[15,24,30,60,120,'variable']
const varyingFrames=[.05,.014,.062,.027,.01,.033,.064]
const axes=['x','squat','left','right']
let rounds=0

function play(index,variant,level,rate) {
  const game=arcade(index,variant,true)
  assert.equal(game.duration,index===2?12:25)
  const bot=makeBot(index,variant,level)
  let previous=bot(0,0)
  let t=0, frame=0, activeFrames=0
  while (t<game.duration) {
    const duration=rate==='variable' ? varyingFrames[frame%varyingFrames.length] : 1/rate
    const dt=Math.min(duration,game.duration-t)
    t+=dt
    frame++
    const input=bot(dt,t)
    assert.equal(input.ready,true)
    assert.equal(input.x,steer(input.left,input.right,previous.x),'Bot must steer using its arms')
    assert.equal(input.flap,(input.left+input.right)/2)
    for(const axis of axes) {
      assert.ok(input[axis]>=(axis==='x' ? -1 : 0) && input[axis]<=1)
      if(axis!=='x') assert.ok(Math.abs(input[axis]-previous[axis])<=dt*6+1e-8,'Unexpected movement jump')
    }
    if (Math.max(Math.abs(input.x),input.left,input.right,input.squat)>.55) activeFrames++
    game.update(dt,t,[{...input,points:[]},input])
    assert.equal(game.scores[0],game.scores[1],'The bot must use normal scoring')
    previous=input
  }
  assert.ok(activeFrames>0)
  rounds++
  return game.scores[1]
}

const ranges=[]
assert.equal(games.length,8)
for (const [index,game] of games.entries()) {
  assert.equal(game.variants.length,4)
  for (const [variant,[name]] of game.variants.entries()) {
    const scores=[0,1,2].map(level=>rates.map(rate=>play(index,variant,level,rate)))
    const [easy,normal,hard]=scores
    assert.ok(Math.min(...easy)>0,name+' has an inactive rival')
    assert.ok(Math.max(...easy)<Math.min(...normal),name+' Easy and Normal overlap')
    assert.ok(Math.max(...normal)<Math.min(...hard),name+' Normal and Hard overlap')
    const [Easy,Normal,Hard]=scores.map(values=>{
      const low=Math.min(...values), high=Math.max(...values)
      assert.ok(high-low<=3,name+' is too sensitive to frame rate')
      return low===high ? String(low) : low+'–'+high
    })
    ranges.push({game:game.title,challenge:name,Easy,Normal,Hard})
  }
}
console.table(ranges)
console.log('Checked '+rounds+' rounds at '+rates.join(', ')+' fps.')

// Stress the real RAF cap and frames that straddle signal changes. A fixed
// sequence makes a cooldown or near-boundary difficulty regression repeatable.
let seed=1729
function step(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return .008+.092*seed/2**32
}
let stress=0
for(const [index,game] of games.entries())for(const [v,[name]] of game.variants.entries()){
  let previousMax=0
  for(const level of [0,1,2]){
    const totals=[]
    for(let sample=0;sample<16;sample++){
      const match=arcade(index,v,true), bot=makeBot(index,v,level)
      const points=Array(13).fill([.5,.5])
      let t=0
      while(t<match.duration){
        const dt=sample===0 ? .1 : step()
        t=Math.min(match.duration,t+dt)
        const input=bot(dt,t)
        match.update(dt,t,[{...input,points},input])
        assert.equal(match.scores[0],match.scores[1],name)
      }
      stress++
      totals.push(match.scores[1])
    }
    const low=Math.min(...totals), high=Math.max(...totals)
    assert.ok(low>previousMax,name+' difficulty bands overlap under load')
    assert.ok(high-low<=3,name+' timing spread exceeds three points under load')
    previousMax=high
  }
}
console.log('Checked '+stress+' additional rounds with 8–100 ms frame times.')
