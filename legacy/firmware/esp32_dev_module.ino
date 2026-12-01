// ============================================================
// BACKEND COMMAND POLLING
// ============================================================

void pollCommand() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.setTimeout(8000);
  http.begin(String(SERVER) + "/api/get_command.php");

  int httpCode = http.GET();
  if (httpCode != 200) {
    Serial.printf("HTTP GET failed, code: %d\n", httpCode);
    http.end();
    return;
  }

  String payload = http.getString();
  Serial.printf("Received command payload: %s\n", payload.c_str());

  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, payload);
  if (error) {
    Serial.printf("JSON deserialization failed: %s\n", error.f_str());
    http.end();
    return;
  }

  if (!doc["has_command"].as<bool>()) {
    http.end();
    return;
  }

  int id = doc["id"].as<int>();
  String type = doc["waste_type"].as<String>();
  int gateAngle = doc["gate_angle"].as<int>();

  Serial.printf("ðŸ“¥ CMD #%d: %s (gate_angle=%d)\n", id, type.c_str(), gateAngle);

  // 1. Check gate servo status - ensure gate is closed before starting
  Serial.println("   Checking gate servo status...");
  if (flapState == 1) {
    servoGate.write(GATE_CLOSED);
    flapState = 0;
    Serial.println("   Gate closed for automatic cycle");
  }

  // 2. Conveyor STARTS
  conveyorStart();

  // 3: Wait for trash and swipe servo
  bool detected = false;
  if (type == "Paper") {
    Serial.println("   Monitoring Paper bin ultrasonic...");
    detected = waitForTrashInBin(TRIG_PAPER, ECHO_PAPER, CONVEYOR_TIMEOUT_MS);
    swipeServo(servoPaper, PAPER_SWIPE_ANGE, "PAPER (D12)");
  } else if (type == "Plastic") {
    Serial.println("   Monitoring Plastic bin ultrasonic...");
    detected = waitForTrashInBin(TRIG_PLASTIC, ECHO_PLASTIC, CONVEYOR_TIMEOUT_MS);
    swipeServo(servoPlastic, PLASTIC_SWIPE_ANGLE, "PLASTIC (D14)");
  } else if (type == "Biodegradable") {
    Serial.println("   Monitoring Biodegradable bin (end of conveyor)...");
    detected = waitForTrashInBin(TRIG_BIO, ECHO_BIO, CONVEYOR_TIMEOUT_MS);
    Serial.println("   Biodegradable: no side servo, trash falls off end");
  } else {
    Serial.println("   Unknown waste type, skipping sort");
    conveyorStop();
    http.end();
    return;
  }

  // 4: Conveyor STOP
  conveyorStop();

  // 5: Return ALL servos to HOME (including gate)
  returnAllServosHome();

  Serial.println("✅ Cycle done.");

  // 6: ACK to server
  HTTPClient ackHttp;
  ackHttp.setTimeout(8000);
  ackHttp.begin(String(SERVER) + "/api/ack_command.php");
  ackHttp.addHeader("Content-Type", "application/json");
  String ackPayload = "{\"id\": " + String(id) + "}";
  int ackCode = ackHttp.POST(ackPayload);
  Serial.printf("ACK sent, HTTP code: %d\n", ackCode);
  ackHttp.end();
}
// ============================================================
// SERVO SWEEP FUNCTION
// ============================================================

void swipeServo(Servo &servo, int targetAngle, const char* label) {
  servo.write(targetAngle);
  Serial.print("   "); Serial.print(label); Serial.print(" servo swiped to "); Serial.print(targetAngle); Serial.println("°");
  delay(500);
}

// Return ALL servos to HOME positions (including gate)
void returnAllServosHome() {
  servoGate.write(GATE_CLOSED);
  servoPaper.write(SWIPE_HOME);
  servoPlastic.write(SWIPE_HOME);
  Serial.println("   All servos returned to HOME positions");
}
// ============================================================
// ULTRASONIC DISTANCE MEASUREMENT
// ============================================================

