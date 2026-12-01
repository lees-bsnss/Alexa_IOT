/*
  Waste segregation - MAIN ESP32 controller

  Belt order (direction of travel):
      [start] -> [camera] -> [plastic servo] -> [paper servo] -> [end of belt = bio bin]

  Sorting:
      plastic            -> belt stops at the plastic servo, servo 1 sweeps the item into the plastic bin
      paper              -> belt stops at the paper servo,   servo 2 sweeps the item into the paper bin
      bio                -> belt carries the item to the end and it drops into the bio bin
      unknown / no answer -> nothing happens (belt stays stopped, nothing is sent to the backend)

  The ESP32-CAM must run waste_cam_ei.ino with   #define USE_TRIGGER 1
  It answers over UART with a line like  RESULT:plastic,87  (everything else it prints is ignored).

  Starts automatically when powered: after a short start-up delay it repeats
  [belt to camera -> classify -> sort] forever, pausing CYCLE_GAP_MS between items.

  After every item the result and the bin levels are sent to the backend with an HTTP POST (JSON).
  Sorting never waits for the network for long: if Wi-Fi or the server is down, the post is skipped.

  Library: ESP32Servo (Library Manager). WiFi / HTTPClient come with the ESP32 core.
  Board: "ESP32 Dev Module".

  ---------------- WIRING ----------------
  Ultrasonic HC-SR04 (5V supply, ECHO needs a 1k/2k voltage divider to the ESP32)
      Plastic bin : TRIG 13   ECHO 34
      Paper bin   : TRIG 14   ECHO 35
      Bio bin     : TRIG 27   ECHO 36 (VP)
  Servos (own 5V supply, common GND with the ESP32)
      Plastic sweeper : GPIO 18
      Paper sweeper   : GPIO 19
  L298N (belt motor)
      ENA 25 (remove the ENA jumper), IN1 26, IN2 33, motor supply on 12V pin, common GND
  ESP32-CAM
      GPIO 23 -> CAM GPIO 13   (trigger)
      GPIO 16 (RX2) <- CAM GPIO 1 (U0T)
      GPIO 17 (TX2) -> CAM GPIO 3 (U0R)
      GND <-> GND
*/

#include <Arduino.h>
#include <ESP32Servo.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>

// ---------------- pins ----------------
#define US_PLASTIC_TRIG   13
#define US_PLASTIC_ECHO   34
#define US_PAPER_TRIG     14
#define US_PAPER_ECHO     35
#define US_BIO_TRIG       27
#define US_BIO_ECHO       36

#define SERVO_PLASTIC_PIN 18
#define SERVO_PAPER_PIN   19

#define MOTOR_ENA         25
#define MOTOR_IN1         26
#define MOTOR_IN2         33

#define CAM_TRIGGER_PIN   23
#define CAM_RX_PIN        16         // ESP32 RX2  <- CAM TX
#define CAM_TX_PIN        17         // ESP32 TX2  -> CAM RX

// ---------------- settings you will calibrate ----------------
#define BELT_SPEED            230   // 0..255 (255 = full power the ESP32 can ask for)
#define BELT_FORWARD_IN1      HIGH   // swap HIGH/LOW if the belt runs the wrong way
#define BELT_FORWARD_IN2      LOW

// Belt run times (ms). Measure these with a real item on your belt.
#define T_START_TO_CAMERA     2000   // item from the start position to under the camera
#define T_CAM_TO_PLASTIC      1500   // camera -> plastic sweeper
#define T_PLASTIC_TO_PAPER    1500   // plastic sweeper -> paper sweeper
#define T_PAPER_TO_END        2000   // paper sweeper -> end of belt (drops into bio bin)
#define CAMERA_SETTLE_MS      700    // let the item and the camera's auto exposure settle

// Servo angles (rest position, then sweep position)
#define PLASTIC_REST_ANGLE    0
#define PLASTIC_SWEEP_ANGLE   90
#define PAPER_REST_ANGLE      0
#define PAPER_SWEEP_ANGLE     90
#define SWEEP_STEP_DELAY_MS   12     // smaller = faster sweep
#define SWEEP_HOLD_MS         300

