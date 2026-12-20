# MediaPipe

Google LLC and The MediaPipe Authors. Licensed under Apache 2.0. See the supplied LICENSE and upstream NOTICE in this directory, including third-party notices.

* [@mediapipe/tasks-vision 1.5.0](https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.5.0.tgz) supplies the unmodified `vision_bundle.mjs`, `vision_wasm_module_internal.js`, and `vision_wasm_module_internal.wasm` files.
* Google’s [Pose Landmarker Lite FP16 v1](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) supplies the unmodified `pose_landmarker_lite.task` model. SHA-256 is `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`. See the [model card and licensing information](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite).
* [Pose Landmarker documentation](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web)

Waddle Rush uses local assets and runs pose inference in a dedicated browser worker. This integration restricts the worker’s fetches to local resources, including blocking upstream SDK metrics.