long readUltrasonic(int trig, int echo) {
  digitalWrite(trig, LOW);
  delayMicroseconds(2);
  digitalWrite(trig, HIGH);
  delayMicroseconds(10);
  digitalWrite(trig, LOW);
  long duration = pulseIn(echo, HIGH, 30000);
  return duration / 29 / 2;
}

// ============================================================
// WAIT FOR TRASH IN BIN (ultrasonic monitoring)
// ============================================================

bool waitForTrashInBin(int trig, int echo, unsigned long timeoutMs) {
  unsigned long start = millis();
  int distance;

  while (millis() - start < timeoutMs) {
    distance = readUltrasonic(trig, echo);
    if (distance > 0 && distance < 15) {
      Serial.print("   Trash detected at "); Serial.print(distance); Serial.println(" cm");
      return true;
    }
    delay(50);
  }
  Serial.print("   Timeout ("); Serial.print(timeoutMs); Serial.print("ms) - stopping conveyor");
  return true;
}
// ============================================================
// CONVEYOR CONTROL FUNCTIONS
// ============================================================

void conveyorStart() {
  digitalWrite(L298N_IN1, HIGH);
  digitalWrite(L298N_IN2, LOW);
  #if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
    ledcWrite(L298N_ENA, 128);
  #else
    ledcWrite(0, 128);
  #endif
}

void conveyorStop() {
  digitalWrite(L298N_IN1, LOW);
  digitalWrite(L298N_IN2, LOW);
  #if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
    ledcWrite(L298N_ENA, 0);
  #else
    ledcWrite(0, 0);
  #endif
}
// ============================================================
// BUTTON HANDLING WITH DEBOUNCE AND EDGE DETECTION
// ============================================================

void handleButton() {
  static int lastButtonState = HIGH;
  int reading = digitalRead(BUTTON_PIN);

  if (reading != lastButtonState) {
    lastDebounce = millis();
  }

  if ((millis() - lastDebounce) > debounceDelay) {
    if (reading == LOW) {
      flapState = 1 - flapState;
      if (flapState == 1) {
        servoGate.write(GATE_OPEN);
        Serial.println("Button: Gate opened (manual override)");
      } else {
        servoGate.write(GATE_CLOSED);
        Serial.println("Button: Gate closed (manual override)");
      }
      while (digitalRead(BUTTON_PIN) == LOW) {
        delay(10);
      }
    }
  }
  lastButtonState = reading;
}
// ============================================================
// ARDUINO LOOP – RUNS CONTINUOUSLY
// ============================================================

void loop() {
  // ---------- Handle button with debounce (manual flap control) ----------
  handleButton();

  // ---------- WiFi reconnection check ----------
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("WiFi lost, reconnecting...");
    WiFi.reconnect();
    delay(1000);
    while (WiFi.status() != WL_CONNECTED) {
      delay(500);
      Serial.print(".");
    }
    Serial.println("\nWiFi reconnected!");
  }

  // ---------- Poll command from backend ----------
  pollCommand();

  // ---------- Periodic heartbeat/fills ----------
  if (millis() - lastFill > 8000) {
    lastFill = millis();
  }
  if (millis() - lastBeat > 15000) {
    lastBeat = millis();
    heartbeat("servos+conveyor+ultrasonic OK");
  }
  delay(200);
}
// ============================================================
// ARDUINO SETUP – RUNS ONCE AT RESET
// ============================================================

