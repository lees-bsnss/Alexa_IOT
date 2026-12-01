/*
  ESP32-CAM (AI-Thinker) waste classifier - Edge Impulse style structure
  Model : waste_model_int8.tflite (96x96x3 int8 in, 3 classes out)
  Labels: plastic, paper, bio

  Works like the Edge Impulse ESP32-CAM example:
    ei_camera_init()      -> camera setup (JPEG QVGA, same as the EI example)
    ei_camera_capture()   -> grab frame, JPEG -> RGB888, BGR->RGB swap, bilinear resize to 96x96
    run_classifier()      -> TFLite Micro Invoke with DSP / Classification timing
    print predictions     -> "Predictions (DSP: x ms., Classification: y ms.)" + one line per label

  Two modes (USE_TRIGGER):
    0 = continuous, like the EI example (capture + classify + print forever, for testing)
    1 = trigger mode: wait for TRIGGER_PIN HIGH, classify for WINDOW_MS, average the
        results, send ONE result line, then wait for TRIGGER_PIN LOW before re-arming.

  Serial (UART0, GPIO1 TX / GPIO3 RX):
    - Human readable EI-style text is printed for debugging.
    - The machine line for the main ESP32 always starts with  RESULT:
        RESULT:plastic,87      (label, confidence %)
        RESULT:unknown,42      (confidence below CONF_THRESHOLD)
        RESULT:no_object,0     (frame presence check failed - empty belt)
        Optional 3rd field = uploaded image filename (admin review):
        RESULT:plastic,87,device_20261127_120000_a1b2c3.jpg
      The main ESP32 should ignore every line that does not start with "RESULT:".

  Libraries: TensorFlowLite_ESP32 (Library Manager). esp32-camera is in the ESP32 core.
  Board: AI Thinker ESP32-CAM, PSRAM: Enabled.
  Sketch folder must be named waste_cam_ei and contain waste_cam_ei.ino + model_data.h
*/

#include <Arduino.h>
#include "esp_camera.h"
#include "img_converters.h"
#include "esp_heap_caps.h"

#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClient.h>

#include <TensorFlowLite_ESP32.h>
#include "tensorflow/lite/micro/micro_error_reporter.h"
#include "tensorflow/lite/micro/micro_interpreter.h"
#include "tensorflow/lite/micro/micro_mutable_op_resolver.h"
#include "tensorflow/lite/schema/schema_generated.h"
#ifndef TFLITE_SCHEMA_VERSION
#define TFLITE_SCHEMA_VERSION 3
#endif

#include "model_data.h"   // waste_model[], waste_model_len

// ---------------- settings ----------------
#define USE_TRIGGER          0          // 0 = continuous (EI example), 1 = trigger + window
#define TRIGGER_PIN          13         // from main ESP32 GPIO 23
#define WINDOW_MS            3000       // trigger mode: how long to look
#define MAX_INFERENCES       8          // trigger mode: max inferences per window
#define INFERENCE_INTERVAL_MS 500       // continuous mode: pause between inferences
#define CONF_THRESHOLD       0.60f      // top class below this -> "unknown"
#define MARGIN_THRESHOLD     0.20f      // top class must beat the 2nd class by this much, else "unknown"

// ---- Object-presence gate (empty-frame detection) ----
// The 3-class model has NO "empty" class and will happily classify an empty
// belt. Before accepting a classification we measure frame texture: an empty
// conveyor is smooth (low gradient energy), a waste item adds edges/texture.
// PRESENCE_THRESHOLD MUST be calibrated on the real rig:
//   1) Set PRESENCE_DEBUG 1, flash, run with an EMPTY belt for ~1 min,
//      note the printed scores, then with a waste item, note those scores.
//   2) Set PRESENCE_THRESHOLD midway between the two clusters.
//   3) Set PRESENCE_DEBUG 0 for production.
// If calibration is skipped the default is conservative-LOW on purpose?
// NO - default is a mid guess; an uncalibrated threshold can false-accept
// empty frames OR false-reject real items. CALIBRATE BEFORE DEPLOYING.
#define PRESENCE_THRESHOLD   8.0f       // mean |dx|+|dy| luminance gradient (0..510 scale)
#define PRESENCE_DEBUG       1          // 1 = print presence score every frame (calibration)
#define ARENA_INTERNAL_SIZE  (112 * 1024)   // tried first: internal RAM is MUCH faster than PSRAM
#define ARENA_PSRAM_SIZE     (200 * 1024)   // fallback if internal RAM is too small

