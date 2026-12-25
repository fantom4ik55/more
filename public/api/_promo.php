<?php
// Промокоды: поиск, проверка и подсчёт скидки (одни правила для корзины и для оформления заказа)
require_once __DIR__ . '/_lib.php';

function promo_norm($code): string {
    return strtoupper((string)preg_replace('/[^A-Za-z0-9_-]/', '', (string)$code));
}

function promo_find(PDO $pdo, $code): ?array {
    $code = promo_norm($code);
    if ($code === '') return null;
    try {
        $st = $pdo->prepare(
            'SELECT *, ((valid_from IS NULL OR valid_from <= CURDATE()) AND (valid_to IS NULL OR valid_to >= CURDATE())) AS in_dates
             FROM promos WHERE code = ?'
        );
        $st->execute([$code]);
        return $st->fetch() ?: null;
    } catch (Throwable $e) {
        error_log('promo_find: ' . $e->getMessage());
        return null;
    }
}

function promo_money(float $n): string {
    return number_format($n, abs($n - round($n)) < 0.005 ? 0 : 2, ',', ' ') . ' ₽';
}

// null: промокод можно применять. Иначе текст ошибки для покупателя
function promo_check(?array $p, float $subtotal, float $eligible, PDO $pdo, int $userId = 0): ?string {
    if (!$p || !(int)$p['is_active']) return 'Промокод не найден или больше не действует.';
    if (!(int)$p['in_dates']) return 'Срок действия промокода закончился или ещё не начался.';
    if ($p['max_uses'] !== null && (int)$p['used_count'] >= (int)$p['max_uses']) return 'Лимит использований промокода исчерпан.';
    if ($eligible <= 0) return 'Этот промокод не действует на товары из вашей корзины.';
    if ((float)$p['min_total'] > 0 && $subtotal < (float)$p['min_total']) {
        return 'Промокод действует при сумме товаров от ' . promo_money((float)$p['min_total']) . '.';
    }
    if ($userId > 0 && (int)$p['once_per_user'] === 1) {
        try {
            $st = $pdo->prepare("SELECT COUNT(*) FROM orders WHERE promo = ? AND user_id = ? AND status <> 'cancelled'");
            $st->execute([$p['code'], $userId]);
            if ((int)$st->fetchColumn() > 0) return 'Вы уже использовали этот промокод.';
        } catch (Throwable $e) {
            error_log('promo_check: ' . $e->getMessage());
        }
    }
    return null;
}

function promo_discount(array $p, float $eligible): float {
    $v = (float)$p['value'];
    $d = $p['type'] === 'fixed' ? min($v, $eligible) : $eligible * min($v, 100.0) / 100;
    return round(max(0.0, $d), 2);
}

// Что отдаём сайту
function promo_public(array $p): array {
    return [
        'code' => $p['code'],
        'type' => $p['type'] === 'fixed' ? 'fixed' : 'percent',
        'value' => (float)$p['value'],
        'min_total' => (float)$p['min_total'],
    ];
}