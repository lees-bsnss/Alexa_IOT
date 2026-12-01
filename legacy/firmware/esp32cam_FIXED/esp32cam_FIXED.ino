// ============================================================
// ESP32-CAM (AI Thinker) - SMART WASTE MONITORING
// Board: AI Thinker ESP32-CAM | Baud 115200
// ============================================================

#include "esp_camera.h"
#include <WiFi.h>
#include <HTTPClient.h>

// ================= CONFIGURE THESE =================
const char* WIFI_SSID     = "South_Borders_69";
const char* WIFI_PASS     = "KuyaAike2025";
const char* SERVER        = "http://192.168.0.102/Capstone2026";

#define SNAP_INTERVAL_MS  5000
#define HEARTBEAT_MS      6000
// ===================================================

// AI-Thinker ESP32-CAM camera pin map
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

unsigned long lastSnap   = 0;
unsigned long lastHeartbeat = 0;
unsigned long wifiLostAt = 0;
bool cameraOk = false;

// ----------------------------------------------------------
// Connect to WiFi
// ----------------------------------------------------------
bool connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);
  delay(500);
  WiFi.setSleep(false);
  WiFi.setTxPower(WIFI_POWER_19_5dBm);

  Serial.println("\n[WiFi] Connecting...");
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 60) {
    delay(500);
    Serial.print(".");
    tries++;
  }

  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("\n[WiFi] FAILED to connect");
    return false;
  }

  Serial.println("\n[WiFi] Connected");
  Serial.print("[WiFi] IP: ");
  Serial.println(WiFi.localIP());
  Serial.printf("[WiFi] RSSI: %d dBm\n", WiFi.RSSI());
  return true;
}

// ----------------------------------------------------------
// Initialize OV2640 camera
// ----------------------------------------------------------

bool initCamera() {
  Serial.println("[Camera] Checking PSRAM...");

  Serial.printf("[Camera] PSRAM found: %s\n",
                psramFound() ? "YES" : "NO");
  Serial.printf("[Camera] PSRAM size: %u bytes\n",
                ESP.getPsramSize());

  if (!psramFound()) {
    Serial.println("[Camera] ERROR: PSRAM not detected!");
    return false;
  }

  pinMode(PWDN_GPIO_NUM, OUTPUT);
  digitalWrite(PWDN_GPIO_NUM, LOW);
  delay(200);

  camera_config_t config = {};

  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;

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

  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;

  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;

  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;

  config.frame_size = FRAMESIZE_QVGA;
  config.jpeg_quality = 15;

  config.fb_count = 1;
  config.fb_location = CAMERA_FB_IN_PSRAM;
  config.grab_mode = CAMERA_GRAB_WHEN_EMPTY;

  esp_err_t err = esp_camera_init(&config);

  if (err != ESP_OK) {
    Serial.printf("[Camera] Initialization failed: 0x%x\n", err);
    return false;
  }

  sensor_t *s = esp_camera_sensor_get();

  if (s) {
    s->set_framesize(s, FRAMESIZE_QQVGA);
    s->set_quality(s, 20);
  }

  Serial.println("[Camera] Initialized successfully!");

  for (int i = 0; i < 3; i++) {
    camera_fb_t *fb = esp_camera_fb_get();

    if (fb) {
      Serial.printf("[Camera] Test frame: %u bytes\n", fb->len);
      esp_camera_fb_return(fb);
    } else {
      Serial.println("[Camera] Test capture failed");
    }

    delay(500);
  }

  return true;
}

