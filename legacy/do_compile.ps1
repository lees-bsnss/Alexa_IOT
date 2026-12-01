$ErrorActionPreference = 'Continue'
$cli = "$env:LOCALAPPDATA\Programs\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"
$root = 'C:\xampp\htdocs\Capstone2026'
$sketch = Join-Path $root 'firmware\esp32_dev_module'
$build = Join-Path $root '.build'
$out = Join-Path $root 'cmp_out.txt'
$err = Join-Path $root 'cmp_err.txt'
$code = Join-Path $root 'cmp_code.txt'
$log  = Join-Path $root 'compile_driver.log'

"=== START $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ===" | Set-Content $log

# Keep the build folder so the compile is incremental (much faster on retries)
Remove-Item $out,$err,$code -Force -ErrorAction SilentlyContinue

$sw = [System.Diagnostics.Stopwatch]::StartNew()
$proc = Start-Process -FilePath $cli `
  -ArgumentList @('compile','--verbose','--jobs','8','--fqbn','esp32:esp32:esp32','--build-path',$build,$sketch) `
  -RedirectStandardOutput $out -RedirectStandardError $err -NoNewWindow -PassThru
"launched pid=$($proc.Id) at $(Get-Date -Format 'HH:mm:ss')" | Add-Content $log

while (-not $proc.HasExited) {
  Start-Sleep -Seconds 5
  $sw.Stop()
  "alive pid=$($proc.Id) elapsed=$([int]$sw.Elapsed.TotalSeconds)s cpu=$($proc.CPU)" | Add-Content $log
  $sw.Start()
  if ($sw.Elapsed.TotalSeconds -gt 3600) {
    "TIMEOUT - killing" | Add-Content $log
    try { $proc.Kill(); $proc.WaitForExit(15000) } catch {}
    break
  }
}
try { $proc.WaitForExit() } catch {}
$exit = $proc.ExitCode
"exit=$exit at $(Get-Date -Format 'HH:mm:ss')" | Add-Content $log
if ($null -eq $exit) { $exit = 99 }
"EXIT=$exit" | Set-Content $code
