<?php
require __DIR__ . '/../_lib.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

try {
    if ($method === 'GET') {
        $rows = $pdo->query(
            'SELECT id, username, first_name, is_active, created_at FROM subscribers ORDER BY id DESC LIMIT 500'
        )->fetchAll();

        $items = array_map(function ($r) {
            return [
                'id' => (int)$r['id'],
                'username' => $r['username'],
                'first_name' => $r['first_name'],
                'is_active' => (bool)(int)$r['is_active'],
                'created_at' => $r['created_at'],
            ];
        }, $rows);

        $row = $pdo->query('SELECT COUNT(*) AS total, COALESCE(SUM(is_active), 0) AS active FROM subscribers')->fetch();
        json_out(200, ['ok' => true, 'items' => $items, 'active' => (int)$row['active'], 'total' => (int)$row['total']]);
    }

    if ($method === 'POST' && ($_GET['action'] ?? '') === 'delete') {
        $id = (int)($_GET['id'] ?? 0);
        if (!$id) json_out(400, ['ok' => false, 'error' => 'Не указан подписчик']);
        $pdo->prepare('DELETE FROM subscribers WHERE id = ?')->execute([$id]);
        json_out(200, ['ok' => true]);
    }

    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
} catch (Throwable $e) {
    error_log('subscribers: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}