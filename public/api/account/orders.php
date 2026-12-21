<?php
require_once __DIR__ . '/../_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$u = require_user(false);
$pdo = db();

try {
    $st = $pdo->prepare('SELECT * FROM orders WHERE user_id = ? OR phone = ? ORDER BY id DESC LIMIT 100');
    $st->execute([(int)$u['id'], (string)$u['phone']]);

    $items = array_map(function ($r) {
        $rows = json_decode((string)$r['items'], true);
        return [
            'id' => (int)$r['id'],
            'number' => $r['number'],
            'status' => $r['status'],
            'delivery' => $r['delivery'],
            'address' => $r['address'],
            'comment' => $r['comment'],
            'promo' => $r['promo'],
            'subtotal' => (float)$r['subtotal'],
            'discount' => (float)$r['discount'],
            'delivery_price' => (float)$r['delivery_price'],
            'total' => (float)$r['total'],
            'items' => is_array($rows) ? $rows : [],
            'created_at' => $r['created_at'],
        ];
    }, $st->fetchAll());

    json_out(200, ['ok' => true, 'items' => $items]);
} catch (Throwable $e) {
    error_log('account orders: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Не удалось загрузить заказы']);
}