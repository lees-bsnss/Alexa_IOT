// ============================================================
// ESP32-CAM (AI Thinker) SMART WASTE — FULL AUTO FIXED
// Board: AI Thinker ESP32-CAM | Baud 115200 | ESP32 core v2.x
// WiFi: d arthur's 2024-EXT / arthur123456
// Server: http://192.168.0.102/Capstone2026
//
// This firmware:
//   1. Connects to WiFi (DHCP, max TX power, robust retry)
//   2. Sends heartbeat to /api/heartbeat.php every ~6s (device=esp32cam)
//      -> updates system_status.last_seen so dashboard shows ONLINE
//   3. Captures a JPEG frame and POSTs to /api/upload_snap.php every ~6s
//   4. Reconnects WiFi if dropped; restarts if it can't get back
// ============================================================
#include "esp_camera.h"
#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_SSID = "d arthur's 2024-EXT";
const char* WIFI_PASS = "arthur123456";
const char* SERVER   = "http://192.168.0.102/Capstone2026";

// AI-Thinker ESP32-CAM camera pin map
#define PWDN_GPIO_NUM  32
#define RESET_GPIO_NUM -1
#define XCLK_GPIO_NUM   0
#define SIOD_GPIO_NUM  26
#define SIOC_GPIO_NUM  27
#define Y9_GPIO_NUM    35
#define Y8_GPIO_NUM    34
#define Y7_GPIO_NUM    39
#define Y6_GPIO_NUM    36
#define Y5_GPIO_NUM    21
#define Y4_GPIO_NUM    19
#define Y3_GPIO_NUM    18
#define Y2_GPIO_NUM     5
#define VSYNC_GPIO_NUM 25
#define HREF_GPIO_NUM  23
#define PCLK_GPIO_NUM  22

#define SNAP_INTERVAL_MS 6000
#define HEARTBEAT_MS     6000

unsigned long lastSnap = 0;
unsigned long lastHeartbeat = 0;
unsigned long wifiLostAt = 0;
bool cameraOk = false;

// ----------------------------------------------------------
// Connect to WiFi: scan first, then DHCP, max TX power.
// ----------------------------------------------------------
bool connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect(true);
  delay(500);
  WiFi.setSleep(false);
  WiFi.setTxPower(WIFI_POWER_19_5dBm);

  Serial.println("Scanning WiFi...");
  int n = WiFi.scanNetworks();
  bool found = false;
  for (int i = 0; i < n; i++) {
    Serial.printf("  %s (%ddBm) %s\n", WiFi.SSID(i).c_str(), WiFi.RSSI(i),
                  WiFi.encryptionType(i) == WIFI_AUTH_OPEN ? "OPEN" : "SECURED");
    if (WiFi.SSID(i) == WIFI_SSID) {
      found = true;
      Serial.printf("  >> TARGET FOUND! signal %ddBm\n", WiFi.RSSI(i));
    }
  }
  if (!found) {
    Serial.println("!! TARGET WIFI WALA MAKIT-I! Check SSID/pass/EXT power.");
    return false;
  }
  WiFi.scanDelete();

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting WiFi");
  int tries = 0;
  while (WiFi.status() != WL_CONNECTED && tries < 60) {
    delay(500);
    Serial.print(".");
    tries++;
  }
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("\nWIFI CONNECT FAILED!");
    return false;
  }
  Serial.println("\nWiFi OK: " + WiFi.localIP().toString());
  Serial.printf("RSSI: %d dBm (>-70 good, <-80 weak)\n", WiFi.RSSI());
  return true;
}

// ----------------------------------------------------------
// Initialize the OV2640 camera on the AI-Thinker board.
// ----------------------------------------------------------
bool initCamera() {
  pinMode(PWDN_GPIO_NUM, OUTPUT);
  digitalWrite(PWDN_GPIO_NUM, LOW);
  pinMode(33, OUTPUT);
  digitalWrite(33, LOW);
  delay(500);

  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk     = XCLK_GPIO_NUM;
  config.pin_pclk     = PCLK_GPIO_NUM;
  config.pin_vsync    = VSYNC_GPIO_NUM;
  config.pin_href     = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn     = PWDN_GPIO_NUM;
  config.pin_reset    = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size   = FRAMESIZE_VGA;
  config.jpeg_quality = 12;
  config.fb_count     = 1;
  config.fb_location  = CAMERA_FB_IN_PSRAM;
  config.grab_mode    = CAMERA_GRAB_LATEST;
  if (psramFound()) {
    config.fb_count = 2;
  }

  esp_err_t err = ESP_FAIL;
  for (int a = 1; a <= 3; a++) {
    err = esp_camera_init(&config);
    if (err == ESP_OK) break;
    Serial.printf("Cam try %d fail 0x%x, retry...\n", a, err);
    delay(1000);
    digitalWrite(PWDN_GPIO_NUM, HIGH); delay(300);
    digitalWrite(PWDN_GPIO_NUM, LOW);  delay(500);
  }
  if (err != ESP_OK) {
    Serial.println("Camera init FAILED");
    return false;
  }

  // Tweak sensor settings for indoor lighting
  sensor_t* s = esp_camera_sensor_get();
  if (s) {
    s->set_brightness(s, 1);
    s->set_contrast(s, 1);
    s->set_saturation(s, 0);
    s->set_sharpness(s, 2);
    s->set_denoise(s, 0);
    s->set_quality(s, 12);
    s->set_framesize(s, FRAMESIZE_VGA);
    s->set_lenc(s, 1);
    s->set_raw_gma(s, 1);
    s->set_exposure_ctrl(s, 1);
    s->set_aec2(s, 1);
    s->set_ae_level(s, 1);
    s->set_gain_ctrl(s, 1);
    s->set_agc_gain(s, 10);
    s->set_awb_gain(s, 1);
    s->set_whitebal(s, 1);
  }

  // Warm-up: capture and discard a few frames so exposure/AWB stabilizes
  for (int i = 0; i < 3; i++) {
    camera_fb_t* wf = esp_camera_fb_get();
    if (wf) esp_camera_fb_return(wf);
    delay(100);
  }
  Serial.println("Camera warm-up done (exposure stable)");
  return true;
}