// false = squash the whole frame into 96x96, true = center-crop to a square first.
// Use the same as when you trained the model.
#define CROP_SQUARE          false

// ---- Image upload (admin review workflow) ----
// Kung ma-classify ang camera og present frame, i-upload ang JPEG sa
// api/device_capture.php ug i-apil ang filename sa RESULT line:
//   RESULT:plastic,87,device_20261127_120000_a1b2c3.jpg
// Kung walay WiFi/server, RESULT gihapon magawas - walay image field.
#define WIFI_SSID           "South_Borders_69"
#define WIFI_PASSWORD       "KuyaAike2025"
#define SERVER_URL          "http://192.168.0.102/Capstone2026/legacy"
#define UPLOAD_TIMEOUT_MS   8000

#define CAM_W                320        // QVGA capture size
#define CAM_H                240
#define MODEL_W              96
#define MODEL_H              96
#define NUM_CLASSES          3
static const char* LABELS[NUM_CLASSES] = { "plastic", "paper", "bio" };

// ---------------- AI-Thinker ESP32-CAM pins ----------------
#define PWDN_GPIO_NUM     32
#define RESET_GPIO_NUM    -1
#define XCLK_GPIO_NUM      0
#define SIOD_GPIO_NUM     26
#define SIOC_GPIO_NUM     27
#define Y9_GPIO_NUM       35
#define Y8_GPIO_NUM       34
#define Y7_GPIO_NUM       39
#define Y6_GPIO_NUM       36
#define Y5_GPIO_NUM       21
#define Y4_GPIO_NUM       19
#define Y3_GPIO_NUM       18
#define Y2_GPIO_NUM        5
#define VSYNC_GPIO_NUM    25
#define HREF_GPIO_NUM     23
#define PCLK_GPIO_NUM     22

// ---------------- globals ----------------
static tflite::MicroErrorReporter micro_error_reporter;
static tflite::ErrorReporter* error_reporter = &micro_error_reporter;
static const tflite::Model* model = nullptr;
static tflite::MicroInterpreter* interpreter = nullptr;
static TfLiteTensor* input = nullptr;
static TfLiteTensor* output = nullptr;
static uint8_t* tensor_arena = nullptr;
static uint8_t* snapshot_buf = nullptr;      // full-size RGB888 (BGR order) frame

static bool is_initialised = false;
static bool armed = true;

typedef struct {
  float value[NUM_CLASSES];
  uint32_t dsp_ms;               // capture + convert + resize time
  uint32_t classification_ms;    // Invoke() time
  bool present;                  // frame passed the object-presence gate
  float presence_score;          // raw texture score (for calibration/debug)
} result_t;

// ---------------- camera (EI style) ----------------
bool ei_camera_init() {
  if (is_initialised) return true;

  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk = XCLK_GPIO_NUM;
  config.pin_pclk = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href = HREF_GPIO_NUM;
  config.pin_sccb_sda = SIOD_GPIO_NUM;
  config.pin_sccb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;       // same as the EI example
  config.frame_size   = FRAMESIZE_QVGA;
  config.jpeg_quality = 12;
  config.fb_count     = 2;
  config.fb_location  = CAMERA_FB_IN_PSRAM;
  config.grab_mode    = CAMERA_GRAB_LATEST;

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x\n", err);
    return false;
  }

  sensor_t* s = esp_camera_sensor_get();
  if (s->id.PID == OV3660_PID) {              // same tweak as the EI example
    s->set_vflip(s, 1);
    s->set_brightness(s, 1);
    s->set_saturation(s, 0);
  }

  is_initialised = true;
  return true;
}

