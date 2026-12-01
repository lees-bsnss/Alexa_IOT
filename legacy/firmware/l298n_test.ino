// firmware/l298n_test.ino
// === L298N FULL-SPEED TEST (walay WiFi, walay DB) ===
// Flash ni para ma-confirm nga kusog mutuyok ang conveyor motor.
// Kung mutuyok na kusog, balik sa esp32_dev_module.ino para sa full system.
//
// Wiring: ENA->27, IN1->26, IN2->25, OUT->motor, 12V->adapter, GND->ESP32 GND
// CHECKLIST kung HINAY GIHAPON bisag 255:
//  [ ] L298N ENA jumper GIKUHA? (kung naa jumper, dili ma-PWM, pirmi 5V logic)
//  [ ] Motor supply igo? DC gear motor ganahan ug 9-12V. Kung 5V ra, hinay jud na.
//  [ ] L298N 5V jumper: kung 12V supply, OFF ang 5V-en jumper; 5V logic gikan sa ESP32 VIN? Mas maayo separate.
//  [ ] Common GND? L298N GND + ESP32 GND kinahanglan connected.
//  [ ] Nipis ba ang wire? Baga nga wire para sa motor (dili jumper wire nga nipis).
//  [ ] Bug-at ba ang belt? L298N kaya taman ~2A. Kung dako nga motor, ilis ug BTS7960 o relay+PWM.
//  [ ] PWM freq: 5kHz ni. Kung whistle/hinay, sulayi 1000 o 20000 sa ledcSetup.
const int ENA = 27, IN1 = 26, IN2 = 25;
void setup() {
  Serial.begin(115200);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
  ledcAttach(ENA, 5000, 8); // Core 3.x: 5kHz full-speed PWM
#else
  ledcSetup(0, 5000, 8);
  ledcAttachPin(ENA, 0); // Core 2.x
#endif
  Serial.println("L298N FULL SPEED test: forward 3s -> stop 2s -> reverse 3s...");
}
#if defined(ESP_ARDUINO_VERSION_MAJOR) && ESP_ARDUINO_VERSION_MAJOR >= 3
#define TEST_PWM(v) ledcWrite(ENA, v)
#else
#define TEST_PWM(v) ledcWrite(0, v)
#endif
void loop() {
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  TEST_PWM(255); Serial.println("FORWARD FULL (255)"); delay(3000);
  TEST_PWM(0); digitalWrite(IN1, LOW); digitalWrite(IN2, LOW);
  Serial.println("STOP"); delay(2000);
  digitalWrite(IN1, LOW); digitalWrite(IN2, HIGH);
  TEST_PWM(255); Serial.println("REVERSE FULL (255)"); delay(3000);
  TEST_PWM(0); digitalWrite(IN1, LOW); digitalWrite(IN2, LOW);
  Serial.println("STOP"); delay(2000);
}
