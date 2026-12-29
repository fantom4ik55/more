<?php
require_once __DIR__ . '/../_account.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');

function cast_user(array $r): array {
    return [
        'id' => (int)$r['id'],
        'phone' => (string)($r['phone'] ?? ''),
        'email_login' => (string)($r['email_login'] ?? ''),
        'name' => $r['name'],
        'email' => $r['email'],
        'tg_username' => $r['tg_username'],
        'is_blocked' => (bool)(int)$r['is_blocked'],
        'created_at' => $r['created_at'],
        'last_login_at' => $r['last_login_at'],
        'orders_count' => (int)($r['orders_count'] ?? 0),
        'comments_count' => (int)($r['comments_count'] ?? 0),
    ];
}

$SELECT = 'SELECT u.*,
    (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id OR o.phone = u.phone) AS orders_count,
    (SELECT COUNT(*) FROM comments c WHERE c.user_id = u.id) AS comments_count
    FROM users u';

try {
    if ($method === 'GET') {
        $rows = $pdo->query("{$SELECT} ORDER BY u.id DESC LIMIT 500")->fetchAll();
        $total = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
        json_out(200, ['ok' => true, 'items' => array_map('cast_user', $rows), 'total' => $total]);
    }

    if ($method !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    $id = (int)($_GET['id'] ?? 0);
    if (!$id || !in_array($action, ['block', 'unblock', 'delete'], true)) json_out(400, ['ok' => false, 'error' => 'Некорректный запрос']);

    if ($action === 'delete') {
        user_erase($pdo, $id);
        json_out(200, ['ok' => true]);
    }

    $pdo->prepare('UPDATE users SET is_blocked = ? WHERE id = ?')->execute([$action === 'block' ? 1 : 0, $id]);
    if ($action === 'block') $pdo->prepare('DELETE FROM user_sessions WHERE user_id = ?')->execute([$id]);

    $st = $pdo->prepare("{$SELECT} WHERE u.id = ?");
    $st->execute([$id]);
    $row = $st->fetch();
    if (!$row) json_out(404, ['ok' => false, 'error' => 'Пользователь не найден']);
    json_out(200, ['ok' => true, 'item' => cast_user($row)]);
} catch (Throwable $e) {
    error_log('admin users: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 10.1.']);
}