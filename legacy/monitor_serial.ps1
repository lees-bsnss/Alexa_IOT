# ============================================================================
# monitor_serial.ps1 — Capture ESP32 serial output (default 115200 baud)
#
# Usage:  powershell -ExecutionPolicy Bypass -File monitor_serial.ps1 [-Port COM5] [-Seconds 30]
#
# Captures to serial_log.txt and prints the last lines. Useful to verify:
#   - "WiFi OK: <ip>"          (joined the AP "d arthur's 2024-EXT")
#   - "boot OK"                (heartbeat posted to backend)
#   - "📥 CMD #<id>: Paper"    (command polled from backend)
#   - "PAPER (D12) swipe"      (Paper servo on GPIO 12 moved)
#   - "PLASTIC (D14) swipe"    (Plastic servo on GPIO 14 moved)
#   - "Servo1 Gate skipped"    (GPIO 13 stays put)
# ============================================================================
param(
  [string]$Port = '',
  [int]$Seconds = 30,
  [int]$Baud = 115200
)

$root = 'C:\xampp\htdocs\Capstone2026'
$out  = Join-Path $root 'serial_log.txt'
function Say($m) { Write-Host $m }

if ($Port -eq '') {
  $cands = @()
  foreach ($d in (Get-PnpDevice -Class Ports -ErrorAction SilentlyContinue)) {
    if ($d.FriendlyName -match 'CH340|CP210|USB-SERIAL|USB Serial|Espressif|JTAG' -and $d.Problem -ne 'CM_PROB_PHANTOM') {
      if ($d.FriendlyName -match '\((COM\d+)\)') { $cands += $Matches[1] }
    }
  }
  if ($cands.Count -eq 0) { Say "NO ACTIVE SERIAL PORT FOUND - connect the ESP32 first."; exit 2 }
  $Port = $cands[0]
}
Say "Monitoring $Port @ $Baud baud for $Seconds s -> $out"

try {
  $sp = New-Object System.IO.Ports.SerialPort $Port,$Baud,'None',8,'One'
  $sp.ReadTimeout = 500
  $sp.DtrEnable = $true
  $sp.RtsEnable = $true
  $sp.Open()
} catch {
  Say "Could not open $Port : $($_.Exception.Message)"
  Say "Close Arduino IDE Serial Monitor (it locks the port) and retry."
  exit 3
}

$sb = New-Object System.Text.StringBuilder
$deadline = (Get-Date).AddSeconds($Seconds)
try {
  while ((Get-Date) -lt $deadline) {
    try {
      $chunk = $sp.ReadExisting()
      if ($chunk) { [void]$sb.Append($chunk); Write-Host -NoNewline $chunk }
    } catch {}
    Start-Sleep -Milliseconds 200
  }
} finally {
  try { $sp.Close(); $sp.Dispose() } catch {}
}

$sb.ToString() | Set-Content $out -Encoding UTF8
Say ""
Say "=== SAVED $($sb.Length) chars to $out ==="
$lines = ($sb.ToString() -split "`r?`n") | Where-Object { $_ -ne '' }
$lines | Select-Object -Last 25 | ForEach-Object { Say "  $_" }
