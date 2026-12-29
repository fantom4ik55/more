<?php
// Личный кабинет покупателей: сессии и вход через Telegram.
require_once __DIR__ . '/_lib.php';

const USER_COOKIE = 'gu';
const USER_SESSION_DAYS = 30;

function is_https_request(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function user_cookie(string $value, int $expires): void {
    setcookie(USER_COOKIE, $value, [
        'expires' => $expires,
        'path' => '/',
        'secure' => is_https_request(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function user_public(array $u): array {
    return [
        'id' => (int)$u['id'],
        'phone' => (string)$u['phone'],
        'name' => (string)$u['name'],
        'email' => (string)$u['email'],
        'tg_username' => (string)$u['tg_username'],
        'email_login' => (string)($u['email_login'] ?? ''),
        'has_tg' => !empty($u['tg_chat_id']),
        'notify_orders' => !isset($u['notify_orders']) || (int)$u['notify_orders'] === 1,
        'notify_stock' => !isset($u['notify_stock']) || (int)$u['notify_stock'] === 1,
        'subscribed' => (int)($u['subscribed'] ?? 0) === 1,
        'created_at' => (string)$u['created_at'],
    ];
}

// То же, но с признаком подписки на рассылку (для строк, выбранных прямо из таблицы users)
function user_full(PDO $pdo, array $u): array {
    $sub = 0;
    if (!empty($u['tg_chat_id'])) {
        $st = $pdo->prepare('SELECT COALESCE(MAX(is_active), 0) FROM subscribers WHERE chat_id = ?');
        $st->execute([(int)$u['tg_chat_id']]);
        $sub = (int)$st->fetchColumn();
    }
    return user_public($u + ['subscribed' => $sub]);
}

// Текущий вошедший покупатель или null (заблокированный считается вышедшим)
function current_user(): ?array {
    static $cache = false;
    if ($cache !== false) return $cache;
    $cache = null;

    $t = (string)($_COOKIE[USER_COOKIE] ?? '');
    if (!preg_match('/^[a-f0-9]{64}$/', $t)) return null;

    $pdo = db_or_null();
    if (!$pdo) return null;

    try {
        $st = $pdo->prepare(
            'SELECT u.*, s.id AS sid, s.csrf,
                    (s.last_seen < (NOW() - INTERVAL 1 HOUR)) AS stale,
                    (SELECT COALESCE(MAX(sb.is_active), 0) FROM subscribers sb WHERE sb.chat_id = u.tg_chat_id) AS subscribed
             FROM user_sessions s JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = ? AND s.expires_at > NOW() AND u.is_blocked = 0'
        );
        $st->execute([hash('sha256', $t)]);
        $r = $st->fetch();
        if (!$r) return null;

        if ((int)$r['stale']) {
            $pdo->prepare('UPDATE user_sessions SET last_seen = NOW() WHERE id = ?')->execute([(int)$r['sid']]);
        }
        $cache = $r;
    } catch (Throwable $e) {
        error_log('current_user: ' . $e->getMessage());
    }
    return $cache;
}

function require_user(bool $csrf = true): array {
    $u = current_user();
    if (!$u) json_out(401, ['ok' => false, 'error' => 'Нужен вход']);

    if ($csrf && !in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)) {
        $t = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if (!hash_equals((string)$u['csrf'], $t)) {
            json_out(403, ['ok' => false, 'error' => 'Сессия устарела. Обновите страницу.']);
        }
    }
    return $u;
}

// Создаёт сессию и ставит cookie. Возвращает CSRF-токен
function user_login(PDO $pdo, int $uid): string {
    $token = bin2hex(random_bytes(32));
    $csrf = bin2hex(random_bytes(32));

    $pdo->exec('DELETE FROM user_sessions WHERE expires_at < NOW()');
    $pdo->prepare(
        'INSERT INTO user_sessions (user_id, token_hash, csrf, created_at, expires_at, last_seen)
         VALUES (?, ?, ?, NOW(), NOW() + INTERVAL ' . USER_SESSION_DAYS . ' DAY, NOW())'
    )->execute([$uid, hash('sha256', $token), $csrf]);
    $pdo->prepare('UPDATE users SET last_login_at = NOW() WHERE id = ?')->execute([$uid]);

    user_cookie($token, time() + USER_SESSION_DAYS * 86400);
    return $csrf;
}

function user_logout(PDO $pdo): void {
    $t = (string)($_COOKIE[USER_COOKIE] ?? '');
    if (preg_match('/^[a-f0-9]{64}$/', $t)) {
        $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?')->execute([hash('sha256', $t)]);
    }
    user_cookie('', time() - 3600);
}

// Полное удаление аккаунта. Заказы остаются (для учёта), но без привязки к аккаунту
function user_erase(PDO $pdo, int $uid): void {
    $pdo->beginTransaction();
    try {
        foreach (['favorites', 'comments', 'user_sessions', 'login_requests'] as $t) {
            $pdo->prepare("DELETE FROM `{$t}` WHERE user_id = ?")->execute([$uid]);
        }
        $pdo->prepare('UPDATE orders SET user_id = NULL WHERE user_id = ?')->execute([$uid]);
        $pdo->prepare('DELETE FROM users WHERE id = ?')->execute([$uid]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

/* ───────── Вход через бота ───────── */

function lr_hash(string $token): string {
    return hash('sha256', $token);
}

function tg_clean_name(string $s): string {
    $s = (string)preg_replace('/[^\p{L}\p{M}\s.\'’-]+/u', '', $s);
    $s = trim((string)preg_replace('/\s+/u', ' ', $s));
    return mb_strlen($s) >= 2 ? mb_substr($s, 0, 60) : '';
}

// Человек открыл бота по ссылке «/start login_<токен>»
function account_bot_start(PDO $pdo, string $token, int $tgUserId): array {
    if (!preg_match('/^[a-f0-9]{32}$/', $token)) return ['ok' => false];

    $st = $pdo->prepare('SELECT id, code, status, tg_user_id FROM login_requests WHERE token_hash = ? AND expires_at > NOW()');
    $st->execute([lr_hash($token)]);
    $r = $st->fetch();
    if (!$r) return ['ok' => false];

    $same = $r['status'] === 'awaiting' && (int)$r['tg_user_id'] === $tgUserId;
    if ($r['status'] !== 'pending' && !$same) return ['ok' => false];

    $pdo->prepare("UPDATE login_requests SET status = 'awaiting', tg_user_id = ? WHERE id = ? AND status IN ('pending', 'awaiting')")
        ->execute([$tgUserId, (int)$r['id']]);
    return ['ok' => true, 'code' => (string)$r['code']];
}

// Человек поделился номером телефона
function account_bot_contact(PDO $pdo, array $from, array $contact): array {
    $tgId = (int)($from['id'] ?? 0);

    // Только собственный контакт: чужую карточку контакта принимать нельзя
    if ($tgId < 1 || (int)($contact['user_id'] ?? 0) !== $tgId) {
        return ['ok' => false, 'text' => 'Нужно отправить свой номер кнопкой «Поделиться номером», а не чужой контакт.'];
    }

    $st = $pdo->prepare("SELECT id, news FROM login_requests WHERE tg_user_id = ? AND status = 'awaiting' AND expires_at > NOW() ORDER BY id DESC LIMIT 1");
    $st->execute([$tgId]);
    $req = $st->fetch();
    if (!$req) {
        return ['ok' => false, 'text' => 'Сейчас нет активного входа. Откройте сайт и нажмите «Войти через Telegram».'];
    }
    $reqId = (int)$req['id'];
    $news = (int)$req['news'] === 1;

    $digits = (string)preg_replace('/\D+/', '', (string)($contact['phone_number'] ?? ''));
    $phone = phone_normalize('+' . $digits);
    if ($phone === null) return ['ok' => false, 'text' => 'Не удалось распознать номер телефона.'];

    $name = tg_clean_name(trim((string)($contact['first_name'] ?? '') . ' ' . (string)($contact['last_name'] ?? '')));
    $uname = substr((string)($from['username'] ?? ''), 0, 64);

    $pdo->prepare(
        'INSERT INTO users (phone, name, tg_chat_id, tg_username) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE tg_chat_id = VALUES(tg_chat_id), tg_username = VALUES(tg_username),
                                 name = IF(name = \'\', VALUES(name), name)'
    )->execute([$phone, $name, $tgId, $uname]);

    $st = $pdo->prepare('SELECT id, is_blocked FROM users WHERE phone = ?');
    $st->execute([$phone]);
    $u = $st->fetch();
    if (!$u) return ['ok' => false, 'text' => 'Не удалось создать аккаунт. Попробуйте ещё раз.'];

    if ((int)$u['is_blocked']) {
        $pdo->prepare("UPDATE login_requests SET status = 'denied' WHERE id = ?")->execute([$reqId]);
        return ['ok' => false, 'text' => 'Вход для этого номера недоступен. Свяжитесь с магазином.'];
    }

    $pdo->prepare("UPDATE login_requests SET status = 'approved', user_id = ? WHERE id = ? AND status = 'awaiting'")
        ->execute([(int)$u['id'], $reqId]);

    $text = 'Готово! Вернитесь на сайт: вход выполнится автоматически.';

    // Человек сам поставил галочку «Новости и скидки» на странице входа
    if ($news) {
        $pdo->prepare(
            'INSERT INTO subscribers (chat_id, username, first_name, is_active) VALUES (?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE username = VALUES(username), first_name = VALUES(first_name), is_active = 1'
        )->execute([$tgId, $uname, mb_substr((string)($from['first_name'] ?? ''), 0, 120)]);
        $text .= "\n\nВы подписаны на новости и скидки магазина. Отписаться можно командой /stop или в личном кабинете.";
    }

    return ['ok' => true, 'text' => $text];
}