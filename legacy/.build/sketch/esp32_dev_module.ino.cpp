#include <Arduino.h>
#line 1 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
// ============================================================
// ESP32 DEV MODULE — SMART WASTE CONVEYOR (Ultrasonic Stop)
// Logic: Servo swipe FIRST → Conveyor runs → Ultrasonic detects trash in bin → Conveyor STOP → Servo home
// Servo1 (GPIO13) = Gate/Flap   Servo2 (GPIO12) = Paper   Servo3 (GPIO14) = Plastic
// Bin3 (Biodegradable) = no servo, trash falls off conveyor end
// ============================================================

// ================= CONFIGURE THESE =================
const char* WIFI_SSID = "d arthur's 2024-EXT";
const char* WIFI_PASS = "arthur123456";
const char* SERVER = "http://192.168.1.10/Capstone2026"; // your PC IP from ipconfig
// ===================================================

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <ESP32Servo.h>

// ---------- Servo pins ----------
const int PIN_GATE = 13;    // Servo1 — Gate/Flap (opens to gate_angle from DB)
const int PIN_PAPER = 12;   // Servo2 — Paper bin swipe
const int PIN_PLASTIC = 14; // Servo3 — Plastic bin swipe

// ---------- L298N conveyor ----------
const int L298N_ENA = 27;  // PWM speed
const int L298N_IN1 = 26;  // direction A
const int L298N_IN2 = 25;  // direction B
const int CONVEYOR_SPEED = 180; // 0-255 (tune for your belt)
const int CONVEYOR_FREQ = 5000;
const int CONVEYOR_RES = 8;
const int CONVEYOR_CH = 0;  // legacy LEDC channel (Arduino core 2.x only)

// ---------- Ultrasonic sensors (one per bin) ----------
const int TRIG_PAPER = 5,  ECHO_PAPER = 18;
const int TRIG_PLASTIC = 19, ECHO_PLASTIC = 21;
const int TRIG_BIO = 22,   ECHO_BIO = 23;

// ---------- Drop/presence threshold (cm) ----------
const int DETECT_DISTANCE_CM = 15;  // trash is in bin when distance < this
const unsigned long CONVEYOR_TIMEOUT_MS = 15000; // max conveyor run time (safety)

// ---------- Servo positions — TUNE FOR YOUR HARDWARE ----------
const int GATE_CLOSED = 90;          // gate shut
const int SWIPE_HOME = 0;            // side servos home
const int PAPER_SWIPE_ANGLE = 45;    // tune: push trash into Paper bin
const int PLASTIC_SWIPE_ANGLE = 135; // tune: push trash into Plastic bin

// ---------- Global objects ----------
// NOTE: Servo1 (Gate/GPIO13) is intentionally NOT created — it stays put.
Servo servoPaper, servoPlastic;

struct Ultra { int trig, echo; const char* type; };
Ultra ultras[3] = {
  {TRIG_PAPER,  ECHO_PAPER,  "Paper"},
  {TRIG_PLASTIC,ECHO_PLASTIC,"Plastic"},
  {TRIG_BIO,    ECHO_BIO,    "Biodegradable"}
};

// ---------- Global timing ----------
unsigned long lastFill = 0;
unsigned long lastBeat = 0;
unsigned long lastPoll = 0;

// ---------- Wait for trash to reach bin (ultrasonic) ----------
// Returns true when ultrasonic detects trash (distance < DETECT_DISTANCE_CM)
// or timeout reached.
#line 67 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
bool waitForTrashInBin(int trig, int echo, unsigned long timeoutMs);
#line 89 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void conveyorSetDuty(int duty);
#line 97 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void conveyorStart();
#line 106 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void conveyorStop();
#line 114 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
long readRaw(int trig, int echo);
#line 123 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
long readCm(int trig, int echo);
#line 139 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void swipeServo(Servo &s, int angle, const char* label);
#line 148 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void returnAllServosHome();
#line 157 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void heartbeat(const char* info);
#line 169 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void sendFills();
#line 193 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void setup();
#line 235 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void pollCommand();
#line 295 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
void loop();
#line 67 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\esp32_dev_module\\esp32_dev_module.ino"
bool waitForTrashInBin(int trig, int echo, unsigned long timeoutMs) {
  unsigned long t0 = millis();
  Serial.print("Waiting for trash in bin (ultrasonic)... ");
  while (millis() - t0 < timeoutMs) {
    long cm = readCm(trig, echo);
    Serial.print(cm); Serial.print("cm ");
    if (cm > 0 && cm < DETECT_DISTANCE_CM) {
      Serial.println("✅ DETECTED!");
      return true;
    }
    delay(300);
  }
  Serial.println("⏰ Timeout");
  return false;
}

