# ♻️ Smart Waste Monitoring System — Luto ni bro! 🍳

## Equipment
- 1x ESP32-CAM (detect sa basura + ML classify) — wireless WiFi, walay wire sa ESP32-Dev
- 1x ESP32 Dev Module (main controller: servos + L298N conveyor + ultrasonics)
- 1x L298N motor driver + DC motor (conveyor belt) — ENA GPIO27 (PWM speed), IN1 GPIO26, IN2 GPIO25
- Servo1 Gate/Flap — **GPIO13, DISABLED (naka-off na, dili na umaandar)** — stays put para hindi ma-disturb ang setup
- Servo2 Paper — **GPIO12** — mo-swipe para matagak basura sa Paper bin
- Servo3 Plastic — **GPIO14** — same sa Servo2
- Bin3 Biodegradable — walay servo, ilargo ra tagak sa tumoy sa conveyor
- 3x Ultrasonic sensors → fill level → MySQL DB → Web dashboard
- Servo settings: 50 Hz, pulse 500–2400 µs
- WiFi: `d arthur's 2024-EXT` / pass `arthur123456` | Server: `http://192.168.1.10/Capstone2026`

## GPIO Pin Map (ESP32 Dev Module)
| Function | GPIO | Notes |
|---|---|---|
| Servo1 — Gate/Flap | 13 | **DISABLED** — servo object never created, stays put |
| Servo2 — Paper swipe | 12 | `PAPER_SWIPE_ANGLE = 45` |
| Servo3 — Plastic swipe | 14 | `PLASTIC_SWIPE_ANGLE = 135` |
| L298N ENA (PWM) | 27 | 5000 Hz, 8-bit, speed 180/255 |
| L298N IN1 | 26 | direction A |
| L298N IN2 | 25 | direction B |
| Ultrasonic TRIG | 5 / 19 / 22 | Paper / Plastic / Biodegradable |
| Ultrasonic ECHO | 18 / 21 / 23 | Paper / Plastic / Biodegradable |

## Folder (limpyo, dili spaghetti)
```
Capstone2026/
├── index.html            # dashboard + classifier UI
├── css/style.css
├── js/app.js             # fill bars + logs (poll get_status.php)
├── js/classifier.js      # camera + TFJS + POST classify.php
├── api/                  # puro backend, walay HTML
│   ├── classify.php      # 81% rule + queue command
│   ├── get_command.php   # ESP32 poll
│   ├── ack_command.php   # ESP32 done
│   ├── update_fill.php   # ultrasonics → DB
│   └── get_status.php    # dashboard data
├── config/               # DB + constants (usa ra ka lugar)
├── database/schema.sql   # import sa phpMyAdmin
├── firmware/             # Arduino code
│   ├── esp32_dev_module.ino
│   └── esp32cam_capture.ino
├── model/                # <-- ibutang diri ang Teachable Machine TFJS export
│   ├── model.json
│   └── metadata.json
└── converted_tflite/     # imoha nang TFLite (para reference / android option)
```

## Setup (XAMPP)
1. Start Apache + MySQL sa XAMPP.
2. phpMyAdmin → Import → `database/schema.sql` (mabuhat ang `smart_waste_db`).
3. Ablihi: `http://localhost/Capstone2026/`
4. Kung naa kay Teachable Machine model:
   - Teachable Machine → Export → **Tensorflow.js** → download zip → unzip sa `Capstone2026/model/`
   - Dapat naay `model/model.json` + `model/metadata.json`
   - Labels dapat: Paper, Plastic, Biodegradable (tan-awa converted_tflite/labels.txt)
   - Kung wala pa, gamita ang **Manual override** buttons sa UI for demo.
5. Sa `firmware/esp32_dev_module.ino`:
   - Ilisi `WIFI_SSID`, `WIFI_PASS`, ug `SERVER` (IP sa imong PC, e.g. `http://192.168.1.10/Capstone2026`)
   - Flash sa ESP32 Dev Module (install ESP32Servo + ArduinoJson libraries).
6. ESP32-CAM: flash CameraWebServer example (Option A) o laptop webcam gamita sa demo.