void ei_camera_deinit() {
  if (!is_initialised) return;
  esp_camera_deinit();
  is_initialised = false;
}

// Bilinear sample of one channel from the BGR888 snapshot. ch: 0=R, 1=G, 2=B
static inline float sampleChannel(int x0, int y0, int x1, int y1, float fx, float fy, int ch) {
  // snapshot_buf is BGR (esp32-camera issue #379), so R is at +2, G at +1, B at +0
  int off = 2 - ch;
  float p00 = snapshot_buf[(y0 * CAM_W + x0) * 3 + off];
  float p10 = snapshot_buf[(y0 * CAM_W + x1) * 3 + off];
  float p01 = snapshot_buf[(y1 * CAM_W + x0) * 3 + off];
  float p11 = snapshot_buf[(y1 * CAM_W + x1) * 3 + off];
  float top = p00 + (p10 - p00) * fx;
  float bot = p01 + (p11 - p01) * fx;
  return top + (bot - top) * fy;
}

// Capture a frame and write the 96x96 RGB values straight into the model input tensor.
// Model input is int8 with scale 1.0 / zero point -128, so q = pixel(0..255) - 128.
bool ei_camera_capture() {
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) {
    Serial.println("Camera capture failed");
    return false;
  }

  bool ok = fmt2rgb888(fb->buf, fb->len, PIXFORMAT_JPEG, snapshot_buf);
  esp_camera_fb_return(fb);
  if (!ok) {
    Serial.println("Conversion failed");
    return false;
  }

  int cropX = 0, cropY = 0, cropW = CAM_W, cropH = CAM_H;
  if (CROP_SQUARE) {
    int s = min(CAM_W, CAM_H);
    cropX = (CAM_W - s) / 2;
    cropY = (CAM_H - s) / 2;
    cropW = s;
    cropH = s;
  }

  int8_t* dst = input->data.int8;
  float scaleX = (float)cropW / MODEL_W;
  float scaleY = (float)cropH / MODEL_H;

  for (int y = 0; y < MODEL_H; y++) {
    float sy = (y + 0.5f) * scaleY - 0.5f;
    if (sy < 0) sy = 0;
    int y0 = (int)sy;
    int y1 = min(y0 + 1, cropH - 1);
    float fy = sy - y0;
    y0 += cropY;
    y1 += cropY;

    for (int x = 0; x < MODEL_W; x++) {
      float sx = (x + 0.5f) * scaleX - 0.5f;
      if (sx < 0) sx = 0;
      int x0 = (int)sx;
      int x1 = min(x0 + 1, cropW - 1);
      float fx = sx - x0;
      x0 += cropX;
      x1 += cropX;

      for (int c = 0; c < 3; c++) {
        float v = sampleChannel(x0, y0, x1, y1, fx, fy, c);
        *dst++ = (int8_t)((int)(v + 0.5f) - 128);
      }
    }
  }
  return true;
}

// Object-presence heuristic: mean |dx|+|dy| luminance gradient over a strided
// sample of the BGR888 snapshot. Empty conveyor ~= smooth/low score; waste
// item adds edges and texture. See PRESENCE_THRESHOLD calibration notes above.
float framePresenceScore() {
  if (!snapshot_buf) return 0.0f;
  const int step = 8;                       // 40x30 sample grid on 320x240
  double sum = 0.0;
  int n = 0;
  for (int y = 0; y + step < CAM_H; y += step) {
    for (int x = 0; x + step < CAM_W; x += step) {
      int i  = (y * CAM_W + x) * 3;
      int ix = (y * CAM_W + x + step) * 3;
      int iy = ((y + step) * CAM_W + x) * 3;
      int g0  = (snapshot_buf[i]   + snapshot_buf[i+1]   + snapshot_buf[i+2])   / 3;
      int gx  = (snapshot_buf[ix]  + snapshot_buf[ix+1]  + snapshot_buf[ix+2])  / 3;
      int gy  = (snapshot_buf[iy]  + snapshot_buf[iy+1]  + snapshot_buf[iy+2])  / 3;
      sum += abs(gx - g0) + abs(gy - g0);
      n++;
    }
  }
  return n ? (float)(sum / n) : 0.0f;
}

