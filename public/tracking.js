// Coordinates refer to the mirrored video. Left and right always refer to screen sides.
const indices = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const clamp = v => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mean = (p, i, axis) => (p[i][axis] + p[i + 1][axis]) / 2;
const dropout = 300;
const recalibrateAfter = 2200;
const cameraTimeout = 12000;

function readPose(landmarks, aspect, armsOnly) {
  const points = indices.map(id => {
    const p = landmarks[id];
    return p && (p.visibility ?? 1) >= 0.40 && (p.presence ?? 1) >= 0.4 &&
      p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1
      ? [1 - p.x, p.y] : null;
  });
  if (!points[1] || !points[2]) return null;
  const shoulders = Math.abs(points[1][0] - points[2][0]) * aspect;
  const shoulderY = mean(points, 1, 1);
  // A forearm sweeping across one hip can briefly reduce visibility even
  // though the model still locates it in frame. Test continuity in Lane.
  let weakHip = null;
  if (!armsOnly && Boolean(points[7]) !== Boolean(points[8])) {
    const i = points[7] ? 8 : 7;
    const p = landmarks[indices[i]], other = landmarks[indices[15-i]];
    if (p?.visibility >= .22 && p.presence >= .75 && other.visibility >= .70 &&
        p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) {
      points[i] = [1 - p.x, p.y];
      weakHip = i;
    }
  }
  const cropped = !points[7] || !points[8];
  if (cropped) {
    // Opt-in arm games only. The renderer needs a torso origin even when
    // both hips are outside the frame. These anchors never drive squats.
    if (!armsOnly || !points[0] || points[0][1] >= shoulderY || shoulders < .065 ||
        !(points[3] || points[5]) || !(points[4] || points[6])) return null;
    const x = mean(points, 1, 0), y = Math.min(1, shoulderY + 1.45 * shoulders);
    for (let i = 0; i < 2; i++) points[7+i] = [lerp(x, points[1+i][0], .65), y];
  }
  const height = cropped ? 1.45 * shoulders : mean(points, 7, 1) - shoulderY;
  // Ignore implausible or edge-on torsos. Almost coincident shoulders make the
  // model's estimate of which arm is on which side particularly unreliable.
  if (height < .08 || shoulders < .14 * height || shoulders > 2.4 * height) return null;
  if (points[1][0] > points[2][0]) {
    for (let i = 1; i < points.length; i += 2) [points[i], points[i + 1]] = [points[i + 1], points[i]];
    if (weakHip) weakHip = 15 - weakHip;
  }
  return { points, center: mean(points, armsOnly ? 1 : 7, 0), width: shoulders / aspect, cropped, weakHip };
}

function armHeight(points, side, torso) {
  const shoulder = points[1 + side];
  const elbow = points[3 + side];
  const wrist = points[5 + side];
  // The game's up/down thresholds bracket this value. An occluded arm is
  // neither raised nor lowered and therefore cannot finish a flap.
  if (!elbow && !wrist) return .43;
  // Blend in elbow height so the game remains playable with wrists out of frame.
  const lift = (p, length) => (shoulder[1] - p[1]) / (torso * length);
  // A raised hand also counts with a bent elbow, as when waving. A low
  // elbow should not cancel a clearly visible wrist at head height.
  const height = elbow && wrist ? Math.max(lift(wrist, 1), lerp(lift(elbow, .55), lift(wrist, 1), .68))
    : elbow ? lift(elbow, 0.55) : lift(wrist, 1);
  return clamp(0.65 + height * (height > 0 ? 0.52 : 0.72));
}

// A single bad inference can jump straight from "up" to "down" at low
// frame rates. Confirm abrupt changes once. Gradual motion has no added delay.
function confirmJump(prev, prior, current) {
  if (prev === undefined || prior === undefined || Math.abs(current - prev) < .46) return current;
  const midpoint = (current + prev) * .5;
  return (current - midpoint) * (prior - midpoint) > 0 ? current : prev;
}

// The camera is mirrored. Raise one arm to point that way, lower it or
// raise both to stop. A smaller release threshold prevents shoulder jitter
// from switching directions. Unknown limbs never imply a steering command.
export function steer(left, right, previous = 0) {
  const point = (arm, other, held) => held
    ? arm > .39 && other < .45 && arm - other > .12
    : arm >= .51 && other <= .34;
  if (point(left, right, previous === -1)) return -1;
  if (point(right, left, previous === 1)) return 1;
  return 0;
}