// Bin sensing: distance from the sensor to the bottom when empty / to the waste when full
#define BIN_EMPTY_CM          30.0f
#define BIN_FULL_CM           6.0f
#define FULL_HYSTERESIS_CM    3.0f

#define CAM_TIMEOUT_MS        10000  // how long to wait for the CAM result

// Automatic running
#define START_DELAY_MS        5000   // wait after power-up before the first cycle
#define CYCLE_GAP_MS          3000   // pause between items (time to place the next item at the start)

// Wi-Fi + backend
#define WIFI_SSID             "South_Borders_69"
#define WIFI_PASSWORD         "KuyaAike2025"
// Local server (waste_server/server.js): use the PC's Wi-Fi IP, NOT "localhost" (localhost would mean the ESP32 itself)
#define SERVER_URL            "http://192.168.0.102/Capstone2026/legacy"   // http:// or https://
#define DEVICE_ID             "waste-sorter-1"
#define API_KEY               "esp32_secret_key_2026"     // optional: sent as header "x-api-key" if not empty
#define WIFI_CONNECT_TIMEOUT_MS 10000
#define WIFI_RETRY_MS         30000  // minimum time between reconnect attempts while offline
#define HTTP_TIMEOUT_MS       5000

// ---------------- bins ----------------
enum { BIN_PLASTIC = 0, BIN_PAPER = 1, BIN_BIO = 2, BIN_COUNT = 3 };
#define BIN_NONE -1                 // "null": label not recognised -> do nothing

struct Bin {
  const char* name;
  uint8_t trig;
  uint8_t echo;
  float distCm;      // last valid distance
  int percent;       // fill level 0..100, -1 = sensor error
  bool full;
};

Bin bins[BIN_COUNT] = {
  { "plastic", US_PLASTIC_TRIG, US_PLASTIC_ECHO, BIN_EMPTY_CM, 0, false },
  { "paper",   US_PAPER_TRIG,   US_PAPER_ECHO,   BIN_EMPTY_CM, 0, false },
  { "bio",     US_BIO_TRIG,     US_BIO_ECHO,     BIN_EMPTY_CM, 0, false },
};

Servo servoPlastic;
Servo servoPaper;
ESP32PWM beltPwm;            // PWM on the L298N ENA pin (channel chosen automatically)

HardwareSerial CamSerial(2);

uint32_t lastWifiAttempt = 0;

// ---------------- ultrasonic ----------------
float pingOnceCm(uint8_t trig, uint8_t echo) {
  digitalWrite(trig, LOW);
  delayMicroseconds(3);
  digitalWrite(trig, HIGH);
  delayMicroseconds(10);
  digitalWrite(trig, LOW);
  unsigned long us = pulseIn(echo, HIGH, 30000UL);   // 30 ms timeout (~5 m)
  if (us == 0) return -1.0f;
  return us * 0.0343f / 2.0f;
}

// median of 3 readings; returns -1 if no valid reading
float readDistanceCm(uint8_t trig, uint8_t echo) {
  float v[3];
  int n = 0;
  for (int i = 0; i < 3; i++) {
    float d = pingOnceCm(trig, echo);
    if (d > 0) v[n++] = d;
    delay(30);
  }
  if (n == 0) return -1.0f;
  for (int i = 0; i < n - 1; i++)
    for (int j = i + 1; j < n; j++)
      if (v[j] < v[i]) { float t = v[i]; v[i] = v[j]; v[j] = t; }
  return v[n / 2];
}

void updateBin(int i) {
  float d = readDistanceCm(bins[i].trig, bins[i].echo);
  if (d < 0) {
    bins[i].percent = -1;      // keep previous full flag
    return;
  }
  bins[i].distCm = d;
  float pct = (BIN_EMPTY_CM - d) * 100.0f / (BIN_EMPTY_CM - BIN_FULL_CM);
  bins[i].percent = (int)constrain(pct, 0.0f, 100.0f);

  if (d <= BIN_FULL_CM) bins[i].full = true;
  else if (d >= BIN_FULL_CM + FULL_HYSTERESIS_CM) bins[i].full = false;
}

