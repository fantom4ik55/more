<?php
require __DIR__ . '/../_lib.php';
require_admin();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$action = (string)($_GET['action'] ?? '');
$pdo = db();

// Повышает «эпоху» входа: все остальные устройства теряют доступ
function rotate(PDO $pdo, ?string $newHash): int {
    if ($newHash !== null) {
        $pdo->prepare(
            'INSERT INTO admin_auth (id, pass_hash, epoch) VALUES (1, ?, 1)
             ON DUPLICATE KEY UPDATE pass_hash = VALUES(pass_hash), epoch = epoch + 1'
        )->execute([$newHash]);
    } else {
        $pdo->exec(
            "INSERT INTO admin_auth (id, pass_hash, epoch) VALUES (1, '', 1)
             ON DUPLICATE KEY UPDATE epoch = epoch + 1"
        );
    }
    return (int)$pdo->query('SELECT epoch FROM admin_auth WHERE id = 1')->fetchColumn();
}

// Текущее устройство остаётся в системе, но получает новую сессию
function renew_session(int $epoch): string {
    session_regenerate_id(true);
    $_SESSION['admin'] = true;
    $_SESSION['epoch'] = $epoch;
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}

try {
    if ($action === 'logout_all') {
        json_out(200, ['ok' => true, 'csrf' => renew_session(rotate($pdo, null))]);
    }

    if ($action === 'change') {
        $ip = client_ip();

        // Тот же лимит неудачных попыток, что и при входе
        $pdo->exec('DELETE FROM login_attempts WHERE created_at < (NOW() - INTERVAL 1 DAY)');
        $st = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND created_at > (NOW() - INTERVAL 15 MINUTE)');
        $st->execute([$ip]);
        if ((int)$st->fetchColumn() >= 8) {
            json_out(429, ['ok' => false, 'error' => 'Слишком много попыток. Попробуйте через 15 минут.']);
        }

        $in = read_json();
        $cur = (string)($in['current'] ?? '');
        $new = (string)($in['new'] ?? '');
        $rep = (string)($in['repeat'] ?? '');

        if (!password_verify($cur, admin_hash())) {
            $pdo->prepare('INSERT INTO login_attempts (ip) VALUES (?)')->execute([$ip]);
            usleep(700000);
            json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => ['current' => 'Неверный текущий пароль']]);
        }

        $login = (string)(cfg()['admin']['login'] ?? '');
        $f = [];
        if (mb_strlen($new) < 12) $f['new'] = 'Не короче 12 символов';
        elseif (mb_strlen($new) > 200) $f['new'] = 'Не длиннее 200 символов';
        elseif (!preg_match('/\p{L}/u', $new) || !preg_match('/\d/', $new)) $f['new'] = 'Добавьте буквы и цифры';
        elseif ($login !== '' && hash_equals($login, $new)) $f['new'] = 'Пароль не должен совпадать с логином';
        elseif (hash_equals($cur, $new)) $f['new'] = 'Новый пароль должен отличаться от текущего';
        if ($new !== $rep) $f['repeat'] = 'Пароли не совпадают';
        if ($f) json_out(422, ['ok' => false, 'error' => 'Проверьте поля формы', 'fields' => $f]);

        $epoch = rotate($pdo, password_hash($new, PASSWORD_DEFAULT));
        json_out(200, ['ok' => true, 'csrf' => renew_session($epoch)]);
    }

    json_out(404, ['ok' => false, 'error' => 'Неизвестное действие']);
} catch (Throwable $e) {
    error_log('password: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что в базе создана таблица admin_auth (шаг 7.9).']);
}