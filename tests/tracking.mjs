// Reproduce camera landmarks and worker timing, including delayed and missing
// detections. No browser, camera, model runtime, network or external packages.
import assert from 'node:assert/strict'
import {Tracker} from '../public/tracking.js'
import {arcade} from '../public/arcade.js'

let time = 0, worker, requests = 0
const video = {readyState:2, videoWidth:960, videoHeight:540, currentTime:0, play:async()=>{}}
const clock = {now:()=>time}
const tracks = []
const camera = async options => {
  assert.equal(options.audio, false)
  requests++
  const track = {stopped:false, stop(){this.stopped=true}}
  tracks.push(track)
  return {getTracks:()=>[track]}
}
class TestWorker {
  constructor(){worker=this}
  postMessage(data){
    if ('solo' in data) queueMicrotask(()=>this.onmessage({data:{ready:true}}))
    else this.pending=data
  }
  terminate(){this.stopped=true}
  emit(landmarks,stamp=time){
    this.onmessage({data:{landmarks,time:stamp,aspect:16/9}})
  }
}
Object.defineProperties(globalThis,{
  performance:{value:clock, configurable:true},
  navigator:{value:{mediaDevices:{getUserMedia:camera}}, configurable:true},
  Worker:{value:TestWorker},window:{value:globalThis},OffscreenCanvas:{value:class{}},
  createImageBitmap:{value:async()=>({close(){}})}
})
// Mirrored screen coordinates. The camera input itself must be unmirrored.
function pose(x,{left=-1,right=-1,squat=0,lean=0,hidden=[]}={}){
  const points=[]
  function mark(i,u,v){
    points[i]={x:1-u,y:v,visibility:hidden.includes(i)?.02:.98,presence:.97}
  }
  mark(0,x,.20+squat+lean)
  for(let s=0;s<2;s++){
    const dir=s===0?-1:1
    const arm=s===0?left:right
    const y=.31+squat+lean
    mark(11+s,x+.05*dir,y)
    mark(13+s,x+.092*dir,y-.12*arm)
    mark(15+s,x+.14*dir,y-.22*arm)
    mark(23+s,x+.032*dir,.53+squat)
    mark(25+s,x+.04*dir,.745+squat*.14)
    mark(27+s,x+.042*dir,.93)
  }
  return points
}

