<?php
require_once __DIR__ . '/../_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$u = require_user();
$pdo = db();
$action = (string)($_GET['action'] ?? 'save');

try {
    if ($action === 'delete') {
        user_erase($pdo, (int)$u['id']);
        user_cookie('', time() - 3600);
        json_out(200, ['ok' => true]);
    }

    if ($action !== 'save') json_out(404, ['ok' => false, 'error' => 'Неизвестное действие']);

    $in = read_json();
    $str = function ($v, int $max): string {
        $v = is_scalar($v) ? (string)$v : '';
        if (!mb_check_encoding($v, 'UTF-8')) return '';
        $v = (string)preg_replace('/[\x00-\x1F]+/', ' ', $v);
        return mb_substr(trim((string)preg_replace('/\s+/u', ' ', $v)), 0, $max);
    };
    // Переключатель: если поле не прислано, остаётся прежнее значение
    $flag = function (string $k, $current) use ($in): int {
        return array_key_exists($k, $in)
            ? (filter_var($in[$k], FILTER_VALIDATE_BOOLEAN) ? 1 : 0)
            : ((int)$current === 1 ? 1 : 0);
    };

    $name = $str($in['name'] ?? '', 60);
    $email = mb_strtolower($str($in['email'] ?? '', 120));
    $notifyOrders = $flag('notify_orders', $u['notify_orders'] ?? 1);
    $notifyStock = $flag('notify_stock', $u['notify_stock'] ?? 1);

    $errs = [];
    if ($name !== '' && ($e = v_name($name))) $errs['name'] = $e;
    if ($e = v_email($email)) $errs['email'] = $e;
    if ($errs) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $errs]);

    $pdo->prepare('UPDATE users SET name = ?, email = ?, notify_orders = ?, notify_stock = ? WHERE id = ?')
        ->execute([$name, $email, $notifyOrders, $notifyStock, (int)$u['id']]);

    // Подписка на рассылку в Telegram (чат совпадает с аккаунтом, вход шёл через бота)
    if (array_key_exists('news', $in) && !empty($u['tg_chat_id'])) {
        if (filter_var($in['news'], FILTER_VALIDATE_BOOLEAN)) {
            $first = trim((string)strtok($name !== '' ? $name : (string)$u['name'], ' '));
            $pdo->prepare(
                'INSERT INTO subscribers (chat_id, username, first_name, is_active) VALUES (?, ?, ?, 1)
                 ON DUPLICATE KEY UPDATE username = VALUES(username), first_name = VALUES(first_name), is_active = 1'
            )->execute([(int)$u['tg_chat_id'], (string)$u['tg_username'], mb_substr($first, 0, 120)]);
        } else {
            $pdo->prepare('UPDATE subscribers SET is_active = 0 WHERE chat_id = ?')->execute([(int)$u['tg_chat_id']]);
        }
    }

    $st = $pdo->prepare('SELECT * FROM users WHERE id = ?');
    $st->execute([(int)$u['id']]);
    json_out(200, ['ok' => true, 'user' => user_full($pdo, $st->fetch())]);
} catch (Throwable $e) {
    error_log('profile: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что выполнен SQL из шага 14.1.']);
}