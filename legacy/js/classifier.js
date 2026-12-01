// js/classifier.js - WEB CAM (replaced ESP32-CAM). TINUOD nga ML gamit imong trained converted_tflite/model_unquant.tflite
// Labels DYNAMIC gikan sa converted_tflite/labels.txt: 0 Paper, 1 Plastic, 2 Biodegrable->Biodegradable
let tfliteModel = null;
let LABELS = ['Paper', 'Plastic', 'Biodegradable'];
let currentStream = null;
let currentFacing = 'environment';
let autoMode = true;
let busyClassifying = false;
let lastFireTime = 0;
let stableWinner = '', stableCount = 0;
let autoClassifyTimer = null;

const STABLE_COUNT_NEEDED = 2;
const COOLDOWN_MS = 12000;
const EMPTY_MARGIN = 12;
const AUTO_CAPTURE_MS = 3000;

function parseLabels(txt) {
  const fix = { 'biodegrable': 'Biodegradable', 'bio': 'Biodegradable' };
  const lines = txt.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const ln of lines) {
    const m = ln.match(/^(?:\d+\s*[\|\:\-\.]?\s*)?(.+)$/);
    let name = (m ? m[1] : ln).trim();
    const low = name.toLowerCase();
    if (fix[low]) name = fix[low];
    else name = name.charAt(0).toUpperCase() + name.slice(1);
    out.push(name);
  }
  return out.length ? out : LABELS;
}

async function loadTFLite() {
  try {
    try {
      const txt = await fetch('converted_tflite/labels.txt').then(r => {
        if (!r.ok) throw new Error('labels.txt HTTP ' + r.status);
        return r.text();
      });
      LABELS = parseLabels(txt);
      console.log('LABELS parsed:', LABELS);
    } catch (e) { console.log('labels.txt fallback:', e); }
    tfliteModel = await tflite.loadTFLiteModel('converted_tflite/model_unquant.tflite');
    document.getElementById('camStatus').textContent = '✅ ML ready';
    showPred('✅ Imong trained model loaded (' + LABELS.join(', ') + '). Start camera to classify!', '');
  } catch (e) {
    console.error('TFLite load failed:', e);
    document.getElementById('camStatus').textContent = '⚠️ ML offline';
    showPred('⚠️ TFLite dili mo-load — gamita ang Manual override sa ubos.', 'reject');
  }
}
loadTFLite();

// Auto-start camera on first page interaction (browsers require user gesture for getUserMedia).
// Once camera starts, startAutoClassify() runs automatically (inside startCamera) and 81%+
// detections trigger gate open via api/classify.php. Below 80% = REJECT, walay maitabo.
// NOTE: startCamera() swallows errors itself (returns true on success, falsy on failure) —
// it never throws, so we check its return value instead of relying on try/catch here.
let cameraAutoStarted = false;
async function tryAutoStartCamera() {
  if (cameraAutoStarted || currentStream) return;
  cameraAutoStarted = true;
  const ok = await startCamera(currentFacing);
  const btn = document.getElementById('btnStartCam');
  const hint = document.getElementById('camHint');
  if (ok) {
    if (btn) btn.style.display = 'none';      // hide manual button — cam is already on
    document.getElementById('camStatus').textContent = '📷 Camera ON (auto)';
    document.getElementById('autoStatus').textContent = '🤖 Auto-detect: ON — kusang mag-detect sa basura';
    if (hint) hint.style.display = 'none';    // auto-start worked — hide the hint
  } else {
    cameraAutoStarted = false;                // failed — allow retry on next click
    if (btn) btn.style.display = 'inline-block';
    if (hint) {                               // tell the user how to start manually
      hint.style.display = 'inline-block';
      hint.textContent = '⚠️ Pindoti ang "📷 Start Camera" button aron magsugod';
    }
    console.log('Auto camera start blocked, manual start required');
  }
}
// Skip clicks on control buttons — btnStartCam/btnSwitchCam/btnCapture already call
// startCamera() in their own handlers (avoids racing two concurrent getUserMedia calls).
document.body.addEventListener('click', (e) => {
  if (e.target && e.target.closest && e.target.closest('button')) return;
  tryAutoStartCamera();
});

// --- Camera helpers ---
async function getCameras() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter(d => d.kind === 'videoinput');
}