class Lane {
  constructor() {
    this.lastSeen = -Infinity;
    this.receivedAt = -Infinity;
  }

  sample({points: raw, cropped, weakHip}, time, aspect, armsOnly) {
    const dt = time - this.lastSeen;
    if (weakHip) {
      if (!this.stance || time - this.strongTime > 180) return;
      const [x,y] = this.slot.points[weakHip];
      if (Math.hypot((raw[weakHip][0]-x)*aspect, raw[weakHip][1]-y) >
          .20 * (this.stance.hips - this.stance.shoulders)) return;
    } else this.strongTime = time;
    if (dt > recalibrateAfter) this.stance = null;
    if (dt > dropout) {
      this.calibration = null;
      this.previous = null;
    }
    // Exponential smoothing in real time. Brief occlusions retain the last measured limb.
    const torsoAlpha = 1 - Math.exp(-dt / 48);
    const armAlpha = 1 - Math.exp(-dt / 30);
    const points = raw.map((p, i) => {
      const prev = this.slot?.points[i];
      if (!p) {
        // Don't combine an old raised wrist with a newly lowered elbow.
        const otherJoint = i === 3 || i === 4 ? raw[i + 2] : i === 5 || i === 6 ? raw[i - 2] : null;
        return prev && !otherJoint && time - this.visibleAt[i] < 115 ? prev : null;
      }
      this.visibleAt[i] = time;
      const alpha = i >= 3 && i <= 6 ? armAlpha : torsoAlpha;
      return prev ? [lerp(prev[0], p[0], alpha), lerp(prev[1], p[1], alpha)] : p;
    });
    this.lastSeen = time;
    this.present = true;
    // Processing an image can take several game frames under load. Measure
    // dropout from result delivery, keeping sensor timestamps for movement.
    this.receivedAt = performance.now();
    const shoulders = mean(points, 1, 1);
    const hips = armsOnly
      ? shoulders + 1.45 * aspect * Math.abs(points[1][0] - points[2][0])
      : mean(points, 7, 1);
    const height = hips - shoulders;
    // Never learn a person's neutral height from a cropped torso or a deep
    // crouch. Knees can be out of view on a laptop with a narrow field of view.
    const upright = raw[0] && raw[0][1] < shoulders &&
      (armsOnly || !(points[9] && points[10] && Math.max(points[9][1], points[10][1]) < hips + .28 * height));
    if (!this.stance) {
      const c = this.calibration;
      if (!upright) this.calibration = null;
      // Steering no longer uses hip X. Natural side-to-side movement must
      // not repeatedly restart the standing-height calibration.
      else if (!c || Math.abs(hips - c.hips) > height * .20 ||
        Math.abs(c.shoulders - shoulders) > height * .22) {
        this.calibration = { start: time, hips, shoulders, samples: 1 };
      } else {
        const weight = 1 / ++c.samples;
        c.hips = lerp(c.hips, hips, weight);
        c.shoulders = lerp(c.shoulders, shoulders, weight);
        if (time - c.start >= 1000 && c.samples >= 5) this.stance = c;
      }
    }

    const neutral = this.stance || this.calibration || { hips, shoulders };
    const torso = neutral.hips - neutral.shoulders;
    const hipDrop = (hips - neutral.hips) / torso;
    const shoulderDrop = (shoulders - neutral.shoulders) / torso;
    // Lowering the head or bending forward alone is not a squat.
    const sink = Math.min(.72 * hipDrop + .28 * shoulderDrop, hipDrop + .045, shoulderDrop + .15);
    const signal = {
      left: armHeight(points, 0, torso),
      right: armHeight(points, 1, torso),
      squat: armsOnly ? 0 : weakHip ? this.slot.squat : clamp((sink - .07) / .37),
    };
    const stable = key => confirmJump(this.slot?.[key], this.previous?.[key], signal[key]);
    const left = stable('left'), right = stable('right'), squat = stable('squat');
    const armsKnown = (points[3] || points[5]) && (points[4] || points[6]);
    const direction = armsKnown && this.stance ? steer(left, right, this.previous && this.slot?.x) : 0;
    this.previous = signal;
    this.slot = {
      points, x: direction, squat, cropped,
      left, right, flap: (left + right) / 2, ready: !!this.stance,
    };
  }

