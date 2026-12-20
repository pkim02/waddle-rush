// Node 22+. Run with "node tests/pose.mjs". No camera, network, login or API use.
import assert from 'node:assert/strict'
import { makePoseOff, drawSheet } from '../public/pose.js'
import { sound } from '../public/audio.js'
import { tally, contactSheet } from '../judge.mjs'

const mirror = pose => [0,2,1,4,3,6,5,8,7,10,9,12,11].map(i => {
  const p = pose[i]
  return p && [1 - p[0], p[1]]
})
function player(pose, aspect, lane) {
  const scale = Math.min(.4, .4 * aspect)
  const points = pose.map(p => p && [lane + scale * (p[0] - .5) / aspect, .5 + scale * (p[1] - .5)])
  return { points }
}
function checkPose(pose, expected) {
  assert.equal(pose.length, 13)
  for (let i = 0; i < 9; i++) {
    assert.ok(pose[i]?.every(v => v >= 0 && v <= 1))
    if (expected) for (let j = 0; j < 2; j++) assert.ok(Math.abs(pose[i][j] - expected[i][j]) < 1e-9)
  }
  assert.ok(pose.slice(9).every(v => v === null), 'Legs must be omitted')
}
function armError(target, other) {
  return [[1,3],[2,4],[3,5],[4,6]].reduce((sum,[a,b]) => {
    const angle = p => Math.atan2(p[b][1]-p[a][1], p[b][0]-p[a][0])
    return sum + Math.acos(Math.cos(angle(target) - angle(other)))
  }, 0)
}

const events = []
const originalRandom = Math.random, originalPlay = sound.play
let seed = 2026
function play(aspect, fps, level) {
  const solo = level !== null
  const game = makePoseOff(solo, level)
  events.length = 0
  for (let f = 1; f <= game.duration * fps; f++) {
    const t = f / fps
    const target = game.poses[Math.min(2, Math.floor(t / 5))][0]
    const p1 = player(target, aspect, solo ? .5 : .25)
    const p2 = solo ? null : player(mirror(target), aspect, .75)
    game.update(1/fps, t, [p1, p2], aspect)
  }
  assert.deepEqual(events, Array(3).fill(['tick','tick','tick','snap']).flat())
  assert.equal(game.poses.length, 3)
  assert.ok(JSON.stringify(game.poses).length < 12000)
  for (const [target, a, b] of game.poses) {
    checkPose(target)
    checkPose(a, target)
    checkPose(b, solo ? undefined : mirror(target))
  }
  return game
}

try {
  Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2**32)
  sound.play = name => events.push(name)
  const errors = [0,0,0]
  for (const aspect of [16/9, 4/3, 9/16]) for (const fps of [15, 30, 60]) {
    play(aspect, fps, null)
    for (const level of [0,1,2]) {
      const game = play(aspect, fps, level)
      for (const [target,,bot] of game.poses) errors[level] += armError(target,bot)
    }
  }
  assert.ok(errors[0] > errors[1] && errors[1] > errors[2] && errors[2] > 0)

  const game = makePoseOff()
  const input = player(game.poses[0][0], 16/9, .25)
  game.update(.1, 4.6, [input,null], 16/9)
  input.points[3] = null
  game.update(.1, 4.7, [input,null], 16/9)
  assert.equal(game.poses[0][1][3], null)
  assert.equal(game.poses[0][1][5], null, 'A missing elbow must not leave an orphaned wrist')
  assert.ok(game.poses[0][2].every(v => v === null), 'A missing player must leave a blank cell')

  // The model cannot earn points for missing joints, even if it incorrectly
  // awards full marks. All rows carry equal weight, rounded only at the end.
  const full = play(16/9, 30, null).poses
  const verdict = {
    rows: full.map(() => [[2,2,2,2,2], [2,2,2,2,2]]),
    comment: '양팔을 번쩍 올렸어요!'
  }
  assert.deepEqual(tally(full,verdict).scores, [10,10])
  const masked = structuredClone(full)
  masked[0][2].fill(null)
  masked[1][2][3] = null
  masked[2][2][6] = null
  assert.deepEqual(tally(masked,verdict).scores, [10,5]) // (0 + 6 + 8) / 3
  assert.throws(() => tally(full,{...verdict,comment:'English'}))
  assert.throws(() => tally(full,{...verdict,rows:[[1,2]]}))
  assert.throws(() => tally(full,{...verdict,rows:verdict.rows.map(() => [[3,2,2,2,2],[2,2,2,2,2]])}))

  const sheet = contactSheet(masked)
  assert.equal(sheet.subarray(0,8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(sheet.readUInt32BE(16), 960)
  assert.equal(sheet.readUInt32BE(20), 960)
  assert.notDeepEqual(contactSheet(full),sheet)
  masked[1][2][5] = null
  masked[2][1][11] = [.2,.6]
  assert.deepEqual(contactSheet(masked),sheet, 'Disconnected wrists and legs must never affect the image')

  const words = []
  const canvas = new Proxy({fillText(s) { words.push(s) }}, {get: (o,k) => o[k] ?? (() => {})})
  for (const solo of [false,true]) {
    words.length = 0
    const board = makePoseOff(solo)
    board.draw(canvas,0,[null,null],16/9)
    const labels = solo ? ['나','봇'] : ['1P','2P']
    assert.ok(labels.every(s => words.includes(s)) && words.includes('따라 해요!'))
    words.length = 0
    drawSheet(canvas,masked,solo)
    assert.ok(labels.every(s => words.includes(s)) && words.includes('목표'))
  }
  console.log('Pose tests passed: 36 timed games, aspect correction, mirroring, bot levels, visibility, score limits, PNG and Korean labels.')
} finally {
  Math.random = originalRandom
  sound.play = originalPlay
}
