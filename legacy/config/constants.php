<?php
// config/constants.php - Tanan magic numbers diri ra, ayaw pataka ug hardcode
// A result at 80% or above is eligible for automatic sorting. Below 80% is
// retained for authorized manual inspection and never reaches the ESP32 queue.
define('CONFIDENCE_THRESHOLD', 80.0);

// Servo1 Gate angles (asa ihagbong ang basura)
define('GATE_ANGLE_PAPER', 30);          // swipe left
define('GATE_ANGLE_PLASTIC', 150);       // swipe right
define('GATE_ANGLE_BIODEGRADABLE', 90);  // center / straight, walay side servo

define('BIN_HEIGHT_CM', 60.0); // default depth sa bin para sa ultrasonic %
// Firmware calibration (esp32_dev_module.ino): empty reading = 30 cm,
// full/dead-zone = 6 cm. Parehong gamit ng update_fill.php para ang dashboard
// fill % ay eksaktong kapareho ng firmware percent. Formula:
//   pct = (BIN_EMPTY_CM - dist) / (BIN_EMPTY_CM - BIN_FULL_CM) * 100
define('BIN_EMPTY_CM', 30.0);
define('BIN_FULL_CM', 6.0);

// L298N conveyor timing (i-tune sa actual belt speed; CONVEYOR_SPEED naa sa .ino 0-255)
define('CONVEYOR_RUN_MS_PAPER', 3000);
define('CONVEYOR_RUN_MS_PLASTIC', 4000);
define('CONVEYOR_RUN_MS_BIO', 5000); // ilargo ra tagak sa tumoy
