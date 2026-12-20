// Original score for Waddle Rush. Each bar holds eight swung eighth notes.
// Lowercase = octave 4, uppercase = octave 5, b = B flat, - = hold, . = rest.
const menu = [
  'a.CD-C.a', 'g-e...ga', 'f.ab-C.D', '.g--..eg',
  'a.CD-F.E', 'D-g...aD', 'C.ba.g.e', 'f---..c.',
  'd.fa--.g', 'e.gC--..', 'd.fb-a.g', 'a--..gf.',
  'g.bD--.C', 'a.CF--..', 'D.Cb-a.g', 'e--g..C.'
]
const race = [
  'C.aC.DCa', 'g.e.g-aC', 'b.fg.bCD', 'C--.g.eg',
  'a.Da.FED', 'D.g.g-aD', 'C.ba.g.e', 'f--.aC..',
  'F.E.D-aC', 'E.D.C-eg', 'D.C.b-fg', 'a.CF.ECa',
  'g.bD.DCb', 'a.CF.FEC', 'Db.Ca.b.', 'g.eg-C..'
]
const notes = {c:60,d:62,e:64,f:65,g:67,a:69,b:70,C:72,D:74,E:76,F:77}
const chords = { // bass, alternate bass and three notes for the offbeats
  F:[41,48,57,60,65], A:[45,52,55,60,64], B:[46,41,58,62,65], C:[36,43,58,60,64],
  D:[38,45,57,60,65], G:[43,38,59,62,65], S:[36,43,58,62,65], M:[43,38,58,62,65],
  I:[45,41,57,60,65]
}
const hz = midi => 440 * 2 ** ((midi - 69) / 12)

// A small bank of band-limited chip voices shared by the music and effects.
function instruments(ctx) {
  const wave = harmonics => ctx.createPeriodicWave(new Float32Array(harmonics.length), Float32Array.from(harmonics))
  const waves = {
    reed: wave([0,1,.13,.26,.07,.09,0,.04]),
    bell: wave([0,1,.08,0,.14,0,0,.04]),
    bass: wave([0,1,.33,.18,.1,0,.04])
  }
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * .3), ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  function envelope(out, time, length, volume, sustain) {
    const gain = ctx.createGain()
    const end = time + length
    gain.gain.value = 0 // A start time rounded to the previous sample should also be silent.
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(volume, time + .003)
    gain.gain.exponentialRampToValueAtTime(volume * sustain, end - Math.min(.02, length * .22))
    gain.gain.linearRampToValueAtTime(0, end)
    gain.connect(out)
    return gain
  }

  function tone(out, time, voice, frequency, length, volume, endHz = frequency, sustain = .24) {
    const osc = ctx.createOscillator()
    if (waves[voice]) osc.setPeriodicWave(waves[voice])
    else osc.type = voice
    osc.frequency.setValueAtTime(frequency, time)
    if (endHz !== frequency) osc.frequency.exponentialRampToValueAtTime(endHz, time + length * .8)
    osc.connect(envelope(out, time, length, volume, sustain))
    osc.start(time)
    osc.stop(time + length)
  }

  function hiss(out, time, center, length, volume) {
    const source = ctx.createBufferSource()
    source.buffer = noise
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = center
    band.Q.value = .8
    source.connect(band).connect(envelope(out, time, length, volume, .035))
    source.start(time)
    source.stop(time + length)
  }
  return {tone, hiss}
}

function panned(ctx, out, pan) {
  if (!ctx.createStereoPanner) return out
  const p = ctx.createStereoPanner()
  p.pan.value = pan
  p.connect(out)
  return p
}

// Render once off the main audio thread. A looping buffer keeps the beat
// steady even when pose detection stalls a frame or two.
async function renderLoop(fast) {
  const lines = fast ? race : menu
  const step = 30 / (fast ? 150 : 116)
  const rate = 24000
  const ctx = new OfflineAudioContext(2, Math.round(lines.length * 8 * step * rate), rate)
  const {tone, hiss} = instruments(ctx)
  const out = ctx.destination
  const left = panned(ctx, out, -.32)
  const right = panned(ctx, out, .32)
  const pitch = n => hz(n + (fast ? 2 : 0))
  lines.forEach((bar, index) => {
    const [root, fifth, ...chord] = chords['FABCDGSFDABIMIBC'[index]]
    const bridge = index >= 8 && index < 12
    const fill = index % 4 === 3
    for (let i = 0; i < 8; i++) {
      const t = (index * 8 + i + (i % 2 ? fast ? .04 : .14 : 0)) * step
      const note = notes[bar[i]]
      if (note) {
        let len = 1
        while (bar[i+len] === '-') len++
        const duration = step * (len - (len === 1 ? .27 : .18))
        const f = pitch(note)
        tone(out, t, bridge ? 'bell' : 'reed', f, duration, .105, f, .36)
        if (t + step * 2 < ctx.length / rate) tone(right, t + step * 1.38, 'triangle', f, step * .6, .024)
      }
      const bass = (fast ? [root,0,fifth,root+12,root,0,fifth,fill ? fifth+12 : 0]
                         : [root,0,0,fifth,root+12,0,fifth,0])[i]
      if (bass) tone(out, t, 'bass', pitch(bass), step * (i === 0 ? 1.62 : .8), .145)
      if (i % 2) {
        if (fast || bridge) {
          const n = chord[[0,1,2,1][i>>1]] + (bridge ? 12 : 0)
          tone(i % 4 === 1 ? left : right, t, 'triangle', pitch(n), step * .7, .076)
        } else if (i !== 3) {
          for (const n of chord) tone(left, t, 'triangle', pitch(n), .12, .045)
        }
      }
      if (i === 0 || (!bridge && (i === 4 || (fast && i === 3)))) {
        tone(out, t, 'sine', 145, .146, .22, 44, .04)
      }
      if ((i === 2 || i === 6) && (!bridge || i === 6)) {
        tone(out, t, 'triangle', 225, .085, .068, 129, .04)
        hiss(out, t, 1900, .123, .084)
      }
      if (fill && i === 7) {
        hiss(left, t, 1500, .1, .075)
        hiss(right, t + step * .45, 2050, .065, .05)
      } else if (fast || i % 2) {
        hiss(right, t, 6500, i === 5 ? .085 : .047, i % 2 ? .043 : .019)
      }
    }
  })
  return ctx.startRendering()
}

