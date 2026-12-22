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

    $name = $str($in['name'] ?? '', 60);
    $email = mb_strtolower($str($in['email'] ?? '', 120));
    $notify = array_key_exists('notify_orders', $in)
        ? (filter_var($in['notify_orders'], FILTER_VALIDATE_BOOLEAN) ? 1 : 0)
        : ((int)($u['notify_orders'] ?? 1) === 1 ? 1 : 0);

    $errs = [];
    if ($name !== '' && ($e = v_name($name))) $errs['name'] = $e;
    if ($e = v_email($email)) $errs['email'] = $e;
    if ($errs) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $errs]);

    $pdo->prepare('UPDATE users SET name = ?, email = ?, notify_orders = ? WHERE id = ?')
        ->execute([$name, $email, $notify, (int)$u['id']]);

    $st = $pdo->prepare('SELECT * FROM users WHERE id = ?');
    $st->execute([(int)$u['id']]);
    json_out(200, ['ok' => true, 'user' => user_public($st->fetch())]);
} catch (Throwable $e) {
    error_log('profile: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}