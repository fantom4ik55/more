<?php
require __DIR__ . '/../_lib.php';
require_admin();

$LIMITS = ['company' => 120, 'reg_no' => 60, 'phone' => 30, 'email' => 120, 'address' => 200, 'hours' => 80];
$pdo = db();

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $out = array_fill_keys(array_keys($LIMITS), '');
        foreach ($pdo->query('SELECT k, v FROM settings') as $r) {
            if (isset($out[$r['k']])) $out[$r['k']] = (string)$r['v'];
        }
        json_out(200, ['ok' => true, 'settings' => $out]);
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
    }

    $in = read_json();
    $clean = [];
    $errors = [];

    foreach ($LIMITS as $k => $max) {
        if (!array_key_exists($k, $in)) continue;

        $v = is_scalar($in[$k]) ? (string)$in[$k] : '';
        if (!mb_check_encoding($v, 'UTF-8')) { $errors[$k] = 'Некорректные символы'; continue; }
        $v = trim((string)preg_replace('/[\x00-\x1F]+/', ' ', $v));

        if (mb_strlen($v) > $max) { $errors[$k] = "Не длиннее {$max} символов"; continue; }
        if ($k === 'phone' && $v !== '' && phone_normalize($v) === null) {
            $errors[$k] = 'Проверьте номер. Нужен код страны, например +371 20 123 456';
            continue;
        }
        if ($k === 'email' && $v !== '' && !filter_var($v, FILTER_VALIDATE_EMAIL)) {
            $errors[$k] = 'Проверьте e-mail';
            continue;
        }
        $clean[$k] = $v;
    }

    if ($errors) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $errors]);

    $st = $pdo->prepare('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)');
    foreach ($clean as $k => $v) $st->execute([$k, $v]);

    json_out(200, ['ok' => true, 'settings' => $clean]);
} catch (Throwable $e) {
    error_log('settings: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера']);
}