// ----------------------------------------------------------
// Upload JPEG frame (memory-safe, compatible HTTPClient)
// ----------------------------------------------------------
bool uploadSnap(camera_fb_t* fb) {
  unsigned long t0 = millis();
  if (!fb || fb->len == 0) {
    Serial.println("[Snap] Empty frame buffer");
    return false;
  }

  WiFiClient client;
  client.setTimeout(30000);

  HTTPClient http;
  http.setTimeout(30000);
  http.begin(client, String(SERVER) + "/api/upload_snap.php");

  String boundary = "----ESP32CAMBoundary12345";
  String contentType = "multipart/form-data; boundary=" + boundary;

  String head = "--" + boundary + "\r\n";
  head += "Content-Disposition: form-data; name=\"snap\"; filename=\"snap.jpg\"\r\n";
  head += "Content-Type: image/jpeg\r\n\r\n";
  String tail = "\r\n--" + boundary + "--\r\n";

  size_t headLen = head.length();
  size_t tailLen = tail.length();
  size_t totalLen = headLen + fb->len + tailLen;

  http.addHeader("Content-Type", contentType);
  http.addHeader("Content-Length", String(totalLen));

  // Allocate buffer (try PSRAM first, fallback to regular malloc)
  uint8_t* buf = (uint8_t*)ps_malloc(totalLen);
  if (!buf) {
    buf = (uint8_t*)malloc(totalLen);
  }
  if (!buf) {
    Serial.println("[Snap] OOM!");
    http.end();
    return false;
  }

  memcpy(buf, head.c_str(), headLen);
  memcpy(buf + headLen, fb->buf, fb->len);
  memcpy(buf + headLen + fb->len, tail.c_str(), tailLen);

  int code = http.POST(buf, totalLen);
  String resp = http.getString();
  Serial.printf("[Snap] Uploaded %u bytes in %lums: %d %s\n",
                fb->len, millis() - t0, code, resp.c_str());

  free(buf);
  http.end();  // end() returns void
  return code == 200;
}

// ----------------------------------------------------------
// Capture and upload snapshot
// ----------------------------------------------------------
void takeAndUpload() {
  if (!cameraOk) return;

  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) {
    Serial.println("[Snap] Capture failed");
    return;
  }

  Serial.printf("[Snap] Captured %u bytes\n", fb->len);
  uploadSnap(fb);
  esp_camera_fb_return(fb);
}

// ----------------------------------------------------------
// Send heartbeat to /api/heartbeat.php
// ----------------------------------------------------------
void heartbeat(const char* info) {
  WiFiClient client;
  client.setTimeout(15000);

  HTTPClient http;
  http.setTimeout(15000);
  http.begin(client, String(SERVER) + "/api/heartbeat.php");
  http.addHeader("Content-Type", "application/json");

  String body = "{\"device\":\"esp32cam\",\"ip\":\"";
  body += WiFi.localIP().toString();
  body += "\",\"info\":\"";
  body += info;
  body += "\"}";

  int code = http.POST(body);
  String resp = http.getString();
  Serial.printf("[Heartbeat] %d %s\n", code, resp.c_str());
  http.end();
}

// ----------------------------------------------------------
// setup()
// ----------------------------------------------------------
void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n\n=== SMART WASTE ESP32-CAM ===");

  cameraOk = initCamera();
  if (!cameraOk) {
    Serial.println("[Camera] FAILED - continuing without camera");
  }

  if (!connectWiFi()) {
    Serial.println("[WiFi] Failed - restarting in 5s");
    delay(5000);
    ESP.restart();
  }

  heartbeat("boot OK");
  if (cameraOk) takeAndUpload();

  lastSnap        = millis();
  lastHeartbeat   = millis();
}

// ----------------------------------------------------------
// loop()
// ----------------------------------------------------------
void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    if (wifiLostAt == 0) wifiLostAt = millis();
    Serial.println("[WiFi] Lost, reconnecting...");
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    delay(1000);

    if (millis() - wifiLostAt > 30000) {
      Serial.println("[WiFi] Recovery timeout, restarting...");
      ESP.restart();
    }
    return;
  }
  wifiLostAt = 0;

  unsigned long now = millis();

  if (now - lastHeartbeat >= HEARTBEAT_MS) {
    lastHeartbeat = now;
    heartbeat("online");
  }

  if (now - lastSnap >= SNAP_INTERVAL_MS) {
    lastSnap = now;
    if (cameraOk) takeAndUpload();
  }

  delay(100);
}