// ---------- Conveyor motor (L298N) ----------
// START-KICK: the L298N drops ~2-3V across its bridge; duty 180 alone can
// make some motors only HUM (stall) instead of turning. Run full duty 255
// briefly to break static friction, then settle to cruise speed.
const unsigned long CONVEYOR_KICK_MS = 400;

void conveyorSetDuty(int duty) {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWrite(L298N_ENA, duty); // Core 3.x: ledcWrite(pin, duty)
#else
  ledcWrite(CONVEYOR_CH, duty); // Core 2.x: ledcWrite(channel, duty)
#endif
}

void conveyorStart() {
  digitalWrite(L298N_IN1, HIGH);
  digitalWrite(L298N_IN2, LOW);
  conveyorSetDuty(255);
  delay(CONVEYOR_KICK_MS); // 400ms kick — safe, wait-loop below blocks anyway
  conveyorSetDuty(CONVEYOR_SPEED);
  Serial.println("🔄 Conveyor START");
}

void conveyorStop() {
  digitalWrite(L298N_IN1, LOW);
  digitalWrite(L298N_IN2, LOW);
  conveyorSetDuty(0); // coast: both inputs LOW + ENA=0
  Serial.println("⏹ Conveyor STOP");
}

// ---------- Ultrasonic distance (median of 5 for accuracy) ----------
long readRaw(int trig, int echo) {
  digitalWrite(trig, LOW); delayMicroseconds(2);
  digitalWrite(trig, HIGH); delayMicroseconds(10);
  digitalWrite(trig, LOW);
  long dur = pulseIn(echo, HIGH, 30000);
  if (dur == 0) return -1;
  return dur / 58;
}

long readCm(int trig, int echo) {
  long vals[5];
  int n = 0;
  for (int i = 0; i < 5; i++) {
    long v = readRaw(trig, echo);
    if (v > 0 && v < 400) vals[n++] = v;
    delay(30);
  }
  if (n == 0) return -1;
  for (int i = 0; i < n - 1; i++)
    for (int j = i + 1; j < n; j++)
      if (vals[j] < vals[i]) { long t = vals[i]; vals[i] = vals[j]; vals[j] = t; }
  return vals[n / 2];
}

// ---------- Swipe a side servo to push trash into its bin ----------
void swipeServo(Servo &s, int angle, const char* label) {
  Serial.printf("   \xF0\x9F\xAA\x9D Swipe %s -> %d deg\n", label, angle);
  s.write(angle);
  delay(700);          // time to push the trash
  s.write(SWIPE_HOME);  // go back home
  delay(500);
}

// ---------- Return all servos to HOME ----------
void returnAllServosHome() {
  Serial.println("🏠 Returning servos to HOME...");
  servoPaper.write(SWIPE_HOME);
  servoPlastic.write(SWIPE_HOME);
  delay(800);
  Serial.println("   All servos at HOME.");
}

// ---------- Heartbeat: tell backend this device is online ----------
void heartbeat(const char* info) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(String(SERVER) + "/api/heartbeat.php");
  http.addHeader("Content-Type", "application/json");
  String body = "{\"device\":\"esp32dev\",\"ip\":\"" + WiFi.localIP().toString()
                + "\",\"info\":\"" + info + "\"}";
  http.POST(body);
  http.end();
}

// ---------- Send bin fill levels to backend ----------
void sendFills() {
  JsonDocument doc;
  JsonArray arr = doc["fills"].to<JsonArray>();
  for (auto &u : ultras) {
    long cm = readCm(u.trig, u.echo);
    Serial.printf("%s: %ld cm\n", u.type, cm);
    if (cm < 0) continue;
    JsonObject o = arr.add<JsonObject>();
    o["waste_type"] = u.type;
    o["distance_cm"] = cm;
  }
  if (arr.size() == 0) return;
  String body;
  serializeJson(doc, body);
  HTTPClient http;
  http.setTimeout(8000);
  http.begin(String(SERVER) + "/api/update_fill.php");
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(body);
  Serial.printf("Fill POST: %d\n", code);
  http.end();
}