  visibleAt = [];
}

function assign(lanes, landmarks, time, aspect, solo, armsOnly) {
  // Once the detector *knows* a person has left, pause their lane rather than
  // scoring stale input. The dropout grace only bridges gaps between inferences.
  for (const lane of lanes) lane.present = false;
  const poses = landmarks.map(lm => readPose(lm, aspect, armsOnly)).filter(Boolean).sort((a, b) => a.center - b.center);
  const sample = (pose, i) => lanes[i].sample(pose, time, aspect, armsOnly);
  if (!poses.length) return;
  // The solo detector tracks one body across the whole frame, even as the
  // player crosses center. Keep their original neutral stance on lane one.
  if (solo) {
    sample(poses[0], 0);
    return;
  }
  if (poses.length === 2 && poses[0].center < 0.5 && poses[1].center >= 0.5
      && poses[1].center - poses[0].center > Math.max(.08, .40 * (poses[0].width + poses[1].width))) {
    poses.forEach(sample);
    return;
  }
  // A single person near the divider should not flicker between both players.
  const pose = poses.reduce((a, b) => Math.abs(a.center - 0.5) > Math.abs(b.center - 0.5) ? a : b);
  let i = pose.center < 0.5 ? 0 : 1;
  if (Math.abs(pose.center - 0.5) < 0.045 && lanes[1 - i].lastSeen > lanes[i].lastSeen
      && time - lanes[1 - i].lastSeen < dropout) i = 1 - i;
  sample(pose, i);
}

class SetupError extends Error {}
const cancelled = () => new DOMException('카메라 준비를 취소했어요.', 'AbortError');
const release = stream => stream?.getTracks().forEach(track => track.stop());
function explain(error) {
  if (error instanceof SetupError) return error;
  switch (error.name) {
    case 'AbortError': return cancelled();
    case 'SecurityError':
    case 'NotAllowedError': return new Error('브라우저의 사이트 설정과 Mac 시스템 설정의 개인정보 보호 및 보안에서 카메라를 허용해 주세요.');
    case 'NotFoundError': return new Error('카메라를 찾을 수 없어요. 카메라 연결을 확인해 주세요.');
    case 'NotReadableError': return new Error('다른 앱에서 카메라를 사용 중일 수 있어요. 해당 앱을 닫고 다시 시도해 주세요.');
    default: return new Error('카메라를 시작할 수 없어요. 브라우저를 다시 열고 시도해 주세요.');
  }
}

export class Tracker {
  // Owned by this tracker. Draw synchronously, mirroring it just like the video.
  cutout = null;

  constructor() {
    this.recalibrate();
  }

  recalibrate() {
    this.lanes = [new Lane(), new Lane()];
    // Ignore any frame already being processed when the user recentered.
    if (this.session) this.session.ignoreThrough = this.session.time;
  }