const tracker=new Tracker()
for(const fps of [6,10,15,30]){
  const dt=1000/fps
  await tracker.start(video)
  let rounds,elapsed
  const p1=pose(.25), p2=pose(.75)
  function samples(a,b,n=1){
    let slots
    for(let i=0;i<n;i++){
      time+=dt
      const detections=[a,b].filter(Boolean)
      if(i%2===0)detections.reverse()
      worker.emit(detections)
      slots=tracker.update(time)
      if(rounds && slots.every(m=>m?.ready)){
        elapsed+=dt/1000
        for(const game of rounds)game.update(dt/1000,elapsed,slots)
      }
    }
    return slots
  }
  // Partial bodies and a deep crouch must not become the standing reference.
  assert.equal(samples(pose(.25,{hidden:[0]}),null,2*fps)[0].ready,false)
  const crouch=pose(.25,{squat:.19})
  assert.equal(samples(crouch,null,2*fps)[0].ready,false)
  const obscured=pose(.25)
  obscured[23].visibility=.26
  assert.equal(samples(obscured,null,fps)[0],null)
  tracker.recalibrate()
  for(let i=0;i<fps*2;i++){
    // A ±4.5% natural side sway used to prevent calibration indefinitely.
    const shift=.045*Math.sin(i*7/fps)
    const slots=samples(pose(.25+shift),pose(.75+shift))
    if(i<fps)assert(slots.every(s=>!s.ready))
    if(i>=fps+1)assert(slots.every(s=>s.ready&&s.x===0))
  }
  samples(p1,p2,fps)
  // A single low-visibility hip can bridge a short occlusion, but cannot
  // trigger a new squat or remain trusted if the obstruction lasts.
  assert.equal(samples(obscured,p2)[0]?.squat,0)
  assert.equal(samples(obscured,p2,fps)[0],null)
  assert(samples(p1,p2,2).every(s=>s?.ready))
  const wrongHip=structuredClone(obscured)
  wrongHip[23].x+=.16
  assert.equal(samples(wrongHip,p2)[0],null)
  samples(p1,p2)
  // Moving in either direction cannot steer. Hold the opposite-side arm up
  // to verify that direction follows the MIRRORED arm, even while moving.
  const neutral=samples(pose(.36),pose(.65),fps)
  assert(neutral.every(v=>v.x===0))
  const latency=Math.max(2,Math.ceil(.155*fps))
  const [a,b]=samples(pose(.36,{left:1}),pose(.65,{right:1}),latency)
  assert(a.x===-1 && b.x===1 && a.points[1][0]<a.points[2][0])
  assert(a.left>.9 && a.right<.1 && b.left<.1 && b.right>.9)
  // With both arms up, the command returns to neutral. Switching directly
  // between sides also works with only elbows visible.
  const both={left:0,right:0}
  assert(samples(pose(.36,both),pose(.65,both),latency).every(v=>v.x===0))
  assert(samples(p1,p2,latency).every(v=>v.x===0))
  const elbows={hidden:[15,16]}
  const left=pose(.25,{left:-.10,...elbows}),right=pose(.25,{right:-.10,...elbows})
  assert.equal(samples(left,p2,latency)[0].x,-1)
  assert.equal(samples(right,p2,latency)[0].x,1)
  for(let i=0;i<fps;i++){
    const jitter=pose(.25,{right:i%2?-.23:-.15,...elbows})
    assert.equal(samples(jitter,p2)[0].x,1)
  }
  assert.equal(samples(pose(.25,{right:1,hidden:[13,15]}),p2,latency)[0].x,0)
  assert.equal(samples(left,p2,latency)[0].x,-1)
  assert.equal(samples(p1,p2,latency)[0].x,0)
  const wave=pose(.25)
  wave[15].y=.225
  const hand=samples(wave,p2,latency)[0]
  assert(hand.left>.8&&hand.x===-1,'Raised hand with bent elbow')
  samples(p1,p2,fps)
  rounds=[arcade(1,0),arcade(2,0)]
  elapsed=0
  // One spurious observation, bending the shoulders, and minor jitter should
  // not count as a complete squat or flap, even at 6 frames per second.
  samples(pose(.25,{squat:.105,left:1,right:1}),p2)
  samples(p1,p2,fps)
  samples(pose(.25,{lean:.085}),p2,fps)
  for(let i=0;i<fps;i++)samples(pose(.25+Math.sin(i)*.002,{squat:.008*Math.sin(i)}),p2)
  assert.deepEqual(rounds.map(game=>game.scores),[[0,0],[0,0]])
  samples(pose(.25,{squat:.11}),p2,fps)
  samples(p1,p2,fps)
  assert.deepEqual(rounds[0].scores,[1,0])
  // Hidden wrists may use elbow height. With both arms obscured, no guessed
  // downstroke is allowed until an actual lowered pose is received.
  const raised=pose(.75,{left:0,right:0,hidden:[15,16]})
  const occluded=pose(.75,{hidden:[13,14,15,16]})
  assert(samples(p1,raised,fps)[1].flap>.54)
  samples(p1,occluded,fps)
  assert.deepEqual(rounds[1].scores,[0,0])
  samples(p1,p2,fps)
  assert.deepEqual(rounds[1].scores,[0,1])
  // Dropping a body, moving into the same half or receiving duplicate
  // detections must never furnish two usable inputs from a single subject.
  assert.equal(samples(p1,null)[1],null)
  assert(samples(pose(.49),pose(.51)).some(v=>!v))
  assert(samples(pose(.12),pose(.38)).some(v=>!v))
  assert(samples(p1,p2,2).every(v=>v?.ready))
  samples(p1,null,3*fps)
  assert.equal(samples(p1,p2)[1].ready,false)
  assert(samples(p1,p2,2*fps).every(v=>v?.ready))
  assert(tracker.update(time+350).every(v=>v===null))
  tracker.stop()
  await tracker.start(video,true)
  rounds=null
  assert(samples(p2,null,2*fps)[0].ready)
  for(let i=0;i<fps*2;i++){
    const [solo,other]=samples(pose(.75-i/(fps*4)),null)
    assert(solo.ready && solo.x===0)
    assert.equal(other,null)
  }
  assert.equal(samples(p1,null,fps)[0].x,0)
  assert.equal(samples(pose(.25,{right:0}),null,latency)[0].x,1)
  assert.equal(samples(pose(.75,{left:0}),null,latency)[0].x,-1)
  assert.equal(samples(p2,null,latency)[0].x,0)
  // Cropped torsos must remain ineligible for full-body games and Astra.
  const cropped=pose(.24,{left:0,hidden:[23,24,25,26,27,28]})
  const opponent=pose(.76,{right:0,hidden:[23,24,25,26,27,28]})
  assert.equal(samples(cropped,null,2*fps)[0],null)
  tracker.stop()
  await tracker.start(video,false,{armsOnly:true})
  const close=samples(cropped,opponent,2*fps)
  assert.deepEqual(close.map(v=>v.x),[-1,1])
  assert(close.every(v=>v.ready&&v.cropped&&v.squat===0))
  assert.equal(samples(pose(.24,{hidden:[0,23,24]}),opponent)[0],null)
  assert.equal(samples(pose(.24,{squat:.15}),opponent,fps)[0].squat,0)
  tracker.stop()
  console.log(fps+' fps movement and score checks passed')
}

// Recenter while the worker has a frame outstanding. Its stale return must
// not initialize the next standing reference.
await tracker.start(video,true)
tracker.update(time)
await Promise.resolve()
const original=worker
tracker.recalibrate()
worker.emit([pose(.45)],time)
assert.equal(tracker.update(time)[0],null)
// An unresponsive worker gets one fresh start over the SAME camera stream.
const count=requests
video.currentTime+=.1
tracker.update(time+=100)
await Promise.resolve()
for(let i=0;i<60;i++)tracker.update(time+=100)
await Promise.resolve()
await Promise.resolve()
assert(original.stopped && worker!==original)
assert.equal(requests,count)
assert.equal(tracks.at(-1).stopped,false)
original.emit([pose(.75)])
assert.equal(tracker.update(time)[0],null)
for(let i=0;i<15;i++)worker.emit([pose(.45)],time+=100)
assert(tracker.update(time)[0].ready)
tracker.stop()
assert(tracks.every(track=>track.stopped))
assert.equal(video.srcObject,null)
let allow
navigator.mediaDevices.getUserMedia=()=>new Promise(resolve=>allow=resolve)
const pending=tracker.start(video)
tracker.stop()
await assert.rejects(pending,{name:'AbortError'})
allow(await camera({audio:false}))
await Promise.resolve()
assert(tracks.at(-1).stopped)
assert.equal(video.srcObject,null)
navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}
await assert.rejects(tracker.start(video),/카메라/)
console.log('Worker recovery, release and permission checks passed')