// ---------------- classifier (EI style run_classifier) ----------------
bool run_classifier(result_t* res) {
  uint32_t t0 = millis();
  res->present = false;
  res->presence_score = 0.0f;
  if (!ei_camera_capture()) return false;
  res->dsp_ms = millis() - t0;

  res->presence_score = framePresenceScore();
#if PRESENCE_DEBUG
  Serial.printf("[presence] score=%.2f (threshold %.2f)\n", res->presence_score, (float)PRESENCE_THRESHOLD);
#endif
  if (res->presence_score < PRESENCE_THRESHOLD) {
    return true;                 // frame captured, but no object -> skip Invoke
  }
  res->present = true;

  uint32_t t1 = millis();
  if (interpreter->Invoke() != kTfLiteOk) {
    Serial.println("Invoke failed");
    return false;
  }
  res->classification_ms = millis() - t1;

  for (int i = 0; i < NUM_CLASSES; i++) {
    res->value[i] = (output->data.int8[i] - output->params.zero_point) * output->params.scale;
  }
  return true;
}

void print_predictions(const result_t& res) {
  Serial.printf("Predictions (DSP: %d ms., Classification: %d ms., Anomaly: %d ms.): \n",
                (int)res.dsp_ms, (int)res.classification_ms, 0);
  Serial.printf("Predictions:\r\n");
  for (int i = 0; i < NUM_CLASSES; i++) {
    Serial.printf("  %s: ", LABELS[i]);
    Serial.printf("%.5f\r\n", res.value[i]);
  }
}

// ---------------- image upload ----------------
bool camWifiConnected() {
  return WiFi.status() == WL_CONNECTED;
}

bool connectCamWifi() {
  if (camWifiConnected()) return true;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 10000) delay(250);
  if (camWifiConnected()) {
    Serial.printf("[WiFi] connected, IP %s\n", WiFi.localIP().toString().c_str());
    return true;
  }
  Serial.println("[WiFi] not connected - classification continues without image upload");
  return false;
}

// Mo-capture og fresh JPEG frame ug i-upload ngadto sa device_capture.php.
// Mo-return og filename (e.g. device_20261127_120000_a1b2c3.jpg) o "" kung failed.
String uploadSnapshot(const char* label, int confPct) {
  if (!camWifiConnected()) connectCamWifi();
  if (!camWifiConnected()) return "";

  // i-parse ang SERVER_URL: http://host[:port]/base
  String base = String(SERVER_URL);
  String hostport = base.substring(7);                    // strip "http://"
  String path = "/api/device_capture.php";
  int slash = hostport.indexOf('/');
  if (slash >= 0) { path = hostport.substring(slash) + path; hostport = hostport.substring(0, slash); }
  int colon = hostport.indexOf(':');
  String host = colon >= 0 ? hostport.substring(0, colon) : hostport;
  uint16_t port = colon >= 0 ? (uint16_t)hostport.substring(colon + 1).toInt() : 80;

  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) { Serial.println("[upload] capture failed"); return ""; }

  String fname = "";
  WiFiClient wc;
  if (wc.connect(host.c_str(), port)) {
    String head = "------ecobin\r\nContent-Disposition: form-data; name=\"capture\"; filename=\"snap.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n";
    String tail = "\r\n------ecobin\r\nContent-Disposition: form-data; name=\"label\"\r\n\r\n" + String(label) +
                  "\r\n------ecobin\r\nContent-Disposition: form-data; name=\"confidence\"\r\n\r\n" + String(confPct) +
                  "\r\n------ecobin\r\nContent-Disposition: form-data; name=\"ts\"\r\n\r\n" + String(millis() / 1000) +
                  "\r\n------ecobin--\r\n";
    size_t total = head.length() + fb->len + tail.length();
    wc.printf("POST %s HTTP/1.1\r\nHost: %s\r\nContent-Type: multipart/form-data; boundary=----ecobin\r\nConnection: close\r\nContent-Length: %u\r\n\r\n",
              path.c_str(), host.c_str(), (unsigned)total);
    wc.print(head);
    wc.write(fb->buf, fb->len);
    wc.print(tail);

    // Basahon ang response - pangita ang "image":"..."
    String resp = "";
    uint32_t t0 = millis();
    while (wc.connected() && millis() - t0 < UPLOAD_TIMEOUT_MS && resp.length() < 8192) {
      while (wc.available()) {
        char c = (char)wc.read();
        resp += c;
        int p = resp.indexOf("\"image\":\"");
        if (p >= 0) {
          int s = p + 9, e = resp.indexOf("\"", s);
          if (e > s) fname = resp.substring(s, e);
        }
      }
      if (fname.length()) break;
      delay(1);
    }
    wc.stop();
  } else {
    Serial.println("[upload] TCP connect failed");
  }
  esp_camera_fb_return(fb);
  if (fname.length()) Serial.printf("[upload] saved %s\n", fname.c_str());
  else Serial.println("[upload] failed - no image for this event");
  return fname;
}
 
