<?php
require __DIR__ . '/../_lib.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');

$SELECT = "SELECT c.*, u.phone AS user_phone, COALESCE(p.name, pl.name, f.name) AS item_name
    FROM comments c
    LEFT JOIN users u ON u.id = c.user_id
    LEFT JOIN products p ON c.kind = 'plant' AND p.id = c.item_id
    LEFT JOIN planters pl ON c.kind = 'planter' AND pl.id = c.item_id
    LEFT JOIN fertilizers f ON c.kind = 'care' AND f.id = c.item_id";

function cast_comment(array $r): array {
    return [
        'id' => (int)$r['id'],
        'kind' => $r['kind'],
        'item_id' => (int)$r['item_id'],
        'item_name' => (string)($r['item_name'] ?? 'Товар удалён'),
        'author' => $r['author'],
        'phone' => (string)($r['user_phone'] ?? ''),
        'rating' => $r['rating'] !== null ? (int)$r['rating'] : null,
        'body' => (string)$r['body'],
        'status' => $r['status'],
        'created_at' => $r['created_at'],
    ];
}

try {
    if ($method === 'GET') {
        $rows = $pdo->query("{$SELECT} ORDER BY c.id DESC LIMIT 200")->fetchAll();
        json_out(200, ['ok' => true, 'items' => array_map('cast_comment', $rows)]);
    }

    if ($method !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    $id = (int)($_GET['id'] ?? 0);
    if (!$id || !in_array($action, ['hide', 'show', 'delete'], true)) json_out(400, ['ok' => false, 'error' => 'Некорректный запрос']);

    if ($action === 'delete') {
        $pdo->prepare('DELETE FROM comments WHERE id = ?')->execute([$id]);
        json_out(200, ['ok' => true]);
    }

    $pdo->prepare('UPDATE comments SET status = ? WHERE id = ?')->execute([$action === 'hide' ? 'hidden' : 'visible', $id]);
    $st = $pdo->prepare("{$SELECT} WHERE c.id = ?");
    $st->execute([$id]);
    $row = $st->fetch();
    if (!$row) json_out(404, ['ok' => false, 'error' => 'Отзыв не найден']);
    json_out(200, ['ok' => true, 'item' => cast_comment($row)]);
} catch (Throwable $e) {
    error_log('admin comments: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 10.1.']);
}