let audio, master, music, voices, sides, source
let muted = false, scene = 'off', generation = 0
const loops = new Map()
const last = new Map()
const audible = () => !muted && !document.hidden

function switchLoop() {
  if (!audio) return
  const token = ++generation
  if (source) {
    const {node, gain} = source
    gain.gain.cancelScheduledValues(audio.currentTime)
    gain.gain.setTargetAtTime(0, audio.currentTime, .018)
    node.stop(audio.currentTime + .11)
    source = null
  }
  if (!audible() || scene === 'off') return
  const name = scene
  if (!loops.has(name)) loops.set(name, renderLoop(name === 'game'))
  loops.get(name).then(buffer => {
    if (generation !== token) return
    const node = audio.createBufferSource()
    const gain = audio.createGain()
    node.buffer = buffer
    node.loop = true
    node.connect(gain).connect(music)
    gain.gain.setValueAtTime(0, audio.currentTime)
    gain.gain.linearRampToValueAtTime(1, audio.currentTime + .04)
    node.start()
    source = {node, gain}
    // Prepare the first race before its countdown, while the menu is playing.
    if (name === 'menu' && !loops.has('game')) {
      const raceLoop = renderLoop(true)
      loops.set('game', raceLoop)
      raceLoop.catch(() => loops.delete('game'))
    }
  }).catch(() => loops.delete(name)) // Effects still work without offline rendering.
}

function refresh() {
  if (!audio) return
  master.gain.setTargetAtTime(audible() ? .65 : 0, audio.currentTime, .006)
  switchLoop()
}

function unlock() {
  if (!audio) {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return
    try { audio = new Context() } catch { return }
    master = audio.createGain()
    master.gain.value = audible() ? .65 : 0
    master.connect(audio.destination)
    music = audio.createGain()
    music.gain.value = .55
    music.connect(master)
    voices = instruments(audio)
    sides = [panned(audio, master, -.34), panned(audio, master, .34)]
    document.addEventListener('visibilitychange', refresh)
    switchLoop()
  }
  if (audio.state !== 'running') audio.resume().catch(() => {})
}

function play(name, player) {
  if (!audio || !audible()) return
  const t = audio.currentTime
  const key = name + player
  if (t - (last.get(key) ?? -1) < (name === 'win' || name === 'tie' ? 1.2 : .065)) return
  last.set(key, t)
  const out = sides[player] || master
  const shift = player === 1 ? 4 : 0
  const note = (midi, delay, len, volume, voice = 'bell', end = midi) =>
    voices.tone(out, t + delay, voice, hz(midi), len, volume, hz(end))
  const run = (notes, gap, len, volume, voice) =>
    notes.forEach((n, i) => note(n, i * gap, len, volume, voice))

  switch (name) {
    case 'click': run([72, 79], .045, .075, .16); break
    case 'back': run([76, 69], .055, .095, .16); break
    case 'pause': run([79, 76, 72], .07, .14, .14); break
    case 'tick': note(72, 0, .13, .26, 'reed'); break
    case 'go':
      run([72, 76, 79], .056, .15, .2, 'reed')
      note(84, .168, .36, .23)
      break
    case 'hit':
      note(72 + shift, 0, .068, .17, 'reed', 79 + shift)
      note(84 + shift, .055, .16, .14)
      break
    case 'miss': note(54, 0, .22, .18, 'bass', 40); break
    case 'bonus': run([72, 76, 79, 84, 88], .056, .18, .15); break
    case 'flap':
      voices.hiss(out, t, 1200, .14, .15)
      note(60 + shift, 0, .115, .1, 'triangle', 66 + shift)
      break
    case 'egg':
      note(61 + shift, 0, .078, .185, 'reed', 79 + shift)
      note(76 + shift, .085, .128, .145, 'bell', 68 + shift)
      break
    case 'snap':
      voices.hiss(out, t, 3400, .052, .3)
      voices.hiss(out, t + .09, 1450, .093, .27)
      note(51, .083, .065, .19, 'bass', 43)
      break
    case 'win':
    case 'tie': {
      const win = name === 'win'
      music.gain.cancelScheduledValues(t)
      music.gain.setTargetAtTime(.07, t, .02)
      music.gain.setTargetAtTime(.55, t + 1.25, .13)
      run(win ? [65,69,72,77,76,77] : [72,69,65,67,69,72], .122, .147, .195, 'reed')
      note(53, 0, .36, .19, 'bass')
      note(48, .366, .36, .19, 'bass')
      note(53, .732, .55, .21, 'bass')
      for (const n of (win ? [72,77,81] : [65,69,72])) note(n, .732, .61, .145)
      break
    }
  }
}

export const sound = {
  unlock, play,
  mute(value) {
    if (muted === !!value) return
    muted = !!value
    refresh()
  },
  scene(name) {
    if (scene === name || !['menu', 'game', 'off'].includes(name)) return
    scene = name
    switchLoop()
  }
}
