<?php
/**
 * test_helpers.php - Helper to test maintenance API endpoints.
 * Usage: php test_helpers.php <endpoint_path> [session_setup.php]
 */

$method = $argv[1] ?? 'GET';
$path   = $argv[2] ?? 'maintenance_dashboard.php';
$agent  = $argv[3] ?? 'test-agent';

// Session setup script (optional) - sets $_SESSION and redirects
$setupFile = $argv[4] ?? null;

if ($setupFile && file_exists($setupFile)) {
    // The setup file must define $setup_session as an array of session keys
    if (file_exists($setupFile)) {
        include $setupFile;
    }
    if (isset($setup_session) && is_array($setup_session)) {
        session_start();
        foreach ($setup_session as $k => $v) {
            $_SESSION[$k] = $v;
        }
        $_SESSION['logged_in'] = true;
        echo "[SETUP] Session configured." . PHP_EOL;
    }
}

$url = 'http://127.0.0.1:8899/' . ltrim($path, '/');
$ch = curl_init($url);
curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'Content-Type: application/json',
    'X-Test-Agent: ' . $agent,
]);
$out = curl_exec($ch);
$http = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$err = curl_error($ch);
curl_close($ch);

echo '=== ' . $method . ' ' . $path . ' ===' . PHP_EOL;
echo 'HTTP: ' . $http . PHP_EOL;
if ($err) {
    echo 'CURL ERROR: ' . $err . PHP_EOL;
} else {
    echo $out . PHP_EOL;
}
