#include <Arduino.h>
#line 1 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\motor_test\\motor_test.ino"
// ============================================================
// STANDALONE HARDWARE TEST — L298N CONVEYOR MOTOR (no WiFi, no backend)
// Purpose: i-isolate kung HARDWARE (motor/driver/power) ba ang problema
//          or ang main firmware/backend.
//
// Sequence per loop:
//   STEP 1: FULL SPEED  duty=255, forward, 2s
//   STEP 2: STOP 1s
//   STEP 3: CRUISE duty=180, forward, 2s   <-- same as real firmware
//   STEP 4: STOP 1s
//   STEP 5: REVERSE duty=255, 2s
//   STEP 6: STOP 2s  (then repeat)
//
// INTERPRETING RESULTS:
//   - All steps spin  -> motor + L298N + power OK. Problem is main
//                        firmware / backend command / floating ESP32.
//   - Hum only (no spin) in ALL steps -> POWER problem (voltage too low
//                        after L298N drop, weak supply, missing common GND)
//                        or mechanical jam. Do the multimeter test.
//   - Silent in all steps -> wiring to ENA/IN1/IN2 or driver dead.
//
// Pins MATCH esp32_dev_module.ino:
//   ENA=GPIO27 (PWM), IN1=GPIO26, IN2=GPIO25
// ============================================================

const int ENA = 27;
const int IN1 = 26;
const int IN2 = 25;
const int FREQ = 5000;
const int RES  = 8;

#line 32 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\motor_test\\motor_test.ino"
void motorForward(int duty);
#line 42 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\motor_test\\motor_test.ino"
void motorReverse(int duty);
#line 52 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\motor_test\\motor_test.ino"
void motorStop();
#line 62 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\motor_test\\motor_test.ino"
void setup();
#line 81 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\motor_test\\motor_test.ino"
void loop();
#line 32 "C:\\xampp\\htdocs\\Capstone2026\\firmware\\motor_test\\motor_test.ino"
void motorForward(int duty) {
  digitalWrite(IN1, HIGH);
  digitalWrite(IN2, LOW);
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWrite(ENA, duty);          // Core 3.x: ledcWrite(pin, duty)
#else
  ledcWrite(0, duty);            // Core 2.x: ledcWrite(channel, duty)
#endif
}

void motorReverse(int duty) {
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, HIGH);
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWrite(ENA, duty);
#else
  ledcWrite(0, duty);
#endif
}

void motorStop() {
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, LOW);
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcWrite(ENA, 0);
#else
  ledcWrite(0, 0);
#endif
}

void setup() {
  Serial.begin(115200);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  if (!ledcAttach(ENA, FREQ, RES)) {
    Serial.println("ERROR: ledcAttach(ENA) failed!");
  }
#else
  ledcSetup(0, FREQ, RES);
  ledcAttachPin(ENA, 0);
#endif
  motorStop();
  Serial.println();
  Serial.println("====== L298N CONVEYOR HARDWARE TEST ======");
  Serial.println("Batan-a ang tingog/likay sa motor matag STEP.");
  Serial.println("==========================================");
}

void loop() {
  Serial.println("STEP 1: FULL SPEED 255 forward (2s)");
  motorForward(255);
  delay(2000);

  Serial.println("STEP 2: STOP (1s)");
  motorStop();
  delay(1000);

  Serial.println("STEP 3: CRUISE 180 forward (2s)");
  motorForward(180);
  delay(2000);

  Serial.println("STEP 4: STOP (1s)");
  motorStop();
  delay(1000);

  Serial.println("STEP 5: REVERSE 255 (2s)");
  motorReverse(255);
  delay(2000);

  Serial.println("STEP 6: STOP (2s) ...repeat");
  motorStop();
  delay(2000);
}

