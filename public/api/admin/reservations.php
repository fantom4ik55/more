<?php
require __DIR__ . '/../_lib.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');
$TABLES = ['plant' => 'products', 'planter' => 'planters', 'care' => 'fertilizers'];

$SELECT = "SELECT r.*,
    (r.status = 'active' AND r.expires_at > NOW()) AS live,
    IF(r.status = 'active' AND r.expires_at > NOW(), TIMESTAMPDIFF(SECOND, NOW(), r.expires_at), 0) AS left_s
    FROM reservations r";

function cast_res(array $r): array {
    $live = (int)$r['live'] === 1;
    return [
        'id' => (int)$r['id'],
        'kind' => $r['kind'],
        'item_id' => (int)$r['item_id'],
        'item_name' => $r['item_name'],
        'item_price' => (float)$r['item_price'],
        'name' => $r['name'],
        'phone' => $r['phone'],
        'comment' => $r['comment'],
        'notified' => (bool)(int)$r['notified'],
        'status' => $live ? 'active' : ($r['status'] === 'released' ? 'released' : 'expired'),
        'left' => $live ? (int)$r['left_s'] : 0,
        'created_at' => $r['created_at'],
        'expires_at' => $r['expires_at'],
    ];
}

try {
    if ($method === 'GET') {
        $rows = $pdo->query("{$SELECT} ORDER BY r.id DESC LIMIT 150")->fetchAll();
        json_out(200, ['ok' => true, 'items' => array_map('cast_res', $rows)]);
    }

    if ($method !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    $id = (int)($_GET['id'] ?? 0);
    if (!$id || !in_array($action, ['release', 'extend'], true)) json_out(400, ['ok' => false, 'error' => 'Некорректный запрос']);

    $st = $pdo->prepare("{$SELECT} WHERE r.id = ?");
    $st->execute([$id]);
    $row = $st->fetch();
    if (!$row) json_out(404, ['ok' => false, 'error' => 'Бронь не найдена']);
    if ((int)$row['live'] !== 1) json_out(409, ['ok' => false, 'error' => 'Эта бронь уже не действует']);

    $table = $TABLES[$row['kind']] ?? null;
    if (!$table) json_out(500, ['ok' => false, 'error' => 'Неизвестный тип товара']);
    $itemId = (int)$row['item_id'];

    $pdo->beginTransaction();
    if ($action === 'release') {
        $pdo->prepare("UPDATE reservations SET status = 'released' WHERE id = ?")->execute([$id]);
        $pdo->prepare("UPDATE `{$table}` SET reserved_until = NULL WHERE id = ?")->execute([$itemId]);
    } else {
        $pdo->prepare('UPDATE reservations SET expires_at = expires_at + INTERVAL 1 HOUR WHERE id = ?')->execute([$id]);
        $pdo->prepare("UPDATE `{$table}` SET reserved_until = (SELECT expires_at FROM reservations WHERE id = ?) WHERE id = ?")->execute([$id, $itemId]);
    }
    $pdo->commit();

    $st = $pdo->prepare("{$SELECT} WHERE r.id = ?");
    $st->execute([$id]);
    json_out(200, ['ok' => true, 'item' => cast_res($st->fetch())]);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log('admin reservations: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 9.1.']);
}