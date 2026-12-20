import { ink, sun, pink, ice, snow, blue, accents, clamp, box, rect, badge, word, ellipse, stick, sparkle } from './art.js'
import { sound } from './audio.js'

const period = 5
const shutter = 4.7
const targetColor = '#65f8ff'
const empty = () => Array(13).fill(null)

// Reframe only the upper body. Undo the camera's aspect ratio before scaling
// both axes together, so a diagonal arm has the same angle in all three views.
function frame(points, aspect = 1) {
  if (!points?.[1] || !points?.[2]) return empty()
  const p = empty()
  for (let i = 0; i < 9; i++) {
    const q = points[i]
    if (q) p[i] = [q[0] * aspect, q[1]]
  }
  // A disconnected wrist cannot tell us the angle of a hidden elbow.
  if (!p[3]) p[5] = null
  if (!p[4]) p[6] = null
  const xs = p.filter(Boolean).map(q => q[0])
  const ys = p.filter(Boolean).map(q => q[1])
  const l = Math.min(...xs), r = Math.max(...xs), top = Math.min(...ys), b = Math.max(...ys)
  const k = .85 / Math.max(.01, r - l, b - top)
  return p.map(q => q && [.5 + (q[0] - (l + r) / 2) * k, .5 + (q[1] - (top + b) / 2) * k])
}

function targets() {
  const hips = [[41, 74], [59, 74]]
  const upright = [[50, 27], [38, 40], [62, 40]]
  const cards = [
    ['만세!', [...upright, [26, 25], [74, 25], [15, 12], [85, 12], ...hips]],
    ['로봇 춤', [...upright, [20, 40], [80, 40], [20, 23], [80, 57], ...hips]],
    ['하늘 찌르기', [[60, 27], [45, 43], [68, 37], [27, 49], [82, 25], [41, 60], [95, 14], ...hips]]
  ]
  // Alternate sides on repeat visits without ever mirroring the live players.
  return cards.map(([name, pts], i) => {
    if (i && Math.random() < .5) pts = [0,2,1,4,3,6,5,8,7].map(j => [100 - pts[j][0], pts[j][1]])
    return { name, pose: frame(pts) }
  })
}

// Articulate the opponent from the hips. Interpolate angles, not screen
// coordinates, so elbows and wrists travel in arcs without shrinking the arms.
function opponent(cards, level) {
  const rad = Math.PI / 180
  const start = [0, 0, 74, 74, 100, 100]
  const difficulty = clamp(Math.round(level), 0, 2)
  const plans = cards.map(({ pose: p }, i) => {
    const limb = (a, b, dir = 1) => Math.atan2(p[b][1] - p[a][1], (p[b][0] - p[a][0]) * dir) / rad
    const lean = Math.atan2(p[1][0]+p[2][0]-p[7][0]-p[8][0], p[7][1]+p[8][1]-p[1][1]-p[2][1]) / rad
    const goal = [lean, limb(1,2), limb(1,3,-1), limb(2,4), limb(3,5,-1), limb(4,6)]
    // Each pose has its own possible mistake. Drop a wing, reverse the
    // robot's wrists, or lean and point in the wrong direction.
    const miss = [
      Math.random() < .5 ? [-9, 7, 18,-17, 59,-39] : [9,-7,-17,18,-39,59],
      [8, -9, 27, 11, -goal[4], -goal[5]],
      [-lean, -goal[1], goal[3], goal[2], goal[5], goal[4]]
    ][i]
    const error = [.8, .36, .11][difficulty] * (.8 + .4 * Math.random())
    const end = goal.map((a, j) => a + (miss[j] - a) * error + (Math.random() - .5) * (j < 2 ? 5 : 12))
    return { end, delay: .23 + .35*Math.random(), speed: 1.7 - .35*difficulty + .3*Math.random() }
  })
  return (row, time) => {
    const { end, delay, speed } = plans[row]
    const from = plans[row - 1]?.end || start
    const angles = end.map((a,j) => {
      const u = clamp((time - delay - .09 * (j%2) - (j >= 4 ? .12 : 0)) / speed)
      const ease = u*u*(3-2*u)
      const sway = (j < 2 ? 1.8 : 4) * Math.sin(time*4+j) * Math.sin(Math.PI*time/shutter)
      return (from[j] + ease*(a-from[j]) + sway) * rad
    })
    const shift = ([x,y], a, length, dx = 1) => [x + dx*length*Math.cos(a), y + length*Math.sin(a)]
    const neck = shift([0,0], angles[0] - Math.PI/2, 34)
    const p = [shift(neck, angles[0] - Math.PI/2, 13)]
    for (const side of [0,1]) {
      const dir = side ? 1 : -1
      p[side+1] = shift(neck, angles[1], dir*12)
      p[side+3] = shift(p[side+1], angles[side+2], 18.5, dir)
      p[side+5] = shift(p[side+3], angles[side+4], 17, dir)
      p[side+7] = [dir*9, 0]
    }
    return frame(p)
  }
}

