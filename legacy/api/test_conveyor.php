<?php
// api/test_conveyor.php - Test sa L298N conveyor nga walay ML: queue ug command diretso
// Gamita: http://192.168.1.10/Capstone2026/api/test_conveyor.php?type=Paper
// types: Paper | Plastic | Biodegradable
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/constants.php';

$type = $_GET['type'] ?? 'Paper';
$map = ['paper' => 'Paper', 'plastic' => 'Plastic', 'biodegradable' => 'Biodegradable', 'bio' => 'Biodegradable', 'biodegrable' => 'Biodegradable'];
$type = $map[strtolower(trim($type))] ?? 'Paper';

$angles = ['Paper' => GATE_ANGLE_PAPER, 'Plastic' => GATE_ANGLE_PLASTIC, 'Biodegradable' => GATE_ANGLE_BIODEGRADABLE];
$stmt = $pdo->prepare("INSERT INTO system_commands (waste_type, confidence, gate_angle, status) VALUES (?,99.0,?,'pending')");
$stmt->execute([$type, $angles[$type]]);
$stmt = $pdo->prepare("INSERT INTO detection_logs (waste_type, confidence, action_taken, gate_angle) VALUES (?,99.0,'FLAP_GATE',?)");
$stmt->execute([$type, $angles[$type]]);

echo json_encode(['ok' => true, 'queued' => $type, 'gate_angle' => $angles[$type],
  'hint' => 'ESP32 Dev Module mokuha ani in <2s: gate flap -> L298N conveyor START -> side servo -> STOP']);
