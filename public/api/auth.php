<?php
require __DIR__ . '/_lib.php';
start_session();

$action = $_GET['action'] ?? 'me';
$method = $_SERVER['REQUEST_METHOD'];

if ($action === 'me' && $method === 'GET') {
    $isAdmin = admin_session_valid();
    json_out(200, ['ok' => true, 'admin' => $isAdmin, 'csrf' => $isAdmin ? (string)($_SESSION['csrf'] ?? '') : '']);
}

if ($action === 'logout' && $method === 'POST') {
    require_admin();
    $_SESSION = [];
    $p = session_get_cookie_params();
    setcookie(session_name(), '', time() - 3600, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    session_destroy();
    json_out(200, ['ok' => true]);
}

if ($action === 'login' && $method === 'POST') {
    $admin = cfg()['admin'] ?? null;
    $hash = admin_hash();
    if (!$admin || empty($admin['login']) || $hash === '') {
        json_out(500, ['ok' => false, 'error' => 'Вход в админку не настроен на сервере']);
    }

    $pdo = db();
    $ip = client_ip();

    // Защита от подбора пароля: не больше 8 неудачных попыток за 15 минут с одного адреса
    $pdo->exec('DELETE FROM login_attempts WHERE created_at < (NOW() - INTERVAL 1 DAY)');
    $st = $pdo->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND created_at > (NOW() - INTERVAL 15 MINUTE)');
    $st->execute([$ip]);
    if ((int)$st->fetchColumn() >= 8) {
        json_out(429, ['ok' => false, 'error' => 'Слишком много попыток. Попробуйте через 15 минут.']);
    }

    $in = read_json();
    $login = (string)($in['login'] ?? '');
    $pass = (string)($in['password'] ?? '');

    $okLogin = hash_equals((string)$admin['login'], $login);
    $okPass = password_verify($pass, $hash);

    if ($okLogin && $okPass) {
        $pdo->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([$ip]);
        session_regenerate_id(true);
        $_SESSION['admin'] = true;
        $_SESSION['epoch'] = admin_epoch();
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        json_out(200, ['ok' => true, 'csrf' => $_SESSION['csrf']]);
    }

    $pdo->prepare('INSERT INTO login_attempts (ip) VALUES (?)')->execute([$ip]);
    usleep(700000);
    json_out(401, ['ok' => false, 'error' => 'Неверный логин или пароль']);
}

json_out(404, ['ok' => false, 'error' => 'Неизвестное действие']);