const label = (slot, solo) => solo ? (slot === 1 ? '나' : '봇') : slot + 'P'

function face(c, x, y, trim) {
  c.save()
  c.translate(Math.round(x), Math.round(y))
  ellipse(c, 0, 0, 15, 15, ink)
  ellipse(c, 0, 0, 13, 13, blue)
  for (let side of [-1, 1]) {
    ellipse(c, side * 5, 1, 7, 9, snow)
    rect(c, side * 5 - 1, -2, 3, 5, ink)
    rect(c, side * 8 - 1, 3, 3, 2, '#ff96a0')
  }
  ellipse(c, 0, 6, 6, 5, snow)
  ellipse(c, 0, 4, 4, 2, '#ff8b20')
  rect(c, -2, 3, 4, 1, sun)
  box(c, -12, -12, 24, 4, trim, 1)
  rect(c, -8, -12, 7, 1, snow)
  c.restore()
}

function portrait(c, cx, points, slot, t, solo) {
  const target = slot === 0
  const color = target ? targetColor : accents[slot - 1]
  const present = points[1] && points[2]
  const warn = !points[5] || !points[6] || !points[3] || !points[4]
  const bg = target ? '#223a91' : '#eefcff'
  const x = cx - 116
  box(c, x-3, 117, 238, 245, ink, 10)
  box(c, x, 120, 232, 236, target ? ice : snow, 8)
  box(c, x+4, 124, 224, 228, bg, 6)
  // Pixel viewfinder corners
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const a = cx + sx * 102, b = 238 + sy * 104
    const tint = target ? '#7099f9' : '#9bd8f3'
    rect(c, a - (sx > 0 ? 16 : 0), b - (sy > 0 ? 4 : 0), 16, 4, tint)
    rect(c, a - (sx > 0 ? 4 : 0), b - (sy > 0 ? 16 : 0), 4, 16, tint)
  }
  badge(c, cx, 119, target ? 128 : 82, 30, target ? ice : color)
  word(c, target ? '따라 해요!' : label(slot, solo), cx, 119, target ? 25 : 28, slot === 1 ? snow : ink, 0, target ? 114 : 72)
  if (present) {
    const size = 207, left = cx - size/2, top = 241 - size/2
    stick(c, points, left, top, size, size, color)
    const q = points[0]
    if (q) face(c, left + q[0]*size, top + q[1]*size, color)
    for (const wrist of [points[5],points[6]]) if (wrist) {
      const x = Math.round(left + wrist[0] * size), y = Math.round(top + wrist[1] * size)
      ellipse(c, x, y, 9, 9, ink)
      ellipse(c, x, y, 6, 6, color)
      rect(c, x-3, y-4, 4, 2, snow)
    }
  } else {
    face(c, cx, 212 + 3 * Math.sin(t*4), color)
    word(c, '화면 안으로 와요', cx, 254, 25, blue, 0, 204)
  }
  if (!target && present && warn) {
    badge(c, cx, 352, 178, 25, ink)
    word(c, '양손을 보여 주세요', cx, 352, 21, sun, 0, 164)
  }
}

