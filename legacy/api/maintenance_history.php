<?php
// Collection history is deliberately sourced from collection_records, not
// sorter commands. A command only moves an item through the mechanism; it is
// not evidence that a maintenance staff member emptied a physical bin.
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

$maintenance = requireMaintenanceUser();

try {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $binId = filter_var($input['bin_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $note = trim((string)($input['note'] ?? ''));
        if (!$binId || mb_strlen($note) > 1000) {
            http_response_code(422);
            echo json_encode(['error' => 'Provide a valid bin and a note of 1,000 characters or fewer.']);
            exit;
        }

        $bin = $pdo->prepare('SELECT id FROM bins WHERE id = ?');
        $bin->execute([$binId]);
        if (!$bin->fetch()) {
            http_response_code(404);
            echo json_encode(['error' => 'Waste bin not found.']);
            exit;
        }

        $record = $pdo->prepare('INSERT INTO collection_records (bin_id, collected_by, note) VALUES (?,?,?)');
        $record->execute([$binId, $maintenance['id'], $note ?: null]);
        activityLog($pdo, $maintenance['id'], 'collection_recorded', "Collection recorded for bin #$binId.");
        echo json_encode(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['error' => 'GET or POST only']);
        exit;
    }

    $stats = [
        'total' => (int)$pdo->query('SELECT COUNT(*) FROM collection_records')->fetchColumn(),
        'recent' => (int)$pdo->query("SELECT COUNT(*) FROM collection_records WHERE collected_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)")->fetchColumn(),
        'completed' => (int)$pdo->query('SELECT COUNT(*) FROM collection_records')->fetchColumn(),
    ];

    $history = $pdo->query("SELECT
            c.id,
            b.name AS bin_name,
            b.waste_type,
            c.collected_at,
            c.note,
            u.username AS collected_by,
            'collected' AS collection_status
        FROM collection_records c
        INNER JOIN bins b ON b.id = c.bin_id
        LEFT JOIN users u ON u.id = c.collected_by
        ORDER BY c.collected_at DESC
        LIMIT 50")->fetchAll();

    $bins = $pdo->query('SELECT id, name, waste_type FROM bins ORDER BY waste_type')->fetchAll();
    echo json_encode(['ok' => true, 'stats' => $stats, 'history' => $history, 'bins' => $bins]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
}
