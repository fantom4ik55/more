<?php
require_once __DIR__ . '/_account.php';
require_once __DIR__ . '/_promo.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$pdo = db();
$in = read_json();

// Защита от подбора кодов
$ip = client_ip();
if (rate_count($pdo, 'promo_try', $ip, 600) >= 20) {
    json_out(429, ['ok' => false, 'error' => 'Слишком много попыток. Подождите несколько минут.']);
}
rate_add($pdo, 'promo_try', $ip);

$TABLES = ['plant' => 'products', 'planter' => 'planters', 'care' => 'fertilizers'];
$want = [];
$n = 0;
foreach ((is_array($in['items'] ?? null) ? $in['items'] : []) as $it) {
    if (!is_array($it) || ++$n > 30) continue;
    if (!preg_match('/^(plant|planter|care)-(\d{1,9})$/', (string)($it['key'] ?? ''), $m)) continue;
    $qty = (int)floor((float)($it['qty'] ?? 0));
    if ($qty < 1 || $qty > 99) continue;
    $want[$m[1]][(int)$m[2]] = $qty;
}
if (!$want) json_out(422, ['ok' => false, 'error' => 'Корзина пуста']);

try {
    $subtotal = 0.0;
    $eligible = 0.0;
    foreach ($want as $kind => $qtys) {
        $ids = array_keys($qtys);
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $st = $pdo->prepare("SELECT id, price, promo_ok FROM {$TABLES[$kind]} WHERE is_active = 1 AND id IN ({$marks})");
        $st->execute($ids);
        foreach ($st as $r) {
            $line = (float)$r['price'] * $qtys[(int)$r['id']];
            $subtotal += $line;
            if ((int)$r['promo_ok'] === 1) $eligible += $line;
        }
    }

    $u = current_user();
    $p = promo_find($pdo, $in['code'] ?? '');
    if ($err = promo_check($p, $subtotal, $eligible, $pdo, $u ? (int)$u['id'] : 0)) {
        json_out(422, ['ok' => false, 'error' => $err]);
    }

    json_out(200, ['ok' => true, 'promo' => promo_public($p), 'discount' => promo_discount($p, $eligible)]);
} catch (Throwable $e) {
    error_log('promo: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 15.1.']);
}