async function startCamera(facing = 'environment') {
  try {
    if (currentStream) {
      currentStream.getTracks().forEach(t => t.stop());
      currentStream = null;
    }
    const cameras = await getCameras();
    let deviceId = undefined;
    if (cameras.length > 0) {
      const match = cameras.find(c => (c.label || '').toLowerCase().includes(facing === 'environment' ? 'back' : 'front'))
        || cameras.find(c => facing === 'environment' && !/selfie|front/i.test(c.label))
        || cameras[0];
      deviceId = match.deviceId;
    }
    const constraints = { video: { width: 640, height: 480, facingMode: facing, deviceId: deviceId ? { exact: deviceId } : undefined } };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    currentStream = stream;
    currentFacing = facing;
    const v = document.getElementById('cam');
    v.srcObject = stream;
    v.style.display = 'block';
    document.getElementById('camStatus').textContent = '📷 Camera ON';
    document.getElementById('btnStartCam').textContent = '📷 Camera ON';
    document.getElementById('btnStartCam').classList.add('active');
    document.getElementById('btnSwitchCam').style.display = 'inline-block';
    document.getElementById('btnCapture').style.display = 'inline-block';
    document.getElementById('btnTorch').style.display = facing === 'environment' ? 'inline-block' : 'none';
    if (autoMode) startAutoClassify();
    return true;
  } catch (e) {
    console.error('Camera start failed:', e);
    alert('Camera blocked: ' + e.message + '\nTip: gamita http://localhost o http://192.168.x.x, dili file://');
    return false;
  }
}

function stopCamera() {
  if (currentStream) {
    currentStream.getTracks().forEach(t => t.stop());
    currentStream = null;
  }
  stopAutoClassify();
  document.getElementById('cam').srcObject = null;
  document.getElementById('camStatus').textContent = '📷 Camera OFF';
  document.getElementById('btnStartCam').textContent = '📷 Start Camera';
  document.getElementById('btnStartCam').classList.remove('active');
  document.getElementById('btnSwitchCam').style.display = 'none';
  document.getElementById('btnCapture').style.display = 'none';
  // Auto-start hides these — restore them when the camera turns off so the user
  // can restart manually, and allow the next page click to auto-start again.
  document.getElementById('btnStartCam').style.display = 'inline-block';
  document.getElementById('camHint').style.display = 'inline-block';
  cameraAutoStarted = false;
  document.getElementById('btnTorch').style.display = 'none';
}

function startAutoClassify() {
  stopAutoClassify();
  autoClassifyTimer = setInterval(async () => {
    if (!autoMode || busyClassifying || !currentStream || !tfliteModel) return;
    try {
      const q = await fetch('api/get_status.php').then(r => r.json());
      if ((q.queue || 0) > 0) return;
    } catch (e) {}
    await runClassify(true);
  }, AUTO_CAPTURE_MS);
}

function stopAutoClassify() {
  if (autoClassifyTimer) { clearInterval(autoClassifyTimer); autoClassifyTimer = null; }
}

async function toggleTorch() {
  if (!currentStream) return;
  const track = currentStream.getVideoTracks()[0];
  if (!track) return;
  try {
    const caps = track.getCapabilities();
    if (caps.torch) {
      const current = track.getSettings().torch || false;
      await track.applyConstraints({ advanced: [{ torch: !current }] });
      document.getElementById('btnTorch').textContent = current ? '🔦 Torch' : '🔦 Torch ON';
    } else {
      alert('Torch not supported on this camera');
    }
  } catch (e) { console.error('torch error', e); }
}

function captureFrame() {
  const canvas = document.getElementById('snapshot');
  const ctx = canvas.getContext('2d');
  const video = document.getElementById('cam');
  if (!video.srcObject) return null;
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  ctx.drawImage(video, 0, 0);
  return canvas;
}

function prepareModelInput(canvas) {
  const out = document.createElement('canvas');
  out.width = 224; out.height = 224;
  const oCtx = out.getContext('2d');
  const size = Math.min(canvas.width, canvas.height);
  const sx = (canvas.width - size) / 2;
  const sy = (canvas.height - size) / 2;
  oCtx.drawImage(canvas, sx, sy, size, size, 0, 0, 224, 224);
  return out;
}
// Button handlers
document.getElementById('btnStartCam').onclick = async () => {
  if (currentStream) { stopCamera(); return; }
  await startCamera(currentFacing);
};
document.getElementById('btnSwitchCam').onclick = async () => {
  await startCamera(currentFacing === 'environment' ? 'user' : 'environment');
};
document.getElementById('btnCapture').onclick = async () => {
  if (!currentStream) { await startCamera(); return; }
  await runClassify(false);
};
document.getElementById('btnTorch').onclick = toggleTorch;
document.getElementById('btnClassify').onclick = async () => { await runClassify(false); };

