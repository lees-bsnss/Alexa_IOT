<?php
/** Shared session guard for the existing plain-PHP application. */
function startAppSession(): void {
    if (session_status() !== PHP_SESSION_ACTIVE) session_start();
}

function requireAuthenticatedUser(): array {
    startAppSession();
    if (!isset($_SESSION['logged_in']) || $_SESSION['logged_in'] !== true) {
        http_response_code(401);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'Authentication required']);
        exit;
    }
    return ['id' => (int)$_SESSION['user_id'], 'role' => $_SESSION['role'] ?? 'operator', 'username' => $_SESSION['username'] ?? ''];
}

function requireAdministrator(): array {
    $user = requireAuthenticatedUser();
    if ($user['role'] !== 'admin') {
        http_response_code(403);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'Administrator access required']);
        exit;
    }
    return $user;
}

function requireMaintenanceUser(): array {
    $user = requireAuthenticatedUser();
    if (!in_array($user['role'], ['maintenance', 'operator'], true)) {
        http_response_code(403);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'Maintenance access required']);
        exit;
    }
    return $user;
}

function activityLog(PDO $pdo, int $userId, string $activity, string $description): void {
    try {
        $stmt = $pdo->prepare('INSERT INTO maintenance_logs (user_id, activity_type, description) VALUES (?,?,?)');
        $stmt->execute([$userId, $activity, $description]);
    } catch (Throwable $e) { /* Migration may not yet be present; never break core flow. */ }
}