export function makePoseOff(solo = false, level = 1) {
  const cards = targets()
  const bot = solo ? opponent(cards, level) : null
  const poses = cards.map(card => [card.pose, empty(), empty()])
  let captured = 0, lastTick = -1
  const duration = cards.length * period

  function update(dt, t, inputs, aspect) {
    if (captured >= cards.length) return
    // Capture the visible pose at the shutter. The tracker already smooths
    // brief dropouts, so never substitute a different pose for hidden limbs.
    while (captured < cards.length && t >= captured * period + shutter) {
      poses[captured][1] = frame(inputs?.[0]?.points, aspect)
      poses[captured][2] = bot ? bot(captured, shutter) : frame(inputs?.[1]?.points, aspect)
      captured++
      sound.play('snap')
    }
    const left = Math.ceil(captured * period + shutter - t)
    const tick = captured * 10 + left
    if (left >= 1 && left <= 3 && tick !== lastTick) {
      sound.play('tick')
      lastTick = tick
    }
  }

  function draw(c, t, inputs, aspect) {
    const row = clamp(Math.floor(t / period), 0, cards.length - 1)
    const local = t - row * period
    const frozen = captured > row
    const left = Math.max(0, shutter - local)
    const players = frozen ? poses[row].slice(1) : [
      frame(inputs?.[0]?.points, aspect),
      bot ? bot(row, local) : frame(inputs?.[1]?.points, aspect)
    ]
    badge(c, 308, 70, 116, 32, ink)
    word(c, '포즈 ' + (row+1) + ' / 3', 308, 70, 24, ice, 0, 105)
    word(c, cards[row].name, 470, 70, 43, snow, 6, 180)
    for (let s of [-1,1]) sparkle(c, 400 + s*184, 70, 1.1 + .36 * Math.sin(t * 5 + s))
    portrait(c, 146, players[0], 1, t, solo)
    portrait(c, 400, poses[row][0], 0, t)
    portrait(c, 654, players[1], 2, t, solo)

    const tint = left > 1.1 || frozen ? sun : pink
    for (let s of [-1,1]) {
      const x = s < 0 ? 125 : 484
      box(c, x, 395, 191, 18, ink, 4)
      const width = Math.round(183 * clamp(left / shutter))
      if (width) rect(c, s < 0 ? x + 187 - width : x + 4, 399, width, 9, tint)
    }
    badge(c, 400, 403, 150, 44, ink)
    if (frozen) {
      word(c, '찰칵!', 400, 403, 37, sun)
      c.save()
      c.globalAlpha = .7 * clamp(1 - (local - shutter) / .21)
      rect(c, 0, 0, 800, 450, snow)
      c.restore()
    } else {
      word(c, String(Math.ceil(left)), 348, 403, 43 + 6 * (left % 1) ** 5, tint)
      word(c, '초 뒤 찰칵', 414, 404, 25, snow, 0, 101)
    }
  }
  return { draw, update, poses, duration }
}

// This preview uses the same column order and upper-body crop as the judge.
export function drawSheet(c, poses, solo = false) {
  c.clearRect(0, 0, 420, 300)
  for (let col = 0; col < 3; col++) {
    const cx = col * 140 + 70
    const color = col ? accents[col - 1] : targetColor
    badge(c, cx, 16, 100, 24, color)
    word(c, col ? label(col, solo) : '목표', cx, 16, 22, col === 1 ? snow : ink)
    for (let row = 0; row < 3; row++) {
      const cy = 77 + 89 * row
      const points = poses[row][col]
      box(c, cx - 67, cy - 42, 134, 84, ink, 6)
      box(c, cx - 65, cy - 40, 130, 79, col ? '#eefcff' : '#223a91', 5)
      if (points[1] && points[2]) stick(c, points, cx-41, cy-41, 82, 82, color)
      else word(c, '인식 실패', cx, cy, 19, blue)
    }
  }
}