void updateAllBins() {
  for (int i = 0; i < BIN_COUNT; i++) updateBin(i);
}

void printBins() {
  Serial.print("Bins:");
  for (int i = 0; i < BIN_COUNT; i++) {
    Serial.printf("  %s ", bins[i].name);
    if (bins[i].percent < 0) Serial.print("sensor error");
    else Serial.printf("%d%% (%.1f cm)%s", bins[i].percent, bins[i].distCm, bins[i].full ? " FULL" : "");
  }
  Serial.println();
}

// ---------------- belt motor (L298N) ----------------
void motorPwm(uint8_t duty) {
  beltPwm.write(duty);       // 0..255 (8-bit resolution set in setup)
}

void beltRun() {
  digitalWrite(MOTOR_IN1, BELT_FORWARD_IN1);
  digitalWrite(MOTOR_IN2, BELT_FORWARD_IN2);
  motorPwm(BELT_SPEED);
}

void beltStop() {
  motorPwm(0);
  digitalWrite(MOTOR_IN1, LOW);
  digitalWrite(MOTOR_IN2, LOW);
}

void beltRunFor(uint32_t ms) {
  beltRun();
  delay(ms);
  beltStop();
}

// ---------------- servos ----------------
void moveServoSmooth(Servo& s, int from, int to) {
  int step = (to >= from) ? 3 : -3;
  for (int a = from; (step > 0) ? (a < to) : (a > to); a += step) {
    s.write(a);
    delay(SWEEP_STEP_DELAY_MS);
  }
  s.write(to);
}

void sweep(Servo& s, int restAngle, int sweepAngle) {
  moveServoSmooth(s, restAngle, sweepAngle);
  delay(SWEEP_HOLD_MS);
  moveServoSmooth(s, sweepAngle, restAngle);
  delay(200);
}

// ---------------- ESP32-CAM ----------------
// Triggers the CAM and waits for "RESULT:<label>,<conf>". Returns the label, or "timeout".
String classifyWithCam(int& confidence) {
  confidence = 0;
  String label = "timeout";

  while (CamSerial.available()) CamSerial.read();   // drop old data / boot messages

  digitalWrite(CAM_TRIGGER_PIN, HIGH);
  uint32_t t0 = millis();
  String line = "";
  bool got = false;

  while (!got && millis() - t0 < CAM_TIMEOUT_MS) {
    while (CamSerial.available()) {
      char c = CamSerial.read();
      if (c == '\n') {
        line.trim();
        if (line.startsWith("RESULT:")) {
          String body = line.substring(7);
          int comma = body.indexOf(',');
          label = (comma >= 0) ? body.substring(0, comma) : body;
          confidence = (comma >= 0) ? body.substring(comma + 1).toInt() : 0;
          label.trim();
          got = true;
          break;
        }
        line = "";                       // not a RESULT line -> ignore
      } else if (c != '\r' && line.length() < 100) {
        line += c;
      }
    }
    delay(1);
  }

  digitalWrite(CAM_TRIGGER_PIN, LOW);   // CAM re-arms when trigger goes LOW
  return label;
}

int labelToBin(const String& label) {
  if (label == "plastic") return BIN_PLASTIC;
  if (label == "paper")   return BIN_PAPER;
  if (label == "bio")     return BIN_BIO;
  return BIN_NONE;                       // unknown, timeout, anything else -> null
}

// ---------------- Wi-Fi + HTTP POST ----------------
bool connectWifi(uint32_t timeoutMs) {
  lastWifiAttempt = millis();
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.printf("Connecting to Wi-Fi \"%s\"", WIFI_SSID);
  uint32_t t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < timeoutMs) {
    delay(250);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("Wi-Fi connected, IP: ");
    Serial.println(WiFi.localIP());
    return true;
  }
  Serial.println("Wi-Fi not connected (running offline)");
  return false;
}

