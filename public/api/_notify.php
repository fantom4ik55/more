<?php
// Уведомления покупателям: в Telegram, а если он не привязан, на подтверждённую почту (вход по почте).
require_once __DIR__ . '/_telegram.php';
require_once __DIR__ . '/_mail.php';

function notify_money($n): string {
    $n = (float)$n;
    return number_format($n, abs($n - round($n)) < 0.005 ? 0 : 2, ',', ' ') . ' ₽';
}

function notify_setting(PDO $pdo, string $key): string {
    try {
        $st = $pdo->prepare('SELECT v FROM settings WHERE k = ?');
        $st->execute([$key]);
        return trim((string)$st->fetchColumn());
    } catch (Throwable $e) {
        return '';
    }
}

// Доставка одного сообщения: sent, failed (не удалось) или no_chat (некуда отправлять)
function notify_deliver(array $u, string $subject, string $text, string $url = '', string $btn = 'Открыть', int $timeout = 6): string {
    if (!empty($u['tg_chat_id'])) {
        $params = ['chat_id' => (int)$u['tg_chat_id'], 'text' => $text, 'disable_web_page_preview' => true];
        if ($url !== '') $params['reply_markup'] = ['inline_keyboard' => [[['text' => $btn, 'url' => $url]]]];
        $r = tg_call('sendMessage', $params, $timeout);
        return !empty($r['ok']) ? 'sent' : 'failed';
    }

    if (!empty($u['email_login'])) {
        $body = $text . ($url !== '' ? "\n\n{$btn}: {$url}" : '');
        return send_mail((string)$u['email_login'], $subject, $body) ? 'sent' : 'failed';
    }

    return 'no_chat';
}

// Статус заказа. Возвращает: sent, failed, skip, no_account, blocked, disabled, no_chat, error
function notify_order_status(PDO $pdo, int $userId, string $number, string $status, float $total, string $delivery, int $timeout = 6): string {
    $labels = ['new' => 'принят', 'confirmed' => 'подтверждён', 'shipped' => 'обновлён статус', 'done' => 'выполнен', 'cancelled' => 'отменён'];
    if (!isset($labels[$status])) return 'skip';
    if ($userId < 1) return 'no_account';

    try {
        $st = $pdo->prepare('SELECT tg_chat_id, email_login, is_blocked, notify_orders FROM users WHERE id = ?');
        $st->execute([$userId]);
        $u = $st->fetch();
    } catch (Throwable $e) {
        error_log('notify user: ' . $e->getMessage());
        return 'error';
    }
    if (!$u) return 'no_account';
    if ((int)$u['is_blocked'] === 1) return 'blocked';
    if ((int)$u['notify_orders'] !== 1) return 'disabled';

    $shop = notify_setting($pdo, 'company') ?: 'Магазин';
    $pickup = $delivery === 'pickup';
    $n = '№' . $number;

    switch ($status) {
        case 'new':
            $text = "Заказ {$n} принят.\nК оплате при получении: " . notify_money($total)
                . ".\nМы свяжемся с вами, чтобы подтвердить " . ($pickup ? 'время выдачи' : 'доставку') . '.';
            break;
        case 'confirmed':
            $text = "Заказ {$n} подтверждён.\nК оплате при получении: " . notify_money($total) . '.';
            break;
        case 'shipped':
            $addr = notify_setting($pdo, 'address');
            $text = $pickup
                ? "Заказ {$n} готов к выдаче." . ($addr !== '' ? "\nАдрес магазина: {$addr}" : '')
                : "Заказ {$n} передан в доставку.";
            break;
        case 'done':
            $text = "Заказ {$n} выполнен. Спасибо, что выбрали нас!\nЕсли вам понравилось, оставьте отзыв на странице товара.";
            break;
        default:
            $text = "Заказ {$n} отменён.\nЕсли это произошло по ошибке, свяжитесь с нами.";
    }

    $text = $shop . "\n\n" . $text . "\n\nОтключить такие сообщения можно в личном кабинете, раздел «Данные».";
    $origin = site_origin();

    return notify_deliver($u, "Заказ {$n}: " . $labels[$status], $text, $origin ? $origin . '/account' : '', 'Мои заказы', $timeout);
}

