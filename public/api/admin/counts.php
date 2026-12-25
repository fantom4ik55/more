<?php
require __DIR__ . '/../_lib.php';
require_admin();
session_write_close();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$pdo = db();
$out = ['orders' => 0, 'reservations' => 0];

try {
    $out['orders'] = (int)$pdo->query("SELECT COUNT(*) FROM orders WHERE status = 'new'")->fetchColumn();
} catch (Throwable $e) {
    error_log('counts orders: ' . $e->getMessage());
}
try {
    $out['reservations'] = (int)$pdo->query("SELECT COUNT(*) FROM reservations WHERE status = 'active' AND expires_at > NOW()")->fetchColumn();
} catch (Throwable $e) {
    error_log('counts reservations: ' . $e->getMessage());
}

json_out(200, ['ok' => true] + $out);