void send_result(const float* avg, const String& imageName = "") {
  int best = 0;
  for (int i = 1; i < NUM_CLASSES; i++) if (avg[i] > avg[best]) best = i;

  float second = -1.0f;
  for (int i = 0; i < NUM_CLASSES; i++) if (i != best && avg[i] > second) second = avg[i];

  int pct = (int)(avg[best] * 100);
  bool confident = (avg[best] >= CONF_THRESHOLD) && ((avg[best] - second) >= MARGIN_THRESHOLD);

  if (confident) {
    Serial.printf("RESULT:%s,%d%s\n", LABELS[best], pct, imageName.length() ? ("," + imageName).c_str() : "");
  } else {
    Serial.printf("RESULT:unknown,%d%s\n", pct, imageName.length() ? ("," + imageName).c_str() : "");
  }
}

// Creates the interpreter on the given arena. Returns false if the arena is too small.
static bool start_interpreter(tflite::MicroMutableOpResolver<6>& resolver, uint8_t* arena, size_t size) {
  interpreter = new tflite::MicroInterpreter(model, resolver, arena, size, error_reporter);
  if (interpreter->AllocateTensors() != kTfLiteOk) {
    delete interpreter;
    interpreter = nullptr;
    return false;
  }
  input  = interpreter->input(0);
  output = interpreter->output(0);
  return true;
}