## Flow (imong logic)
1. ESP32-CAM / browser makakita ug basura → classify (Paper/Plastic/Bio + confidence).
2. `POST api/classify.php`:
   - ≥81% → `FLAP` → gate_angle (Paper=30, Plastic=150, Bio=90) → queue sa `system_commands`.
   - ≤80% → `REJECT` → walay command, log lang.
3. ESP32 Dev Module mag-poll `GET api/get_command.php` (kada 1s):
   - **Servo1 (GPIO13) SKIPPED** — stays put ("Servo1 Gate skipped (stays put)").
   - **Conveyor ON** (L298N GPIO27/26/25) → hinahintay ang ultrasonic sa target bin (< 15 cm, timeout 15s).
   - Paper → **servoPaper (GPIO12)** swipe to 45° → balik HOME. Plastic → **servoPlastic (GPIO14)** swipe to 135° → balik HOME. Bio → walay swipe, trash falls off the end.
   - Conveyor OFF → tanan servo back to HOME.
   - `POST api/ack_command.php` (status → `done`).
4. 3 ultrasonics → `POST api/update_fill.php` kada 8s → DB → dashboard bars live (poll 2s).
5. Heartbeat → `POST api/heartbeat.php` kada 15s → `system_status` (device alive indicator).

## Build / Flash / Test (Windows, validated)

### Compile
```powershell
powershell -ExecutionPolicy Bypass -File do_compile.ps1
```
- Uses `arduino-cli` (Arduino IDE bundled) + ESP32 core **3.3.12**, FQBN `esp32:esp32:esp32`.
- Build dir: `.build/` (incremental — keep it to speed up rebuilds).
- Logs: `compile_driver.log` (progress), `cmp_out.txt` (output), `cmp_err.txt` (errors), `cmp_code.txt` (exit code).
- **Expect ~1–2 min for a cold build** (mbedTLS/WiFi core linking is the slow part).
- The `smartwaste_ai` "invalid library" warning in `cmp_err.txt` is harmless (empty folder in Arduino/libraries).

### Upload
```powershell
powershell -ExecutionPolicy Bypass -File flash_esp32.ps1          # auto-detect port
powershell -ExecutionPolicy Bypass -File flash_esp32.ps1 -Port COM5
```
Flash order: bootloader `0x1000`, partitions `0x8000`, boot_app0 `0xe000`, app `0x10000`, then `verify_flash`.

### Serial Monitor (115200)
```powershell
powershell -ExecutionPolicy Bypass -File monitor_serial.ps1 -Seconds 30
```
Save to `serial_log.txt`. Look for:
- `WiFi OK: <ip>` → nakakonekta sa AP
- `boot OK` → heartbeat napasok sa backend
- `📥 CMD #<id>: Paper (gate_angle=30 — IGNORED, servo1 OFF)` → nakuha command
- `PAPER (D12) swipe` / `PLASTIC (D14) swipe` → na-swipe ang correct na servo
- `Servo1 Gate skipped (stays put)` → GPIO13 hindi gumagalaw ✅
- `✅ Cycle done.` → na-ack na ang command

### Backend self-test
```powershell
C:\xampp\php\php.exe validate_backend.php
```
Checks bins, commands, status, simulates the full poll→ack cycle, and cross-checks the
firmware pin map + SERVER IP against the actual PC LAN IP.

### XAMPP note
If MySQL stops, restart it:
```powershell
C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini --console
```
DB name is `smart_waste_db` (not `smartwaste`), user `root`, blank password.

## Conveyor "nag-hum pero dili motuyok" — troubleshooting

Ang "motor nag-tog/buzz lang, dili molihok" = **stalled rotor** — naa sa kuryente ang
problema, **dili sa code**. Ang firmware nag-drive og tama: IN1=HIGH, IN2=LOW,
ENA(GPIO27)=PWM 5 kHz, 400 ms full-duty kick → cruise duty 180.

### Isolation steps (sunod-sunod)
1. **Motor direct sa power supply** (bypass ang L298N). Kung dili gihapon motuyok →
   motor o supply ang problema (supply too weak / motor defective).
