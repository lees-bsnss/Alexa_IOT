// ============================================================
// ESP32-CAM (AI Thinker) SMART WASTE FULL AUTO FIXED
// Board: AI Thinker ESP32-CAM | Baud 115200
// Lib: esp32 by Espressif v2.x
// WiFi: d arthur's 2024-EXT | Server: http://192.168.0.102/Capstone2026
// Upload kada 6s, walay pindot!
// ============================================================
#include "esp_camera.h"
#include <WiFi.h>
#include <HTTPClient.h>
const char* WIFI_SSID = "d arthur's 2024-EXT";
const char* WIFI_PASS = "arthur123456";
const char* SERVER = "http://192.168.0.102/Capstone2026";
#define PWDN_GPIO_NUM 32
#define RESET_GPIO_NUM -1
#define XCLK_GPIO_NUM 0
#define SIOD_GPIO_NUM 26
#define SIOC_GPIO_NUM 27
#define Y9_GPIO_NUM 35
#define Y8_GPIO_NUM 34
#define Y7_GPIO_NUM 39
#define Y6_GPIO_NUM 36
#define Y5_GPIO_NUM 21
#define Y4_GPIO_NUM 19
#define Y3_GPIO_NUM 18
#define Y2_GPIO_NUM 5
#define VSYNC_GPIO_NUM 25
#define HREF_GPIO_NUM 23
#define PCLK_GPIO_NUM 22
#define SNAP_INTERVAL_MS 6000
unsigned long lastSnap = 0;