async function runClassify(isAuto) {
  const rawCanvas = captureFrame();
  if (!rawCanvas) {
    if (!isAuto) alert('Start camera first bro!');
    return;
  }
  if (!tfliteModel) {
    showPred('Walay TFLite model — gamita ang Manual override sa ubos.', 'reject');
    return;
  }
  try {
    showPred('🧠 Ga-classify...', '');
    const modelCanvas = prepareModelInput(rawCanvas);
    let input = tf.browser.fromPixels(modelCanvas).toFloat().div(255).expandDims(0);
    let out = tfliteModel.predict(input);
    if (Array.isArray(out)) out = out[0];
    const arr = Array.from(await out.data());
    input.dispose(); if (out.dispose) out.dispose();
    modelCanvas.remove();

    let detail = arr.map((v, i) => (LABELS[i] || ('Class' + i)) + ': ' + (v <= 1 && v >= 0 ? (v * 100).toFixed(1) + '%' : v.toFixed(3))).join(' | ');
    console.log(detail);
    let best = 0;
    for (let i = 1; i < arr.length; i++) if (arr[i] > arr[best]) best = i;
    let conf = arr[best];
    const sum = arr.reduce((a, b) => a + Math.exp(b), 0);
    const soft = arr.map(v => Math.exp(v) / sum);
    if (conf < 0 || conf > 1 || Math.abs(arr.reduce((a, b) => a + b, 0) - 1) > 0.25) {
      best = 0;
      for (let i = 1; i < soft.length; i++) if (soft[i] > soft[best]) best = i;
      conf = soft[best];
    }
    conf = conf <= 1 ? conf * 100 : conf;
    const label = LABELS[best] || ('Class' + best);
    console.log('pred:', label, conf);

    if (isAuto) {
      if (label === stableWinner) stableCount++;
      else { stableWinner = label; stableCount = 1; }
      console.log('stability:', stableWinner, stableCount + '/' + STABLE_COUNT_NEEDED);
      if (stableCount < STABLE_COUNT_NEEDED) {
        showPred(`🔍 Nakita: ${label} ${conf.toFixed(1)}% (${stableCount}/${STABLE_COUNT_NEEDED} stable) — verify pa...<br><small>${detail}</small>`, '');
        return;
      }
      const sorted = [...arr].sort((a, b) => b - a);
      const gap = (sorted[0] <= 1 ? sorted[0] * 100 : sorted[0]) - (sorted[1] <= 1 ? sorted[1] * 100 : sorted[1]);
      if (gap < EMPTY_MARGIN) {
        stableWinner = ''; stableCount = 0;
        showPred(`❓ Dili klaro (gap ${gap.toFixed(1)}% < ${EMPTY_MARGIN}%) — background lang, dili mo-fire.<br><small>${detail}</small>`, 'reject');
        return;
      }
      if (Date.now() - lastFireTime < COOLDOWN_MS) {
        showPred(`⏳ Cooldown — hulat sa next cycle...<br><small>${detail}</small>`, '');
        return;
      }
      lastFireTime = Date.now();
      stableWinner = ''; stableCount = 0;
    }

    await fetch('api/log_pred.php', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scores: arr, labels: LABELS })
    }).catch(() => null);
    sendClassify(label, conf, detail);
  } catch (e) {
    console.error(e);
    showPred('Classify error: ' + (e.message || e), 'reject');
  }
}

// Manual buttons
document.querySelectorAll('[data-manual]').forEach(b => {
  b.onclick = () => {
    const conf = parseFloat(document.getElementById('manualConf').value || '0');
    sendClassify(b.dataset.manual, conf);
  };
});

async function sendClassify(waste_type, confidence, detail) {
  showPred(`Sending: ${waste_type} ${confidence.toFixed(1)}%...${detail ? '<br><small>' + detail + '</small>' : ''}`, '');
  const r = await fetch('api/classify.php', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ waste_type, confidence })
  });
  const data = await r.json();
  if (data.result === 'FLAP') {
    showPred(`✅ ${waste_type} ${confidence.toFixed(1)}% → FLAP gate (servo1 → ${data.gate_angle}°)${detail ? '<br><small>' + detail + '</small>' : ''}`, 'flap');
  } else if (data.result === 'NEEDS_MANUAL_INSPECTION') {
    showPred(`⚠️ ${waste_type} ${confidence.toFixed(1)}% → Low confidence - verification required. No sorting command was sent. <a href="alerts.html">Review in Alerts</a>${detail ? '<br><small>' + detail + '</small>' : ''}`, 'reject');
  } else {
    showPred('Error: ' + (data.error || 'unknown'), 'reject');
  }
}
function showPred(html, cls) {
  const box = document.getElementById('predBox');
  box.className = 'pred-box ' + cls;
  box.innerHTML = html;
}