  async start(video, solo = false, {armsOnly = false} = {}) {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('카메라를 사용하려면 게임 실행 파일로 열거나 HTTPS 주소로 접속해 주세요.');
    if (!window.OffscreenCanvas || !window.createImageBitmap || !window.Worker) {
      throw new Error('이 브라우저에서는 동작을 인식할 수 없어요. 최신 Chrome에서 실행해 주세요.');
    }
    const session = this.session = {
      video, solo, armsOnly, time: -Infinity, ignoreThrough: -Infinity, lastFrame: -1,
      active: false, resolution: 512, lag: 0, slow: 0,
    };
    try {
      const cancel = new Promise((_, reject) => { session.cancel = () => reject(cancelled()); });
      const permission = navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 30 } },
        audio: false,
      }).then(stream => {
        // A user can leave setup while the operating system prompt is still open.
        if (this.session !== session) {
          release(stream);
          throw cancelled();
        }
        session.stream = stream;
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        return new Promise((resolve, reject) => {
          session.playTimeout = setTimeout(() => reject(new SetupError('카메라 영상을 불러오지 못했어요. 연결을 확인해 주세요.')), cameraTimeout);
          video.play().then(resolve, reject);
        }).finally(() => clearTimeout(session.playTimeout));
      });
      await Promise.race([cancel, Promise.all([permission, this.loadWorker(session)])]);
      if (this.session !== session) throw cancelled();
      session.active = true;
      session.lastResult = performance.now();
    } catch (error) {
      if (this.session === session) this.stop();
      throw explain(error);
    }
  }

  loadWorker(session) {
    return new Promise((resolve, reject) => {
      const worker = session.worker = new Worker(new URL('./pose-worker.js', import.meta.url), { type: 'module' });
      const current = () => this.session === session && session.worker === worker;
      const fail = message => {
        if (!current()) return;
        const error = new SetupError('동작 인식을 시작하지 못했어요. 최신 Chrome에서 다시 열어 주세요.');
        console.warn(error.message, message);
        if (session.active) this.recover(session);
        else reject(error);
      };
      session.modelTimeout = setTimeout(() => fail('시간 초과'), cameraTimeout);
      worker.onerror = event => fail(event.message);
      worker.onmessage = ({ data }) => {
        if (!current()) return data.cutout?.close();
        if (data.error) return fail(data.error);
        if (data.ready) {
          clearTimeout(session.modelTimeout);
          return resolve();
        }
        const now = performance.now();
        session.busy = false;
        // Reduce mask load only after sustained latency. Keep the live preview
        // at camera resolution and avoid resizing back and forth each second.
        const latency = now - data.time;
        session.lag = lerp(session.lag, Math.min(250, latency), .2);
        session.slow = session.lag > 67 ? session.slow + 1 : 0;
        if (session.slow >= 9 && session.resolution > 352) {
          session.resolution = session.resolution === 512 ? 416 : 352;
          session.lag = session.slow = 0;
        }
        if (data.time <= session.ignoreThrough || latency > 500) {
          data.cutout?.close();
          return;
        }
        session.lastResult = now;
        this.cutout?.close();
        this.cutout = data.cutout ?? null;
        assign(this.lanes, data.landmarks, data.time, data.aspect, session.solo, session.armsOnly);
      };
      worker.postMessage({ solo: session.solo });
    });
  }

  // Retry the pose engine once without requesting a new camera stream.
  recover(session) {
    if (session.retried) return this.stop();
    session.retried = session.restarting = true;
    session.worker.terminate();
    session.resolution = 352;
    this.cutout?.close();
    this.cutout = null;
    this.recalibrate();
    this.loadWorker(session).then(() => {
      session.busy = session.restarting = false;
      session.lastResult = performance.now();
    }).catch(() => { if (this.session === session) this.stop(); });
  }

  stop() {
    const session = this.session;
    this.session = null;
    this.cutout?.close();
    this.cutout = null;
    if (session) {
      clearTimeout(session.playTimeout);
      clearTimeout(session.modelTimeout);
      session.cancel?.();
      release(session.stream);
      session.worker?.terminate();
      if (session.video.srcObject === session.stream) session.video.srcObject = null;
    }
    this.recalibrate();
  }

  update(now) {
    const session = this.session;
    if (!session?.active || session.restarting) return [null, null];
    const { video, worker } = session;
    // A background tab can miss many animation frames. Give the first live
    // frame a fresh deadline before deciding that its camera is stuck.
    if (now - session.lastUpdate > 2000) session.lastResult = now;
    session.lastUpdate = now;
    if (now - session.lastResult > 5500) {
      if (session.busy) this.recover(session);
      else this.stop();
      return [null, null];
    }
    if (!session.busy && video.readyState >= 2 && video.currentTime !== session.lastFrame
        && now - session.time >= 30) {
      session.busy = true;
      session.lastFrame = video.currentTime;
      session.time = now;
      // Pose masks have one confidence value per pixel per player. Bound that
      // cost independently of the preview camera's native resolution.
      const scale = Math.min(1, session.resolution / Math.max(video.videoWidth, video.videoHeight));
      const options = scale < 1 ? {
        resizeWidth: Math.round(video.videoWidth * scale),
        resizeHeight: Math.round(video.videoHeight * scale),
        resizeQuality: 'low',
      } : {};
      createImageBitmap(video, options).then(bitmap => {
        if (this.session !== session || session.worker !== worker) return bitmap.close();
        try { worker.postMessage({ bitmap, time: now }, [bitmap]); }
        catch (error) { bitmap.close(); throw error; }
      }).catch(() => { if (session.worker === worker) session.busy = false; });
    }
    return this.lanes.map(lane => lane.present && now - lane.receivedAt < dropout ? lane.slot : null);
  }
}