// ---------------- model init ----------------
bool init_model() {
  model = tflite::GetModel(waste_model);
  if (model->version() != TFLITE_SCHEMA_VERSION) {
    Serial.println("Model schema version mismatch");
    return false;
  }

  static tflite::MicroMutableOpResolver<6> resolver;
  resolver.AddConv2D();
  resolver.AddMaxPool2D();
  resolver.AddMean();
  resolver.AddFullyConnected();
  resolver.AddSoftmax();
  resolver.AddReshape();

  snapshot_buf = (uint8_t*)heap_caps_malloc(CAM_W * CAM_H * 3, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
  if (!snapshot_buf) {
    Serial.println("Snapshot buffer allocation failed (is PSRAM enabled?)");
    return false;
  }

  Serial.printf("Largest free internal block: %u bytes\n",
                (unsigned)heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT));

  // 1) Try the arena in internal RAM (fast).
  bool ok = false;
  tensor_arena = (uint8_t*)heap_caps_malloc(ARENA_INTERNAL_SIZE, MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT);
  if (tensor_arena) {
    ok = start_interpreter(resolver, tensor_arena, ARENA_INTERNAL_SIZE);
    if (ok) Serial.println("Tensor arena: internal RAM (fast)");
    else { heap_caps_free(tensor_arena); tensor_arena = nullptr; }
  }

  // 2) Fall back to PSRAM (works, but inference is much slower).
  if (!ok) {
    tensor_arena = (uint8_t*)heap_caps_malloc(ARENA_PSRAM_SIZE, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (tensor_arena) ok = start_interpreter(resolver, tensor_arena, ARENA_PSRAM_SIZE);
    if (ok) Serial.println("Tensor arena: PSRAM (slow)");
  }
  if (!ok) {
    Serial.println("Could not allocate the tensor arena");
    return false;
  }

  Serial.printf("Model input: %d x %d x %d, arena used: %u bytes\n",
                input->dims->data[1], input->dims->data[2], input->dims->data[3],
                (unsigned)interpreter->arena_used_bytes());
  return true;
}

// ---------------- trigger mode: one averaged window ----------------
void run_window() {
  // drop stale frames still in the camera buffers
  for (int i = 0; i < 2; i++) {
    camera_fb_t* fb = esp_camera_fb_get();
    if (fb) esp_camera_fb_return(fb);
  }

  float sum[NUM_CLASSES] = {0};
  int n = 0;
  int emptyFrames = 0;
  uint32_t start = millis();

  while (millis() - start < WINDOW_MS && n + emptyFrames < MAX_INFERENCES) {
    if (digitalRead(TRIGGER_PIN) == LOW) break;
    result_t res;
    if (run_classifier(&res)) {
      if (!res.present) {
        emptyFrames++;
        continue;                        // no object in this frame - walay i-classify
      }
      print_predictions(res);
      for (int i = 0; i < NUM_CLASSES; i++) sum[i] += res.value[i];
      n++;
    }
  }

  if (n == 0) {
    // Empty belt dominated the window -> explicit no-object response.
    // Walay object sa frame = walay classification, walay sorting, walay record, walay image.
    Serial.println(emptyFrames > 0 ? "RESULT:no_object,0" : "RESULT:unknown,0");
    return;
  }
  for (int i = 0; i < NUM_CLASSES; i++) sum[i] /= n;

  // May actual waste sa frame -> i-upload ang image para sa admin review.
  // Best-guess label/conf para sa upload metadata (send_result mag-verify balik).
  int best = 0;
  for (int i = 1; i < NUM_CLASSES; i++) if (sum[i] > sum[best]) best = i;
  String imageName = uploadSnapshot(LABELS[best], (int)(sum[best] * 100));
  send_result(sum, imageName);
}

// ---------------- Arduino ----------------
void setup() {
  Serial.begin(115200);
  pinMode(TRIGGER_PIN, INPUT_PULLDOWN);
  delay(500);
  Serial.println("Waste classifier demo");

  if (!psramFound()) Serial.println("WARNING: PSRAM not found, enable PSRAM in Tools menu");
  if (!ei_camera_init()) { Serial.println("Failed to initialize Camera!"); while (true) delay(1000); }
  Serial.println("Camera initialized");
  if (!init_model())     { while (true) delay(1000); }
  connectCamWifi();      // optional - classification works ug walay WiFi

#if USE_TRIGGER
  Serial.println("Mode: trigger. Waiting for trigger pin HIGH...");
#else
  Serial.println("Mode: continuous");
  Serial.println("Starting inferencing in 2 seconds...");
  delay(2000);
#endif
}

void loop() {
#if USE_TRIGGER
  bool trig = digitalRead(TRIGGER_PIN) == HIGH;
  if (trig && armed) {
    armed = false;
    run_window();
  }
  if (!trig) armed = true;
  delay(10);
#else
  result_t res;
  if (run_classifier(&res)) {
    if (!res.present) {
      Serial.println("RESULT:no_object,0");
    } else {
      print_predictions(res);
      int best = 0;
      for (int i = 1; i < NUM_CLASSES; i++) if (res.value[i] > res.value[best]) best = i;
      String imageName = uploadSnapshot(LABELS[best], (int)(res.value[best] * 100));
      send_result(res.value, imageName);
    }
  }
  delay(INFERENCE_INTERVAL_MS);
#endif
}