void setup() {
  Serial.begin(115200);

  // --- Button pin with internal pull-up ---
  pinMode(BUTTON_PIN, INPUT_PULLUP);

  // --- Servo attachments ---
  servoGate.attach(SERVO_PIN_GATE);
  servoGate.write(GATE_CLOSED);

  servoPaper.attach(SERVO_PIN_PAPER);
  servoPaper.write(SWIPE_HOME);

  servoPlastic.attach(SERVO_PIN_PLASTIC);
  servoPlastic.write(SWIPE_HOME);

  // --- L298N conveyor pins ---
  pinMode(L298N_ENA, OUTPUT);
  pinMode(L298N_IN1, OUTPUT);
  pinMode(L298N_IN2, OUTPUT);

  // --- Initialize L298N with ESP32 Core 2.x / 3.x PWM compatibility ---
  #if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
    ledcAttach(L298N_ENA, 5000, 8);
  #else
    ledcSetup(0, 5000, 8);
    ledcAttachPin(L298N_ENA, 0);
  #endif
  conveyorStop();

  // --- Ultrasonic pins ---
  for (auto &u : ultras) {
    pinMode(u.trig, OUTPUT);
    pinMode(u.echo, INPUT);
  }

  // --- WiFi connection ---
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.print("Connecting WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi OK: " + WiFi.localIP().toString());
}
// ============================================================
// ESP32 DEV MODULE — SMART WASTE CONVEYOR (Ultrasonic Stop)
// WITH BUTTON MANUAL OVERRIDE for Flap/Gate Servo
// Logic: Servo swipe FIRST → Conveyor runs → Ultrasonic detects trash in bin → Conveyor STOP → Servo home
// Servo1 (GPIO13) = Gate/Flap   Servo2 (GPIO12) = Paper   Servo3 (GPIO14) = Plastic
// BIN3 (Biodegradable) = no servo, trash falls off conveyor end
// BUTTON: GPIO16 (with internal pull-up, active-Low)
//==========================================================================

// ================= CONFIGURE THESE =================
const char* WIFI_SSID = "South_Borders_69";
const char* WIFI_PASS = "KuyaAike2025";
const char* SERVER = "http://192.168.0.102/Capstone2026";
const int CONVEYOR_TIMEOUT_MS = 5000;
//=================================================

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <ESP32Servo.h>

// -----------------------------------------------------------------------
// Pin definitions
// -----------------------------------------------------------------------
#define SERVO_PIN_GATE 13   // Servo1 — Gate/Flap (manual button control)
#define SERVO_PIN_PAPER 12  // Servo2 — Paper bin swipe
#define SERVO_PIN_PLASTIC 14 // Servo3 — Plastic bin swipe
#define BUTTON_PIN 16       // Button GPIO (active-Low, internal pull-up)

// L298N Motor Driver pins
#define L298N_ENA 25   // Enable pin (PWM/LEDC)
#define L298N_IN1 26   // Direction pin 1
#define L298N_IN2 27   // Direction pin 2

// Ultrasonic Sensor pins
#define TRIG_PAPER 18   // GPIO18 — Paper bin ultrasonic trigger
#define ECHO_PAPER 19   // GPIO19 — Paper bin ultrasonic echo
#define TRIG_PLASTIC 32 // GPIO32 — Plastic bin ultrasonic trigger
#define ECHO_PLASTIC 33 // GPIO33 — Plastic bin ultrasonic echo
#define TRIG_BIO 25     // GPIO25 — Biodegradable bin ultrasonic trigger
#define ECHO_BIO 26     // GPIO26 — Biodegradable bin ultrasonic echo

// Servo angle definitions
#define GATE_CLOSED 90    // Gate/Flap closed position (90°)
#define GATE_OPEN 0       // Gate/Flap open position (0°)
#define SWIPE_HOME 0      // Servo home/safe position (0°)
#define PAPER_SWIPE_ANGLE 90   // Paper servo swipe angle
#define PLASTIC_SWIPE_ANGLE 90 // Plastic servo swipe angle

// -----------------------------------------------------------------------
// Global objects / variables
// -----------------------------------------------------------------------
Servo servoGate, servoPaper, servoPlastic;  // Three servo objects

// Flap/servo state tracking
int flapState = 0;              // 0 = closed/gate shut, 1 = open/open-swiped
unsigned long lastDebounce = 0;
const unsigned long debounceDelay = 50;   // ms

// Track which bin was last served (for manual button context)
String lastBinType = "none";

// WiFi timing
unsigned long lastFill = 0;
unsigned long lastBeat = 0;

// Ultrasonic struct for iteration
struct Ultrasonic {
  int trig;
  int echo;
};
Ultrasonic ultras[] = {
  {TRIG_PAPER, ECHO_PAPER},
  {TRIG_PLASTIC, ECHO_PLASTIC},
  {TRIG_BIO, ECHO_BIO}
};
