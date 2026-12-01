<?php
function createOpenAlert(PDO $pdo, string $type, string $description, ?int $binId = null, ?int $detectionId = null, string $priority = 'medium'): void {
    $query = 'SELECT id FROM alerts WHERE alert_type = ? AND status IN (\'open\', \'acknowledged\') AND ((bin_id IS NULL AND ? IS NULL) OR bin_id = ?) AND ((detection_log_id IS NULL AND ? IS NULL) OR detection_log_id = ?) LIMIT 1';
    $existing = $pdo->prepare($query);
    $existing->execute([$type, $binId, $binId, $detectionId, $detectionId]);
    if ($existing->fetch()) return;
    $insert = $pdo->prepare('INSERT INTO alerts (alert_type, description, bin_id, detection_log_id, priority) VALUES (?,?,?,?,?)');
    $insert->execute([$type, $description, $binId, $detectionId, $priority]);
}

function createFillAlert(PDO $pdo, int $binId, string $name, float $percent): void {
    if ($percent >= 95) createOpenAlert($pdo, 'bin_full', "$name is full at $percent%.", $binId, null, 'critical');
    elseif ($percent >= 75) createOpenAlert($pdo, 'bin_near_full', "$name is near full at $percent%.", $binId, null, 'high');
}
