// One optional GPT-6.3 Astra call for three poses. The only image we create
// contains stick figures, never camera pixels. No dependencies outside Node 22+.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { crc32, deflateSync } from 'node:zlib'

const exec = promisify(execFile)
const bundled = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex'
const prompt = `펭귄 포즈 대결의 심판입니다. 첨부된 그림 한 장만 보고 판정하세요. 도구나 명령을 사용하지 마세요.
가로 한 줄이 한 문제입니다. 왼쪽 TARGET이 정답, 가운데가 1P, 오른쪽이 2P입니다. 각 선수를 같은 줄의 정답과 독립적으로 비교하세요.
그림은 이미 화면 방향에 맞췄습니다. 좌우를 뒤집지 마세요. 화면 왼쪽 어깨에서 시작하는 청록색 팔은 청록색끼리, 오른쪽 어깨에서 시작하는 보라색 팔은 보라색끼리 비교하세요. 고리가 손목입니다. 팔이 반대 방향이면 해당 동작은 0점입니다.
rows에 위에서 아래로 세 줄의 판정을 담으세요. 각 줄은 [1P의 판정, 2P의 판정] 순서입니다.
각 판정은 다음 다섯 점수를 순서대로 담은 배열입니다.
1. 왼쪽 어깨에서 팔꿈치까지의 방향
2. 왼쪽 팔꿈치에서 손목까지의 방향과 손목 높이
3. 오른쪽 어깨에서 팔꿈치까지의 방향
4. 오른쪽 팔꿈치에서 손목까지의 방향과 손목 높이
5. 머리와 몸통의 기울기
각 항목은 정답과 같거나 매우 비슷하면 2점, 부분적으로 비슷하면 1점, 다르거나 보이지 않으면 0점입니다. 가려진 부위는 추측하지 마세요. 빈 칸은 전부 0점입니다. 위치, 체격, 팔다리 길이와 그림 크기는 무시하세요. 동점도 허용합니다.
comment에는 실제로 보이는 동작 하나를 짚어 친근하고 신나는 한국어 중계 한 문장을 35자 이내로 쓰세요. 선수를 지칭할 때는 1P 또는 2P를 쓰세요. 점수나 승패는 말하지 마세요. 동작이 전혀 안 보이면 다음에는 양손을 화면에 보여 달라고 안내하세요.`
const tuple = (n, items) => ({ type: 'array', minItems: n, maxItems: n, items })
const schema = {
  type: 'object', additionalProperties: false, required: ['rows', 'comment'],
  properties: {
    rows: tuple(3, tuple(2, tuple(5, { type: 'integer', minimum: 0, maximum: 2 }))),
    comment: { type: 'string', minLength: 1, maxLength: 45 }
  }
}

const group = (a, n, check) => Array.isArray(a) && a.length === n && a.every(check)

// Only score segments the camera actually captured. Astra compares the angles.
// Apply visibility limits and equal weighting here, before rounding once.
export function tally(poses, { rows, comment }) {
  const valid = points => group(points, 5, n => Number.isInteger(n) && n >= 0 && n <= 2)
  if (!group(rows, 3, row => group(row, 2, valid)) ||
      typeof comment !== 'string' || !/[가-힣]/.test(comment) || comment.length > 45) {
    throw new Error('판정 결과를 읽을 수 없어요.')
  }
  function limits(p) {
    if (!p[1] || !p[2]) return [0, 0, 0, 0, 0]
    return [
      p[3] ? 2 : 0, p[3] && p[5] ? 2 : 0, p[4] ? 2 : 0, p[4] && p[6] ? 2 : 0,
      Number(!!p[0]) + Number(!!(p[7] && p[8]))
    ]
  }
  const sums = [0,0]
  for (let r = 0; r < 3; r++) {
    const target = limits(poses[r][0])
    for (let i = 0; i < 2; i++) {
      const visible = limits(poses[r][i+1])
      for (let j = 0; j < 5; j++) sums[i] += Math.min(rows[r][i][j], visible[j], target[j])
    }
  }
  return { scores: sums.map(n => Math.round(n / 3)), comment: comment.replace(/\s+/g, ' ').trim() }
}

function pngChunk(name, data) {
  const part = Buffer.alloc(data.length + 12)
  part.writeUInt32BE(data.length)
  part.write(name, 4, 'ascii')
  data.copy(part, 8)
  part.writeUInt32BE(crc32(part.subarray(4, -4)), part.length - 4)
  return part
}