// ---------- Setup ----------
void setup() {
  Serial.begin(115200);

  // Servo timers + pulse width (500-2400us) — SAME as working servo_test.ino
  servoPaper.setPeriodHertz(50);
  servoPlastic.setPeriodHertz(50);
  servoPaper.attach(PIN_PAPER, 500, 2400);
  servoPlastic.attach(PIN_PLASTIC, 500, 2400);
  // NOTE: Servo1 (Gate/GPIO13) is NOT attached -> stays put, never moves.
  servoPaper.write(SWIPE_HOME);
  servoPlastic.write(SWIPE_HOME);
  delay(500);
  Serial.println("Servos initialized to HOME (Paper=D12, Plastic=D14)");

  // L298N setup
  pinMode(L298N_IN1, OUTPUT);
  pinMode(L298N_IN2, OUTPUT);
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcAttach(L298N_ENA, CONVEYOR_FREQ, CONVEYOR_RES); // Core 3.x
#else
  ledcSetup(CONVEYOR_CH, CONVEYOR_FREQ, CONVEYOR_RES); // Core 2.x
  ledcAttachPin(L298N_ENA, CONVEYOR_CH);
#endif
  conveyorStop();

  for (auto &u : ultras) {
    pinMode(u.trig, OUTPUT);
    pinMode(u.echo, INPUT);
  }

  // WiFi
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi OK: " + WiFi.localIP().toString());
  heartbeat("boot OK");
}

// ---------- Poll backend for pending sort command ----------
void pollCommand() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (millis() - lastPoll < 1000) return;
  lastPoll = millis();

  HTTPClient http;
  http.setTimeout(8000);
  http.begin(String(SERVER) + "/api/get_command.php");
  if (http.GET() != 200) { http.end(); return; }
  JsonDocument doc;
  if (deserializeJson(doc, http.getString())) { http.end(); return; }
  http.end();

  if (!doc["has_command"].as<bool>()) return;

  int id = doc["id"].as<int>();
  String type = doc["waste_type"].as<String>();
  int gateAngle = doc["gate_angle"].as<int>();
  Serial.printf("📥 CMD #%d: %s (gate_angle=%d — IGNORED, servo1 OFF)\n", id, type.c_str(), gateAngle);

  // STEP 1: (SKIPPED) Servo1 Gate does NOT move — only Servo2 & Servo3 operate
  Serial.println("   ⏭ Servo1 Gate skipped (stays put)");

  // STEP 2: Conveyor STARTS
  conveyorStart();

  // STEP 3: Wait for trash to reach the bin (ultrasonic)
  // Then SWIPE the matching side servo to push the trash in.
  bool detected = false;
  if (type == "Paper") {
    Serial.println("   Monitoring Paper bin ultrasonic...");
    detected = waitForTrashInBin(TRIG_PAPER, ECHO_PAPER, CONVEYOR_TIMEOUT_MS);
    swipeServo(servoPaper, PAPER_SWIPE_ANGLE, "PAPER (D12)");
  } else if (type == "Plastic") {
    Serial.println("   Monitoring Plastic bin ultrasonic...");
    detected = waitForTrashInBin(TRIG_PLASTIC, ECHO_PLASTIC, CONVEYOR_TIMEOUT_MS);
    swipeServo(servoPlastic, PLASTIC_SWIPE_ANGLE, "PLASTIC (D14)");
  } else {
    Serial.println("   Monitoring Biodegradable bin (end of conveyor)...");
    detected = waitForTrashInBin(TRIG_BIO, ECHO_BIO, CONVEYOR_TIMEOUT_MS);
    Serial.println("   \xF0\x9F\xAA\x9D Bio: no side servo, trash falls off end");
  }

  // STEP 4: Conveyor STOP
  conveyorStop();

  // STEP 5: Return ALL servos to HOME
  returnAllServosHome();

  Serial.println("✅ Cycle done.");

  // STEP 6: ACK to server (mark command as done)
  HTTPClient h2;
  h2.begin(String(SERVER) + "/api/ack_command.php");
  h2.addHeader("Content-Type", "application/json");
  h2.POST("{\"id\":" + String(id) + "}");
  h2.end();
}

// ---------- Main loop ----------
void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi lost, reconnecting...");
    WiFi.reconnect();
    delay(1000);
    return;
  }
  pollCommand();
  if (millis() - lastFill > 8000) {
    lastFill = millis();
    sendFills();
  }
  if (millis() - lastBeat > 15000) {
    lastBeat = millis();
    heartbeat("servos+conveyor+ultrasonic OK");
  }
  delay(200);
}
// 
