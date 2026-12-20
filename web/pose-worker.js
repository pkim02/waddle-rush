// Inference stays off the game's animation thread. Only one frame is in flight.
// The upstream SDK includes metrics. Restrict this worker to local asset reads.
const read = self.fetch.bind(self);
self.fetch = (source, options) => {
  const url = new URL(source instanceof Request ? source.url : source, self.location);
  const method = options?.method ?? source.method ?? 'GET';
  if (url.origin !== self.location.origin || method !== 'GET') {
    return Promise.reject(new Error('Local asset reads only'));
  }
  return read(source, { ...options, mode: 'same-origin', redirect: 'error' });
};

// Combine both people's confidence maps while the detector still owns them.
// Composite the very same frame that produced the masks to avoid edge trails.
let ctx, matte;
function cutOut(bitmap, masks) {
  if (!masks?.length) return null;
  const { width, height } = masks[0];
  if (width !== matte?.width || height !== matte?.height) {
    ctx = new OffscreenCanvas(width, height).getContext('2d');
    matte = ctx.createImageData(width, height);
  }
  const a = masks[0].getAsFloat32Array();
  const b = masks[1]?.getAsFloat32Array() ?? a;
  const channels = matte.data;
  for (let i = 0; i < a.length; i++) {
    // Uint8ClampedArray clips both ends, leaving a soft edge on hands and hair.
    channels[i * 4 + 3] = (Math.max(a[i], b[i]) - .32) * 710;
  }
  ctx.putImageData(matte, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.drawImage(bitmap, 0, 0, width, height);
  return ctx.canvas.transferToImageBitmap();
}

async function initialize(solo) {
  const { PoseLandmarker, FilesetResolver } = await import('./vendor/mediapipe/vision_bundle.mjs');
  const assets = new URL('./vendor/mediapipe', import.meta.url).href;
  const files = await FilesetResolver.forVisionTasks(assets, true);
  const create = outputSegmentationMasks => PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: assets + '/pose_landmarker_lite.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: solo ? 1 : 2,
    minPoseDetectionConfidence: 0.48,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.48,
    outputSegmentationMasks,
  });
  let masks = typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function';
  let detector;
  try { detector = await create(masks); }
  catch {
    masks = false;
    detector = await create(false);
  }
  self.onmessage = async ({ data: { bitmap, time } }) => {
    if (!bitmap) return;
    const report = { landmarks: [], time, aspect: bitmap.width / bitmap.height };
    let cutout;
    try {
      detector.detectForVideo(bitmap, time, result => {
        report.landmarks = result.landmarks;
        if (masks) cutout = cutOut(bitmap, result.segmentationMasks);
      });
      if (cutout) self.postMessage({ ...report, cutout }, [cutout]);
      else self.postMessage(report);
    } catch (error) {
      cutout?.close();
      // A browser may support tracking but lack transferable canvas bitmaps.
      if (masks) {
        masks = false;
        try {
          await detector.setOptions({ outputSegmentationMasks: false });
          self.postMessage(report);
          return;
        } catch { /* fall through to the regular camera error */ }
      }
      self.postMessage({ error: error.message || '카메라 영상을 분석하지 못했어요.' });
    } finally {
      bitmap.close();
    }
  };
  self.postMessage({ ready: true });
}
// Older two-player pages wait for ready without sending a configuration.
// Current pages configure the detector immediately, with no timer delay.
const legacy = setTimeout(() => start(false), 250);
function start(solo) {
  clearTimeout(legacy);
  self.onmessage = null;
  initialize(solo).catch(error => self.postMessage({ error: error.message || '동작 인식을 시작하지 못했어요.' }));
}
self.onmessage = ({ data }) => start(data.solo);
