<?php
// api/test_ml.php - Pang-test sa 81% rule nga walay hardware: GET api/test_ml.php
// Ablihi sa browser: http://192.168.1.10/Capstone2026/api/test_ml.php
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';

$base = 'http://' . $_SERVER['HTTP_HOST'] . dirname(dirname($_SERVER['SCRIPT_NAME']));
$tests = [
  ['waste_type' => 'Paper', 'confidence' => 95],
  ['waste_type' => 'Plastic', 'confidence' => 80],   // boundary: REJECT
  ['waste_type' => 'Biodegradable', 'confidence' => 81], // boundary: FLAP
  ['waste_type' => 'Biodegrable', 'confidence' => 90],   // typo test
];
$out = [];
foreach ($tests as $t) {
  $ch = curl_init($base . '/api/classify.php');
  curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($t), CURLOPT_HTTPHEADER => ['Content-Type: application/json']]);
  $resp = curl_exec($ch);
  $out[] = ['sent' => $t, 'got' => json_decode($resp, true)];
  curl_close($ch);
}
echo json_encode(['base' => $base, 'results' => $out], JSON_PRETTY_PRINT);