2. **L298N full-speed bypass**: jumper ENA ngadto sa onboard 5V, IN1 → +5V/VS,
   IN2 → GND (walay ESP32). Kung motuyok → L298N OK, problema sa ESP32 signals.
3. **Flash ang standalone hardware test** (gipanghimakak ang WiFi/backend):
   ```powershell
   powershell -ExecutionPolicy Bypass -File do_compile_both.ps1        # compile motor_test
   powershell -ExecutionPolicy Bypass -File flash_motor_test.ps1        # upload
   powershell -ExecutionPolicy Bypass -File monitor_serial.ps1 -Seconds 12
   ```
   Sequence per loop: duty 255 fwd → stop → duty 180 fwd → stop → reverse 255.
   Kung ang tanan STEP motuyok → ang problema sa **main firmware flow / backend command**,
   dili sa motor/power. Kung hum gihapon sa tanan STEP → power/mechanical jud.
4. Pagkahuman i-flash balik ang main firmware: `do_compile.ps1` + `flash_esp32.ps1`.

### Common causes (checklist)
- [ ] **L298N ENA jumper cap** — **REMOVE** kung ang GPIO27 ang nag-drive sa ENA
      (kung naa pa, nakig-away ang 5V sa jumper vs ESP32 pin → ma-damage ang GPIO).
- [ ] **Motor voltage vs supply** — ang L298N mawalan og ~2–3 V sa bridge.
      5 V supply → motor kulang og ~2.5 V → HUM lang. Gamita ang supply ≥ rated
      voltage sa motor (e.g. 12 V motor → 12 V 2 A adapter).
- [ ] **Common GND** — dapat connected ang GND sa ESP32 ug GND sa L298N.
- [ ] **5V regulator jumper sa L298N** — kung VS < 7 V: **remove** ang jumper unya
      i-feed ang 5V pin gikan sa ESP32; kung VS ≥ 7 V: pwede i-on.
- [ ] **Walay firmware ang board** — kung blanko pa ang ESP32, nag-float ang
      GPIO25/26/27 → nag-hum ang motor. I-flash una (naa sa itaas).
- [ ] **Mechanical jam** — sobra'g hugot ang belt o gipilit ang gear. Sulay-i
      i-turn ang pulley sa kamot; kung gahi → mechanical, dili electrical.
- [ ] **Weak supply** — kung USB port o phone charger ang gigamit pangsugod,
      magsag ang voltage sa startup current → hum. Gamita ang dedicated adapter.

## Tuning checklist (importante sa defense!)
- [ ] Sukda ang `BIN_HEIGHT_CM` sa tinuod nga bin (default 60cm sa constants + DB).
- [ ] I-tune ang servo angles (30/150/90, SWIPE_OUT/HOME) sa actual horn.
- [ ] I-tune ang conveyor delays (1200/2200/5000ms) depende sa speed ug distansya sa slots.
- [ ] Test ang 80% vs 81% boundary: manual 80 → walay flap, manual 81 → flap.

## Recommendations / Future Improvements

- **Unidentified waste handling:** The system may be enhanced to handle unidentified waste materials that do not belong to the three supported categories: plastic, paper, and biodegradable waste. Instead of automatically assigning these items to an existing category, the system may generate an unclassified waste notification and recommend physical inspection by maintenance personnel. This will help prevent incorrect waste segregation and improve the reliability of the waste classification process.
- **Model limitation (current):** the deployed classifier is a 3-class model (Plastic / Paper / Biodegradable). It has no dedicated unknown/out-of-distribution class, so unsupported items can still be forced into one of the three categories — sometimes with high softmax confidence. The current safeguard is a conservative confidence gate (top-class probability < 50% → flagged Unclassified) plus the 80% sorting threshold, but this is not a reliable OOD detector. Recommended future work: train an explicit "unknown/other" class, apply an entropy or maximum-softmax-probability rejection threshold calibrated on held-out data, or add an open-set recognition layer before trusting high-confidence predictions on unsupported waste.