// Makes sure Wi-Fi is up without blocking for long. Retries at most every WIFI_RETRY_MS.
bool ensureWifi() {
  if (WiFi.status() == WL_CONNECTED) return true;
  if (millis() - lastWifiAttempt < WIFI_RETRY_MS) return false;
  WiFi.disconnect();
  return connectWifi(WIFI_CONNECT_TIMEOUT_MS);
}

// JSON format para sa legacy/api/update_fill.php:
// { "device_id":"...", "uptime_ms":N,
//   "fills":[{"waste_type":"Plastic","distance_cm":12.5}, ...],
//   "event":{"label":"plastic","confidence":87,"outcome":"sorted","bin":"plastic"} }
// Ang backend mismo ang magve-verify sa outcome (80% threshold, low-conf, unclassified).
String buildJson(const String& label, int confidence, int bin) {
  String json = "{\"device_id\":\"" DEVICE_ID "\",\"uptime_ms\":" + String((unsigned long)millis()) + ",\"fills\":[";
  bool first = true;
  for (int i = 0; i < BIN_COUNT; i++) {
    if (bins[i].percent < 0 || bins[i].distCm < 0) continue;   // sensor error -> skip, walang fabricated data
    if (!first) json += ",";
    first = false;
    const char* wt = (i == BIN_PLASTIC) ? "Plastic" : (i == BIN_PAPER) ? "Paper" : "Biodegradable";
    json += "{\"waste_type\":\"" + String(wt) +
            "\",\"distance_cm\":" + String(bins[i].distCm, 1) + "}";
  }
  json += "],\"event\":{\"label\":\"" + label +
          "\",\"confidence\":" + String(confidence) +
          ",\"outcome\":\"sorted\",\"bin\":\"" + String(bins[bin].name) + "\"}}";
  return json;
}

// POSTs one sorted item + the current bin levels. Returns true on HTTP 2xx.
bool postCycleData(const String& label, int confidence, int bin) {
  if (!ensureWifi()) {
    Serial.println("POST skipped (no Wi-Fi)");
    return false;
  }

  String json = buildJson(label, confidence, bin);

  HTTPClient http;
  WiFiClientSecure secureClient;
  WiFiClient plainClient;
  bool ok = false;

  String apiUrl = String(SERVER_URL) + "/api/update_fill.php";
  if (String(SERVER_URL).startsWith("https://")) {
    secureClient.setInsecure();            // no certificate check (simple, but not fully secure)
    ok = http.begin(secureClient, apiUrl);
  } else {
    ok = http.begin(plainClient, apiUrl);
  }
  if (!ok) {
    Serial.println("POST failed: bad URL");
    return false;
  }

  http.setTimeout(HTTP_TIMEOUT_MS);
  http.addHeader("Content-Type", "application/json");
  if (strlen(API_KEY) > 0) http.addHeader("x-api-key", API_KEY);

  int code = http.POST(json);
  if (code > 0) {
    Serial.printf("POST -> HTTP %d\n", code);
  } else {
    Serial.printf("POST failed: %s\n", http.errorToString(code).c_str());
  }
  http.end();
  return code >= 200 && code < 300;
}

// ---------------- sorting ----------------
void waitUntilBinNotFull(int bin) {
  while (bins[bin].full) {
    Serial.printf("!! %s bin is FULL - empty it to continue\n", bins[bin].name);
    delay(2000);
    updateBin(bin);
  }
  Serial.printf("%s bin OK again\n", bins[bin].name);
}


