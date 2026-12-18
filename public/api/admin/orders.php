<?php
require __DIR__ . '/../_lib.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$STATUSES = ['new', 'confirmed', 'shipped', 'done', 'cancelled'];

function cast_order(array $r): array {
    $items = json_decode((string)$r['items'], true);
    return [
        'id' => (int)$r['id'],
        'number' => $r['number'],
        'name' => $r['name'],
        'phone' => $r['phone'],
        'email' => $r['email'],
        'delivery' => $r['delivery'],
        'address' => $r['address'],
        'comment' => $r['comment'],
        'promo' => $r['promo'],
        'subtotal' => (float)$r['subtotal'],
        'discount' => (float)$r['discount'],
        'delivery_price' => (float)$r['delivery_price'],
        'total' => (float)$r['total'],
        'items' => is_array($items) ? $items : [],
        'status' => $r['status'],
        'created_at' => $r['created_at'],
    ];
}

try {
    if ($method === 'GET') {
        $rows = $pdo->query('SELECT * FROM orders ORDER BY id DESC LIMIT 200')->fetchAll();
        json_out(200, ['ok' => true, 'items' => array_map('cast_order', $rows)]);
    }

    if ($method === 'POST' && ($_GET['action'] ?? '') === 'status') {
        $id = (int)($_GET['id'] ?? 0);
        $status = (string)(read_json()['status'] ?? '');
        if (!$id || !in_array($status, $STATUSES, true)) json_out(422, ['ok' => false, 'error' => 'Некорректный статус']);

        $pdo->prepare('UPDATE orders SET status = ? WHERE id = ?')->execute([$status, $id]);
        $st = $pdo->prepare('SELECT * FROM orders WHERE id = ?');
        $st->execute([$id]);
        $row = $st->fetch();
        if (!$row) json_out(404, ['ok' => false, 'error' => 'Заказ не найден']);
        json_out(200, ['ok' => true, 'item' => cast_order($row)]);
    }

    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
} catch (Throwable $e) {
    error_log('orders: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}