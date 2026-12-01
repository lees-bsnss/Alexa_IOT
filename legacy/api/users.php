<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../lib/Auth.php';
$admin = requireAdministrator();

$hasActive = (bool)$pdo->query("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='is_active'")->fetchColumn();
$hasName = (bool)$pdo->query("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='full_name'")->fetchColumn();
$nameCol = $hasName ? 'full_name' : 'NULL AS full_name';
$activeCol = $hasActive ? 'is_active' : '1 AS is_active';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $q = trim($_GET['q'] ?? '');
    $sql = "SELECT id, username, $nameCol, email, role, $activeCol, created_at FROM users";
    $params = [];
    if ($q !== '') {
        $sql .= " WHERE username LIKE ? OR email LIKE ?" . ($hasName ? " OR full_name LIKE ?" : "");
        $like = "%$q%";
        $params = $hasName ? [$like, $like, $like] : [$like, $like];
    }
    $sql .= " ORDER BY id DESC";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    echo json_encode(['users' => $stmt->fetchAll()]); exit;
}

$input = json_decode(file_get_contents('php://input'), true) ?: [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // Admin creates Maintenance Staff accounts only. The role is assigned
    // server-side; any role value sent by the client is ignored.
    $fullName = trim($input['full_name'] ?? '');
    $username = trim($input['username'] ?? '');
    $email = trim($input['email'] ?? '');
    $password = $input['password'] ?? '';
    $confirm = $input['confirm_password'] ?? $password;
    $isActive = isset($input['is_active']) ? (int)(bool)$input['is_active'] : 1;

    if ($fullName === '' || $username === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        http_response_code(422); echo json_encode(['error' => 'Full name, username, and a valid email are required.']); exit;
    }
    if (!preg_match('/^[A-Za-z0-9_.-]{3,50}$/', $username)) {
        http_response_code(422); echo json_encode(['error' => 'Username must be 3-50 characters (letters, numbers, dot, dash, underscore).']); exit;
    }
    if (strlen($password) < 8) {
        http_response_code(422); echo json_encode(['error' => 'Password must be at least 8 characters.']); exit;
    }
    if ($password !== $confirm) {
        http_response_code(422); echo json_encode(['error' => 'Passwords do not match.']); exit;
    }
    try {
        if ($hasName) {
            $stmt = $pdo->prepare("INSERT INTO users (username, full_name, email, password_hash, role, is_active) VALUES (?,?,?,?, 'maintenance', ?)");
            $stmt->execute([$username, $fullName, $email, password_hash($password, PASSWORD_DEFAULT), $isActive]);
        } else {
            $stmt = $pdo->prepare("INSERT INTO users (username, email, password_hash, role) VALUES (?,?,?, 'maintenance')");
            $stmt->execute([$username, $email, password_hash($password, PASSWORD_DEFAULT)]);
        }
        $newUserId = (int)$pdo->lastInsertId();
        activityLog($pdo, $admin['id'], 'user_created', "Created maintenance account for $username.");
        echo json_encode(['ok' => true, 'id' => $newUserId]);
    } catch (PDOException $e) {
        http_response_code(409); echo json_encode(['error' => 'Username or email is already in use.']);
    }
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'PATCH') {
    $id = (int)($input['id'] ?? 0);
    if ($id <= 0) { http_response_code(422); echo json_encode(['error' => 'Invalid account id.']); exit; }

    $target = $pdo->prepare('SELECT id, username FROM users WHERE id = ?');
    $target->execute([$id]);
    if (!$target->fetch()) { http_response_code(404); echo json_encode(['error' => 'Account not found.']); exit; }

    $sets = []; $params = [];
    if (array_key_exists('full_name', $input) && $hasName) {
        $fn = trim((string)$input['full_name']);
        if ($fn === '') { http_response_code(422); echo json_encode(['error' => 'Full name cannot be empty.']); exit; }
        $sets[] = 'full_name = ?'; $params[] = $fn;
    }
    if (array_key_exists('email', $input)) {
        $em = trim((string)$input['email']);
        if (!filter_var($em, FILTER_VALIDATE_EMAIL)) { http_response_code(422); echo json_encode(['error' => 'Invalid email address.']); exit; }
        $sets[] = 'email = ?'; $params[] = $em;
    }
    if (!empty($input['password'])) {
        if (strlen($input['password']) < 8) { http_response_code(422); echo json_encode(['error' => 'New password must be at least 8 characters.']); exit; }
        $sets[] = 'password_hash = ?'; $params[] = password_hash($input['password'], PASSWORD_DEFAULT);
        activityLog($pdo, $admin['id'], 'user_password_reset', "Reset password for account #$id.");
    }
    if (isset($input['is_active']) && $hasActive) {
        $active = (int)(bool)$input['is_active'];
        if ($id === $admin['id'] && !$active) { http_response_code(422); echo json_encode(['error' => 'You cannot deactivate your own account.']); exit; }
        $sets[] = 'is_active = ?'; $params[] = $active;
        activityLog($pdo, $admin['id'], $active ? 'user_activated' : 'user_deactivated', "Updated account #$id.");
    }

    if (!$sets) { http_response_code(422); echo json_encode(['error' => 'Nothing to update.']); exit; }
    $params[] = $id;
    try {
        $pdo->prepare('UPDATE users SET ' . implode(', ', $sets) . ' WHERE id = ?')->execute($params);
        echo json_encode(['ok' => true]);
    } catch (PDOException $e) {
        http_response_code(409); echo json_encode(['error' => 'Username or email is already in use.']);
    }
    exit;
}

http_response_code(405); echo json_encode(['error' => 'GET, POST, or PATCH required']);
