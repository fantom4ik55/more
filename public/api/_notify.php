<?php
// Уведомления покупателям в Telegram о статусе заказа.
// Получают их только те, кто оформил заказ, будучи вошедшим в личный кабинет (вход идёт через бота).
require_once __DIR__ . '/_telegram.php';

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

// Возвращает: 'sent' — отправлено, 'none' — уведомление не положено, 'failed' — отправить не удалось
function notify_order_status(PDO $pdo, int $userId, string $number, string $status, float $total, string $delivery, int $timeout = 6): string {
    if ($userId < 1 || !in_array($status, ['new', 'confirmed', 'shipped', 'done', 'cancelled'], true)) return 'none';

    try {
        $st = $pdo->prepare('SELECT tg_chat_id, is_blocked, notify_orders FROM users WHERE id = ?');
        $st->execute([$userId]);
        $u = $st->fetch();
    } catch (Throwable $e) {
        error_log('notify user: ' . $e->getMessage());
        return 'none';
    }
    if (!$u || (int)$u['is_blocked'] === 1 || (int)$u['notify_orders'] !== 1 || empty($u['tg_chat_id'])) return 'none';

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

    $params = ['chat_id' => (int)$u['tg_chat_id'], 'text' => $text, 'disable_web_page_preview' => true];
    $origin = site_origin();
    if ($origin) {
        $params['reply_markup'] = ['inline_keyboard' => [[['text' => 'Мои заказы', 'url' => $origin . '/account']]]];
    }

    $r = tg_call('sendMessage', $params, $timeout);
    return !empty($r['ok']) ? 'sent' : 'failed';
}