// Из заказа убрали позиции: просим покупателя подтвердить заказ или отменить его.
// Возвращает: sent, failed, no_account, blocked, no_chat, error
function notify_order_changed(PDO $pdo, int $userId, string $number, array $removed, array $kept, float $oldTotal, float $newTotal, string $reason, string $promoCode = '', float $discount = 0.0, int $timeout = 8): string {
    if ($userId < 1) return 'no_account';

    try {
        $st = $pdo->prepare('SELECT tg_chat_id, email_login, is_blocked FROM users WHERE id = ?');
        $st->execute([$userId]);
        $u = $st->fetch();
    } catch (Throwable $e) {
        error_log('notify changed: ' . $e->getMessage());
        return 'error';
    }
    if (!$u) return 'no_account';
    if ((int)$u['is_blocked'] === 1) return 'blocked';

    $line = function (array $it, bool $mark = false) use ($promoCode) {
        $s = '• ' . $it['name'] . ' × ' . (int)$it['qty'] . ' — ' . notify_money((float)$it['price'] * (int)$it['qty']);
        if ($mark && $promoCode !== '' && !empty($it['promo'])) $s .= ' (на товар действует промокод)';
        return $s;
    };
    $plain = function ($it) use ($line) { return $line($it); };
    $marked = function ($it) use ($line) { return $line($it, true); };

    $text = (notify_setting($pdo, 'company') ?: 'Магазин') . "\n\nЗаказ №{$number}: изменился состав.\n\n"
        . 'Убрано из заказа (' . $reason . "):\n" . implode("\n", array_map($plain, $removed))
        . "\n\nОстальные позиции есть и остаются в заказе:\n" . implode("\n", array_map($marked, $kept));

    if ($promoCode !== '' && $discount > 0) {
        $text .= "\nСкидка по промокоду {$promoCode}: −" . notify_money($discount);
    }

    $text .= "\n\nСумма заказа: было " . notify_money($oldTotal) . ', стало ' . notify_money($newTotal) . '.'
        . "\n\nОткройте заказ и подтвердите его с новым составом или отмените.";

    $origin = site_origin();
    $url = $origin ? $origin . '/account?tab=orders&order=' . rawurlencode($number) : '';

    return notify_deliver($u, "Заказ №{$number}: изменился состав", $text, $url, 'Подтвердить или отменить', $timeout);
}

// Товар из избранного снова в наличии: сообщаем тем, у кого он в избранном.
// Возвращает число отправленных сообщений.
function notify_back_in_stock(PDO $pdo, string $kind, int $id, int $budget = 12): int {
    $tables = ['plant' => 'products', 'planter' => 'planters', 'care' => 'fertilizers'];
    $paths = ['plant' => 'plant', 'planter' => 'planter', 'care' => 'fertilizer'];
    if (!isset($tables[$kind]) || $id < 1) return 0;

    try {
        $st = $pdo->prepare("SELECT name, price, stock, is_active FROM `{$tables[$kind]}` WHERE id = ?");
        $st->execute([$id]);
        $it = $st->fetch();
        if (!$it || !(int)$it['is_active'] || $it['stock'] === null || (int)$it['stock'] < 1) return 0;

        $st = $pdo->prepare(
            'SELECT u.id, u.tg_chat_id, u.email_login FROM favorites f JOIN users u ON u.id = f.user_id
             WHERE f.kind = ? AND f.item_id = ? AND u.is_blocked = 0 AND u.notify_stock = 1
               AND (u.tg_chat_id IS NOT NULL OR u.email_login IS NOT NULL)
             LIMIT 300'
        );
        $st->execute([$kind, $id]);
        $users = $st->fetchAll();
    } catch (Throwable $e) {
        error_log('back_in_stock: ' . $e->getMessage());
        return 0;
    }
    if (!$users) return 0;

    $origin = site_origin();
    $url = $origin ? "{$origin}/{$paths[$kind]}/{$id}" : '';
    $text = (notify_setting($pdo, 'company') ?: 'Магазин')
        . "\n\nТовар из вашего избранного снова в наличии:\n" . $it['name'] . "\nЦена: " . notify_money($it['price'])
        . "\n\nОтключить такие сообщения можно в личном кабинете, раздел «Данные».";

    $sent = 0;
    $started = microtime(true);
    foreach ($users as $u) {
        if (microtime(true) - $started > $budget) break;

        // Не чаще одного сообщения об одном товаре одному человеку в 6 часов
        $key = (int)$u['id'] . '-' . $kind . '-' . $id;
        if (rate_count($pdo, 'stk', $key, 6 * 3600) > 0) continue;

        if (notify_deliver($u, 'Товар снова в наличии', $text, $url, 'Открыть товар', 5) === 'sent') {
            rate_add($pdo, 'stk', $key);
            $sent++;
        }
        usleep(50000);
    }
    return $sent;
}