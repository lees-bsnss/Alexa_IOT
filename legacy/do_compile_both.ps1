# Compiles the standalone motor_test sketch into .build_motor_test
$ErrorActionPreference = 'Continue'
$cli  = "$env:LOCALAPPDATA\Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"
$root = 'C:\xampp\htdocs\Capstone2026'
$sketch = Join-Path $root 'firmware\motor_test'
$build  = Join-Path $root '.build_motor_test'
$out  = Join-Path $root 'mt_out.txt'
$err  = Join-Path $root 'mt_err.txt'
$code = Join-Path $root 'mt_code.txt'

"=== START $(Get-Date -Format 'HH:mm:ss') ===" | Set-Content (Join-Path $root 'mt_driver.log')
Remove-Item $out,$err,$code -Force -ErrorAction SilentlyContinue

$proc = Start-Process -FilePath $cli `
  -ArgumentList @('compile','--jobs','8','--fqbn','esp32:esp32:esp32','--build-path',$build,$sketch) `
  -RedirectStandardOutput $out -RedirectStandardError $err -NoNewWindow -PassThru
"launched pid=$($proc.Id)" | Add-Content (Join-Path $root 'mt_driver.log')

while (-not $proc.HasExited) {
  Start-Sleep -Seconds 5
  "still running cpu=$([int]$proc.CPU)" | Add-Content (Join-Path $root 'mt_driver.log')
}
$exit = $proc.ExitCode
if ($null -eq $exit) { $exit = 99 }
"EXIT=$exit" | Set-Content $code
"exit=$exit at $(Get-Date -Format 'HH:mm:ss')" | Add-Content (Join-Path $root 'mt_driver.log')