// ----------------------------------------------------------
// Upload a JPEG frame to /api/upload_snap.php (multipart/form-data)
// ----------------------------------------------------------
bool uploadSnap(camera_fb_t* fb) {
  if (!fb || fb->len == 0) return false;
  unsigned long t0 = millis();
  WiFiClient client; client.setTimeout(8000);
  HTTPClient http; http.setTimeout(12000);
  http.begin(client, String(SERVER) + "/api/upload_snap.php");
  String boundary = "----ESP32CAM1234";
  String head = "--" + boundary + "\r\n"
    "Content-Disposition: form-data; name=\"snap\"; filename=\"snap.jpg\"\r\n"
    "Content-Type: image/jpeg\r\n\r\n";
  String tail = "\r\n--" + boundary + "--\r\n";
  size_t totalLen = head.length() + fb->len + tail.length();
  http.addHeader("Content-Type", "multipart/form-data; boundary=" + boundary);
  uint8_t* buf = (uint8_t*)malloc(totalLen);
  if (!buf) {
    Serial.println("OOM!");
    http.end();
    return false;
  }
  memcpy(buf, head.c_str(), head.length());
  memcpy(buf + head.length(), fb->buf, fb->len);
  memcpy(buf + head.length() + fb->len, tail.c_str(), tail.length());
  int code = http.POST(buf, totalLen);
  String resp = http.getString();
  Serial.printf("Upload %u bytes in %lums: %d %s\n",
                fb->len, millis() - t0, code, resp.c_str());
  free(buf);
  http.end();
  return code == 200;
}

// ----------------------------------------------------------
// Take a snapshot, upload it.
// ----------------------------------------------------------
void takeAndUpload() {
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) {
    Serial.println("Capture failed");
    return;
  }
  Serial.printf("Captured %u bytes\n", fb->len);
  uploadSnap(fb);
  esp_camera_fb_return(fb);
}

// ----------------------------------------------------------
// POST heartbeat to /api/heartbeat.php
//   { "device": "esp32cam", "ip": "...", "info": "..." }
// Updates system_status.last_seen so dashboard shows ONLINE.
// ----------------------------------------------------------
void heartbeat(const char* info) {
  HTTPClient http;
  http.begin(String(SERVER) + "/api/heartbeat.php");
  http.addHeader("Content-Type", "application/json");
  String body = String("{\"device\":\"esp32cam\",\"ip\":\"")
              + WiFi.localIP().toString()
              + "\",\"info\":\"" + info + "\"}";
  int code = http.POST(body);
  String resp = http.getString();
  Serial.printf("Heartbeat: %d %s\n", code, resp.c_str());
  http.end();
}

// ----------------------------------------------------------
// setup()
// ----------------------------------------------------------
void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("\n\n=== SMART WASTE ESP32-CAM FULL AUTO ===");

  // 1) Camera first
  cameraOk = initCamera();
  if (!cameraOk) {
    Serial.println("Camera FAILED — continuing without camera for heartbeat");
  } else {
    Serial.println("Camera OK");
  }

  // 2) Connect WiFi
  if (!connectWiFi()) {
    Serial.println("WiFi failed, restarting in 5s...");
    delay(5000);
    ESP.restart();
  }

  // 3) Boot heartbeat + first snapshot
  heartbeat("boot OK");
  if (cameraOk) takeAndUpload();
  lastSnap = millis();
  lastHeartbeat = millis();
}

// ----------------------------------------------------------
// loop() — every SNAP_INTERVAL_MS: upload snap + send heartbeat
//           If WiFi drops, try reconnect; restart after 30s.
// ----------------------------------------------------------
void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    if (wifiLostAt == 0) wifiLostAt = millis();
    Serial.println("WiFi lost, reconnecting...");
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    delay(1000);
    if (millis() - wifiLostAt > 30000) {
      Serial.println("WiFi recovery timeout (30s), restarting...");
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