void sortItem(int bin) {
  updateBin(bin);

  if (bins[bin].full) {
    waitUntilBinNotFull(bin);
  }

  // Make sure both servos start at rest
  servoPlastic.write(PLASTIC_REST_ANGLE);
  servoPaper.write(PAPER_REST_ANGLE);
  delay(300);

  if (bin == BIN_PLASTIC) {

    Serial.println("Plastic detected: positioning servo first");

    // 1. Position servo BEFORE starting the conveyor
    moveServoSmooth(
      servoPlastic,
      PLASTIC_REST_ANGLE,
      PLASTIC_SWEEP_ANGLE
    );

    delay(300);

    // 2. Start conveyor after servo positioning
    Serial.println("Starting belt for PLASTIC");
    beltRunFor(T_CAM_TO_PLASTIC);

    // 3. Return servo
    moveServoSmooth(
      servoPlastic,
      PLASTIC_SWEEP_ANGLE,
      PLASTIC_REST_ANGLE
    );

  } 
  else if (bin == BIN_PAPER) {

    Serial.println("Paper detected: positioning servo first");

    // 1. Position servo BEFORE starting the conveyor
    moveServoSmooth(
      servoPaper,
      PAPER_REST_ANGLE,
      PAPER_SWEEP_ANGLE
    );

    delay(300);

    // 2. Start conveyor
    Serial.println("Starting belt for PAPER");
    beltRunFor(T_CAM_TO_PLASTIC + T_PLASTIC_TO_PAPER);

    // 3. Return servo
    moveServoSmooth(
      servoPaper,
      PAPER_SWEEP_ANGLE,
      PAPER_REST_ANGLE
    );

  } 
  else {

    Serial.println("Bio detected: no servo needed");

    // Bio travels directly to the end
    beltRunFor(
      T_CAM_TO_PLASTIC +
      T_PLASTIC_TO_PAPER +
      T_PAPER_TO_END
    );
  }

  beltStop();
  Serial.println("Sorting completed");
}



void runCycle() {
  Serial.println("--- new item ---");

  // 1. Ensure conveyor is stopped
  beltStop();

  // Item must already be positioned under the camera
  delay(CAMERA_SETTLE_MS);

  // 2. Classify item using ESP32-CAM
  int conf = 0;
  String label = classifyWithCam(conf);

  int bin = labelToBin(label);

  // Unknown label: no servo, no belt, no POST
  if (bin == BIN_NONE) {
    Serial.printf("CAM result: %s (%d%%) -> not processed\n", label.c_str(), conf);
    return;
  }

  Serial.printf(
    "CAM result: %s (%d%%) -> %s bin\n",
    label.c_str(),
    conf,
    bins[bin].name
  );

  // 3. Position servo first, then activate belt
  sortItem(bin);

  // 4. Refresh bin levels
  updateAllBins();
  printBins();

  // 5. Send data to backend
  postCycleData(label, conf, bin);

  // 6. Finish
  beltStop();
  Serial.println("--- done ---");
}


// ---------------- Arduino ----------------
void setup() {
  Serial.begin(115200);
  CamSerial.begin(115200, SERIAL_8N1, CAM_RX_PIN, CAM_TX_PIN);

  pinMode(CAM_TRIGGER_PIN, OUTPUT);
  digitalWrite(CAM_TRIGGER_PIN, LOW);

  for (int i = 0; i < BIN_COUNT; i++) {
    pinMode(bins[i].trig, OUTPUT);
    pinMode(bins[i].echo, INPUT);
  }

  ESP32PWM::allocateTimer(0);
  ESP32PWM::allocateTimer(1);
  ESP32PWM::allocateTimer(2);

  pinMode(MOTOR_IN1, OUTPUT);
  pinMode(MOTOR_IN2, OUTPUT);
  beltPwm.attachPin(MOTOR_ENA, 1000, 8);   // GPIO 25, 1 kHz, 8-bit
  beltStop();

  servoPlastic.setPeriodHertz(50);
  servoPaper.setPeriodHertz(50);
  servoPlastic.attach(SERVO_PLASTIC_PIN, 500, 2400);
  servoPaper.attach(SERVO_PAPER_PIN, 500, 2400);
  servoPlastic.write(PLASTIC_REST_ANGLE);
  servoPaper.write(PAPER_REST_ANGLE);

  Serial.println("Waste segregation controller");
  Serial.println("Waiting for the ESP32-CAM to boot...");
  delay(3000);

  updateAllBins();
  printBins();
  connectWifi(WIFI_CONNECT_TIMEOUT_MS);
  Serial.printf("Ready. Starting automatically in %d s - place an item at the start of the belt.\n", START_DELAY_MS / 1000);
  delay(START_DELAY_MS);
}

void loop() {
  runCycle();
  delay(CYCLE_GAP_MS);       // time to place the next item at the start of the belt
}