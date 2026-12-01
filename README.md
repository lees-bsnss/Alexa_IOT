# ESP32Dev Website Connection

Complete solution to connect your ESP32Dev to your PHP website (XAMPP stack).

## Project Structure

`
Capstone2026/
+-- config/
¦   +-- config.php          # Website & DB configuration
+-- api/
¦   +-- receive.php         # Endpoint: ESP32 POSTs data here
¦   +-- get_data.php        # Endpoint: Website fetches data
+-- database/
¦   +-- schema.sql          # MySQL schema
+-- firmware/
¦   +-- esp32_client.ino    # ESP32 Arduino sketch
+-- index.php               # Dashboard page
+-- README.md               # This file
`

## Step 1: Set up the database

1. Start Apache and MySQL in XAMPP Control Panel.
2. Open phpMyAdmin: http://localhost/phpmyadmin
3. Create a new database named capstone_esp32.
4. Import database/schema.sql (or paste the SQL into the SQL tab).

## Step 2: Configure the website

1. Open config/config.php and verify the settings:
   - DB_USER, DB_PASS — match your MySQL credentials (XAMPP default: root / empty)
   - API_KEY — shared secret between ESP32 and website
   - SITE_URL — your website URL

## Step 3: Test the website

1. Visit: http://localhost/Capstone2026/index.php
2. You should see the dashboard (empty until ESP32 sends data).

## Step 4: Configure and upload ESP32 firmware

1. Open irmware/esp32_client.ino in Arduino IDE.
2. Install the **ArduinoJson** library via Library Manager (Sketch > Include Library > Manage Libraries).
3. Update the user configuration at the top of the sketch:
   - WIFI_SSID / WIFI_PASSWORD — your WiFi network
   - API_URL — use your computer's **local IP** (not localhost), e.g.
     http://192.168.1.100/Capstone2026/api/receive.php
   - API_KEY — must match config/config.php
   - DEVICE_ID — unique name for this ESP32
4. Select Tools > Board > ESP32 Dev Module.
5. Select your COM port and click Upload.
6. Open Serial Monitor (115200 baud) to see connection and upload status.

## Step 5: Verify data flow

1. After the ESP32 connects and sends its first reading, refresh
   http://localhost/Capstone2026/index.php
2. You should see the sensor data appear in the table.

## API Details

### ESP32 ? Website (POST)
- URL: /api/receive.php
- Method: POST
- Headers: Content-Type: application/json, X-API-KEY: esp32_secret_key_2026
- Body: {"device_id":"ESP32_DEV_01","temperature":24.5,"humidity":60.2,"pressure":1013.25,"rssi":-45}

### Website ? Data (GET)
- URL: /api/get_data.php?limit=50
- Method: GET
- Returns JSON array of recent readings.

## Troubleshooting

- **ESP32 can't reach the website:** Make sure you use your computer's local IP address (e.g., 192.168.x.x), not localhost. Both devices must be on the same WiFi network.
- **Database connection error:** Verify MySQL is running and DB_USER/DB_PASS in config/config.php are correct.
- **401 Unauthorized:** Make sure the X-API-KEY header in the ESP32 sketch matches API_KEY in config/config.php.
- **CORS issues:** The API already sends Access-Control-Allow-Origin: *.