// Small RGB rasterizer so the local server needs no native graphics package.
export function contactSheet(poses) {
  const width = 960, height = 960, stride = 1 + 3 * width
  const rgb = Buffer.alloc(height * stride, 255)
  for (let y = 0; y < height; y++) rgb[y * stride] = 0 // PNG row filter
  const ink = [26, 45, 66], bone = [100, 123, 140], grid = [204, 217, 223]
  const arms = [[0, 119, 130], [125, 57, 194]]
  function pixel(x, y, color) {
    rgb.set(color, y * stride + 1 + 3 * x)
  }
  function disk([x, y], r, color) {
    for (let j = -r; j <= r; j++) {
      const dx = Math.floor(Math.sqrt(r * r - j * j))
      for (let i = -dx; i <= dx; i++) pixel(Math.round(x) + i, Math.round(y) + j, color)
    }
  }
  function line(a, b, r, color) {
    if (!a || !b) return
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy)))
    for (let i = 0; i <= n; i++) disk([a[0] + dx * i / n, a[1] + dy * i / n], r, color)
  }
  const glyphs = {
    T: [31,4,4,4,4,4,4], A: [14,17,17,31,17,17,17], R: [30,17,17,30,20,18,17],
    G: [14,17,16,23,17,17,14], E: [31,16,16,30,16,16,31], P: [30,17,17,30,16,16,16],
    1: [4,12,4,4,4,4,14], 2: [14,17,1,2,4,8,31]
  }
  for (const [col, name] of ['TARGET', '1P', '2P'].entries()) {
    const left = col * 320 + 160 - (name.length * 6 - 1) * 2
    for (let y = 0; y < 28; y++) for (let x = 0; x < name.length * 24; x++) {
      const row = glyphs[name[Math.floor(x / 24)]][Math.floor(y / 4)]
      if ((row << Math.floor((x % 24) / 4)) & 16) pixel(left + x, 16 + y, ink)
    }
  }
  for (let i = 0; i < width; i++) {
    for (const y of [60, 360, 660]) for (let d = 0; d < 3; d++) pixel(i, y + d, grid)
    for (const x of [320, 640]) for (let d = 0; d < 3; d++) pixel(x + d, i, grid)
  }
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const points = poses[row][col].slice(0, 9) // omit knees and ankles
    if (!points[1] || !points[2]) continue
    if (!points[3]) points[5] = null
    if (!points[4]) points[6] = null
    const visible = points.filter(Boolean)
    const xs = visible.map(p => p[0]), ys = visible.map(p => p[1])
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    const scale = Math.min(260 / Math.max(x1 - x0, 0.001), 240 / Math.max(y1 - y0, 0.001))
    const p = points.map(q => q && [
      160 + col * 320 + (q[0] - (x0 + x1) / 2) * scale,
      210 + row * 300 + (q[1] - (y0 + y1) / 2) * scale
    ])
    for (const [a,b] of [[1,2],[1,7],[2,8],[7,8]]) line(p[a], p[b], 4, bone)
    line(p[0], [(p[1][0]+p[2][0])/2, (p[1][1]+p[2][1])/2], 4, bone)
    if (p[0]) disk(p[0], 15, ink)
    for (const side of [0,1]) {
      const shoulder = p[1+side], elbow = p[3+side], wrist = p[5+side]
      line(shoulder, elbow, 5, arms[side])
      line(elbow, wrist, 5, arms[side])
      disk(shoulder, 7, ink)
      if (elbow) disk(elbow, 7, ink)
      if (wrist) {
        disk(wrist, 11, arms[side])
        disk(wrist, 5, [255,255,255])
      }
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header.set([8, 2], 8)
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(rgb)), pngChunk('IEND', Buffer.alloc(0))
  ])
}

// Keep CLI credentials and diagnostics out of the browser. Only the local
// ChatGPT login is accepted. Never pass API keys or a client-supplied prompt.
async function runCLI(args, cwd, signal, timeout) {
  const env = {}
  for (const k of ['HOME','PATH','CODEX_HOME','TMPDIR','USER','LANG','LOGNAME']) {
    if (process.env[k]) env[k] = process.env[k]
  }
  const command = exec(existsSync(bundled) ? bundled : 'codex', args,
    { cwd, env, timeout, signal, maxBuffer: 1024 * 1024 })
  command.child.stdin?.end()
  return await command
}

const disabled = [
  'apps', 'plugins', 'hooks', 'shell_tool', 'browser_use', 'computer_use',
  'image_generation', 'view_image', 'memories', 'external_agent_memory_import',
  'host_skills_read', 'multi_agent_v2'
]

export async function judge(poses, signal) {
  signal?.throwIfAborted()
  const point = p => p === null || (Array.isArray(p) && p.length === 2 &&
    p.every(n => Number.isFinite(n) && n >= 0 && n <= 1))
  if (!group(poses, 3, row => group(row, 3, pose => group(pose, 13, point)))) {
    throw new TypeError('각 동작마다 목표와 두 선수의 포즈가 필요해요.')
  }
  const png = contactSheet(poses)
  const cwd = await mkdtemp(join(tmpdir(), 'waddle-'))
  try {
    const status = await runCLI(['login', 'status'], cwd, signal, 4000)
    if (!/Logged in using ChatGPT/i.test(status.stdout + status.stderr)) {
      throw new Error('ChatGPT 로그인이 필요해요.')
    }
    await writeFile(join(cwd, 'poses.png'), png, { mode: 0o600 })
    await writeFile(join(cwd, 'schema.json'), JSON.stringify(schema), { mode: 0o600 })
    await runCLI([
      'exec', '--ephemeral', '--ignore-user-config', '--no-subagents', '--skip-git-repo-check',
      '--sandbox', 'read-only', '--model', 'gpt-6.3-astra', '-c', 'model_reasoning_effort="low"',
      '-c', 'web_search="disabled"', '-c', 'mcp_servers={}', '-c', 'project_doc_max_bytes=0',
      ...disabled.flatMap(name => ['--disable', name]),
      '--output-schema', 'schema.json', '--output-last-message', 'result.json', '--image', 'poses.png',
      '--', prompt
    ], cwd, signal, 50000)
    return tally(poses, JSON.parse(await readFile(join(cwd, 'result.json'), 'utf8')))
  } catch {
    signal?.throwIfAborted()
    throw new Error('아스트라가 판정을 마치지 못했어요. 인터넷 연결과 Codex의 ChatGPT 로그인을 확인해 주세요.')
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}
