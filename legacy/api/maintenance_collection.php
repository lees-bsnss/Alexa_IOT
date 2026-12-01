<?php
// api/maintenance_collection.php - Collection operations for maintenance dashboard
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';

$maintenance = requireMaintenanceUser();

try {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $action = trim((string)($input['action'] ?? ''));
        $binId = filter_var($input['bin_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $note = trim((string)($input['note'] ?? ''));

        if (!$action || !$binId) {
            http_response_code(422);
            echo json_encode(['error' => 'Action and bin ID required.']);
            exit;
        }

        $bin = $pdo->prepare('SELECT id, name, waste_type, fill_percent, status FROM bins WHERE id = ?');
        $bin->execute([$binId]);
        $binData = $bin->fetch();
        if (!$binData) {
            http_response_code(404);
            echo json_encode(['error' => 'Waste bin not found.']);
            exit;
        }

        if ($action === 'start_collection') {
            // Mark bin as being collected
            $stmt = $pdo->prepare('UPDATE bins SET status = ? WHERE id = ?');
            $stmt->execute(['In Collection', $binId]);
            activityLog($pdo, $maintenance['id'], 'collection_started', "Started collection for {$binData['name']} ({$binData['waste_type']})");
            
            // Create collection record with pending status
            $record = $pdo->prepare('INSERT INTO collection_records (bin_id, collected_by, note, collection_status) VALUES (?,?,?,"pending")');
            $record->execute([$binId, $maintenance['id'], $note ?: 'Collection started']);
            
            echo json_encode(['ok' => true, 'message' => 'Collection started', 'bin' => $binData]);
            exit;
        }

        if ($action === 'complete_collection') {
            // Mark bin as collected/empty
            $stmt = $pdo->prepare('UPDATE bins SET fill_percent = 0, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?');
            $stmt->execute(['Empty', $binId]);
            
            // Update collection record
            $record = $pdo->prepare('UPDATE collection_records SET collection_status = "completed", note = CONCAT(COALESCE(note, ""), " | ", ?) WHERE bin_id = ? AND collection_status = "pending" ORDER BY collected_at DESC LIMIT 1');
            $record->execute([$note ?: 'Collection completed', $binId]);
            
            activityLog($pdo, $maintenance['id'], 'collection_completed', "Completed collection for {$binData['name']} ({$binData['waste_type']})");
            
            echo json_encode(['ok' => true, 'message' => 'Collection completed', 'bin' => $binData]);
            exit;
        }

        http_response_code(400);
        echo json_encode(['error' => 'Invalid action. Use start_collection or complete_collection.']);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        http_response_code(405);
        echo json_encode(['error' => 'GET or POST only']);
        exit;
    }

    // Get bins needing collection
    $stmt = $pdo->query("SELECT 
        b.*,
        (SELECT dss.priority_score FROM priority_score_history dss WHERE dss.bin_id = b.id ORDER BY dss.calculated_at DESC LIMIT 1) as priority_score,
        (SELECT dss.collection_recommendation FROM priority_score_history dss WHERE dss.bin_id = b.id ORDER BY dss.calculated_at DESC LIMIT 1) as collection_recommendation
    FROM bins b 
    WHERE b.fill_percent >= 70 OR b.status IN ('Near Full', 'Almost Full', 'Full', 'In Collection')
       OR EXISTS (SELECT 1 FROM priority_score_history p WHERE p.bin_id = b.id
                  AND p.priority_score >= 60
                  AND p.calculated_at = (SELECT MAX(calculated_at) FROM priority_score_history p2 WHERE p2.bin_id = b.id))
    ORDER BY b.fill_percent DESC");
    $binsNeedingCollection = $stmt->fetchAll();

    // Get all bins for selection
    $allBins = $pdo->query('SELECT id, name, waste_type, fill_percent, status FROM bins ORDER BY waste_type')->fetchAll();

    // Get recent collection operations
    $recentOps = $pdo->query("SELECT 
        cr.id,
        b.name AS bin_name,
        b.waste_type,
        cr.collected_at,
        cr.note,
        cr.collection_status,
        u.username AS collected_by
    FROM collection_records cr
    INNER JOIN bins b ON b.id = cr.bin_id
    LEFT JOIN users u ON u.id = cr.collected_by
    ORDER BY cr.collected_at DESC
    LIMIT 20")->fetchAll();

    echo json_encode([
        'ok' => true,
        'bins_needing_collection' => $binsNeedingCollection,
        'all_bins' => $allBins,
        'recent_operations' => $recentOps
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
}