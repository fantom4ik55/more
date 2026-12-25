<?php
require_once __DIR__ . '/../_account.php';
require_once __DIR__ . '/../_orders.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$u = require_user(false);
$pdo = db();

try {
    $st = $pdo->prepare('SELECT * FROM orders WHERE user_id = ? OR phone = ? ORDER BY id DESC LIMIT 100');
    $st->execute([(int)$u['id'], (string)$u['phone']]);
    json_out(200, ['ok' => true, 'items' => array_map('account_order_cast', $st->fetchAll())]);
} catch (Throwable $e) {
    error_log('account orders: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Не удалось загрузить заказы']);
}