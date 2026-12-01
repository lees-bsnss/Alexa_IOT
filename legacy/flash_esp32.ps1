# ============================================================================
# flash_esp32.ps1 — Upload the compiled firmware to a connected ESP32 Dev Module
#
# Usage:  powershell -ExecutionPolicy Bypass -File flash_esp32.ps1 [-Port COM5]
#
# Steps:
#   1. Verify the build artifacts exist (compile first via do_compile.ps1 if not)
#   2. Detect the ESP32 serial port (auto-detect, or pass -Port)
#   3. Put the chip in bootloader mode and flash bootloader + partitions + app
#   4. Read back the flash to verify
# ============================================================================
param(
  [string]$Port = '',
  [int]$Baud = 921600
)

$ErrorActionPreference = 'Continue'
$root    = 'C:\xampp\htdocs\Capstone2026'
$build   = Join-Path $root '.build'
$cli     = "$env:LOCALAPPDATA\Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"
$esptool = "$env:LOCALAPPDATA\Arduino15\packages\esp32\tools\esptool_py\5.3.1\esptool.exe"
$log     = Join-Path $root 'flash.log'

function Say($m) { $m | Tee-Object -FilePath $log -Append }

"=== FLASH START $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ===" | Set-Content $log

# ---- 1. Verify artifacts -------------------------------------------------
$need = @('esp32_dev_module.ino.bin','esp32_dev_module.ino.bootloader.bin','esp32_dev_module.ino.partitions.bin','boot_app0.bin')
$missing = @()
foreach ($f in $need) { if (-not (Test-Path (Join-Path $build $f))) { $missing += $f } }
if ($missing.Count -gt 0) {
  Say "MISSING ARTIFACTS: $($missing -join ', ')"
  Say "Run do_compile.ps1 first."
  exit 1
}
Say "Artifacts OK:"
foreach ($f in $need) {
  $i = Get-Item (Join-Path $build $f)
  Say ("  {0,-40} {1,9} bytes  {2}" -f $i.Name, $i.Length, $i.LastWriteTime)
}

# ---- 2. Detect port ------------------------------------------------------
if ($Port -eq '') {
  $cands = @()
  foreach ($d in (Get-PnpDevice -Class Ports -ErrorAction SilentlyContinue)) {
    if ($d.FriendlyName -match 'CH340|CP210|USB-SERIAL|USB Serial|Espressif|JTAG' -and $d.Problem -ne 'CM_PROB_PHANTOM') {
      if ($d.FriendlyName -match '\((COM\d+)\)') { $cands += $Matches[1] }
    }
  }
  if ($cands.Count -eq 0) {
    Say "NO ESP32 SERIAL PORT FOUND."
    Say "  - Plug in the ESP32 Dev Module via USB (CH340/CP210 driver needed)"
    Say "  - Ghost/phantom COM ports are ignored. Close Arduino IDE Serial Monitor."
    Say "  - Re-run with: -Port COMx"
    exit 2
  }
  $Port = $cands[0]
  Say "Auto-detected port: $Port"
} else {
  Say "Using port: $Port"
}

# ---- 3. Probe chip -------------------------------------------------------
Say "--- probing chip on $Port ---"
$probe = & $esptool --chip esp32 --port $Port --baud 115200 chip-id 2>&1
Say (($probe | Out-String))
if (($probe | Out-String) -match 'A fatal error|Could not open') {
  Say "PROBE FAILED - board not responding. Try holding BOOT while resetting."
  exit 3
}

# ---- 4. Flash ------------------------------------------------------------
Say "--- flashing at $Baud baud ---"
$flash = & $esptool --chip esp32 --port $Port --baud $Baud --before default_reset --after hard_reset write_flash `
  0x1000  (Join-Path $build 'esp32_dev_module.ino.bootloader.bin') `
  0x8000  (Join-Path $build 'esp32_dev_module.ino.partitions.bin') `
  0xe000  (Join-Path $build 'boot_app0.bin') `
  0x10000 (Join-Path $build 'esp32_dev_module.ino.bin') 2>&1
Say (($flash | Out-String))
if (($flash | Out-String) -match 'A fatal error|FAILED') {
  Say "FLASH FAILED"
  exit 4
}
Say "FLASH OK"

# ---- 5. Verify -----------------------------------------------------------
Say "--- verifying ---"
$verify = & $esptool --chip esp32 --port $Port --baud 115200 verify_flash 0x10000 (Join-Path $build 'esp32_dev_module.ino.bin') 2>&1
Say (($verify | Out-String))
if (($verify | Out-String) -match 'A fatal error|FAILED') { Say "VERIFY FAILED"; exit 5 }
Say "VERIFY OK"

Say "=== FLASH DONE $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ==="
Say "Next: open Serial Monitor at 115200 baud and look for 'WiFi OK' + 'boot OK'."
exit 0
