<?php
// Общие функции API. Настройки берутся из config.php, который лежит только на сервере.

function cfg(): array {
    static $c = null;
    if ($c === null) {
        $f = __DIR__ . '/config.php';
        $c = is_file($f) ? (require $f) : [];
    }
    return $c;
}

function json_out(int $code, array $data): void {
    $flags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;
    if (defined('JSON_INVALID_UTF8_SUBSTITUTE')) $flags |= JSON_INVALID_UTF8_SUBSTITUTE;

    $json = json_encode($data, $flags);
    if ($json === false) {
        error_log('json_out: ' . json_last_error_msg());
        $json = '{"ok":false,"error":"Не удалось сформировать ответ сервера"}';
        $code = 500;
    }

    // Если до ответа в вывод попало предупреждение PHP или лишний пробел, убираем его
    while (ob_get_level() > 0) {
        ob_end_clean();
    }

    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo $json;
    exit;
}

function db_or_null(): ?PDO {
    static $pdo = false;
    if ($pdo !== false) return $pdo;

    $c = cfg()['db'] ?? null;
    if (!$c) return $pdo = null;

    try {
        $pdo = new PDO(
            "mysql:host={$c['host']};dbname={$c['name']};charset=utf8mb4",
            $c['user'],
            $c['pass'],
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]
        );
    } catch (Throwable $e) {
        error_log('DB connect: ' . $e->getMessage());
        $pdo = null;
    }
    return $pdo;
}

function db(): PDO {
    if (!(cfg()['db'] ?? null)) json_out(500, ['ok' => false, 'error' => 'База данных не настроена']);
    $pdo = db_or_null();
    if (!$pdo) json_out(500, ['ok' => false, 'error' => 'Нет связи с базой данных']);
    return $pdo;
}

function read_json(): array {
    $b = json_decode((string)file_get_contents('php://input'), true);
    return is_array($b) ? $b : [];
}

// function client_ip(): string {
//     return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
// }
function client_ip(): string {
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    $internal = $ip === '' || !filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
    if ($internal) {
        foreach (['HTTP_X_REAL_IP', 'HTTP_X_FORWARDED_FOR'] as $h) {
            $v = trim((string)strtok((string)($_SERVER[$h] ?? ''), ','));
            if ($v !== '' && filter_var($v, FILTER_VALIDATE_IP)) {
                $ip = $v;
                break;
            }
        }
    }
    return substr($ip, 0, 45);
}
// ── Сессия администратора ──

function start_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;

    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_maxlifetime', '28800');
    session_name('greenery_admin');
    session_set_cookie_params([
        'lifetime' => 28800,
        'path' => '/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function require_admin(bool $csrf = true): void {
    start_session();
        if (!admin_session_valid()) json_out(401, ['ok' => false, 'error' => 'Нужен вход']);

    if ($csrf && !in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)) {
        $t = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        if (!hash_equals((string)($_SESSION['csrf'] ?? ''), $t)) {
            json_out(403, ['ok' => false, 'error' => 'Сессия устарела. Обновите страницу.']);
        }
    }
}

// ── Описание разделов админки: какие поля можно менять и как их проверять ──

function schema(): array {
    $common = [
        'image' => ['path'],
        'is_active' => ['bool'],
        'sort_order' => ['int', ['min' => -100000, 'max' => 100000]],
    ];

    // Для товаров, кашпо и удобрений: описание, характеристики и дополнительные фото
    $extra = [
        'description' => ['text', ['max' => 2000]],
        'specs' => ['text', ['max' => 2000]],
        'gallery' => ['gallery'],
        'reservable' => ['bool'],
        'promo_ok' => ['bool'],
        'is_new' => ['bool'],
        'stock' => ['int_null', ['min' => 0, 'max' => 100000]],
    ];

    return [
        'products' => ['table' => 'products', 'fields' => [
            'name' => ['str', ['max' => 160, 'required' => true]],
            'latin' => ['str', ['max' => 160]],
            'category' => ['str', ['max' => 80]],
            'price' => ['money', ['required' => true]],
            'old_price' => ['money_null'],
            'badge' => ['str', ['max' => 40]],
            'variant' => ['int', ['min' => 0, 'max' => 3]],
            'tone' => ['color'],
            'color' => ['color'],
        ] + $extra + $common],

        'planters' => ['table' => 'planters', 'fields' => [
            'name' => ['str', ['max' => 160, 'required' => true]],
            'material' => ['str', ['max' => 120]],
            'size' => ['str', ['max' => 40]],
            'price' => ['money', ['required' => true]],
            'tone' => ['color'],
            'color' => ['color'],
            'variant' => ['int', ['min' => 0, 'max' => 3]],
        ] + $extra + $common],

        'fertilizers' => ['table' => 'fertilizers', 'fields' => [
            'name' => ['str', ['max' => 160, 'required' => true]],
            'note' => ['str', ['max' => 255]],
            'volume' => ['str', ['max' => 40]],
            'price' => ['money', ['required' => true]],
            'tone' => ['color'],
            'color' => ['color'],
        ] + $extra + $common],

        'banners' => ['table' => 'banners', 'fields' => [
            'eyebrow' => ['str', ['max' => 80]],
            'title' => ['str', ['max' => 160, 'required' => true]],
            'em' => ['str', ['max' => 160]],
            'body' => ['text', ['max' => 600]],
            'button' => ['str', ['max' => 60]],
            'href' => ['href'],
            'variant' => ['int', ['min' => 0, 'max' => 3]],
            'color' => ['color'],
            'bg' => ['css'],
        ] + $common],
    ];
}
// Проверяет данные формы. Возвращает [чистые_данные, ошибки_по_полям]
function validate_fields(array $spec, array $in, bool $partial): array {
    $out = [];
    $err = [];

    foreach ($spec as $name => $def) {
        $type = $def[0];
        $o = $def[1] ?? [];
        $required = !empty($o['required']);

        if (!array_key_exists($name, $in)) {
            if (!$partial && $required) $err[$name] = 'Обязательное поле';
            continue;
        }

        $v = $in[$name];

        switch ($type) {
            case 'str':
            case 'text':
            case 'css':
            case 'href':
                $s = is_scalar($v) ? (string)$v : '';
                if (!mb_check_encoding($s, 'UTF-8')) { $err[$name] = 'Некорректные символы'; break; }
                $s = $type === 'text'
                    ? preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]+/', '', $s)
                    : preg_replace('/[\x00-\x1F]+/', ' ', $s);
                $s = trim((string)$s);
                $max = $o['max'] ?? 255;
                if ($required && $s === '') { $err[$name] = 'Обязательное поле'; break; }
                if (mb_strlen($s) > $max) { $err[$name] = "Не длиннее {$max} символов"; break; }
                if ($type === 'css' && !preg_match('/^[#a-zA-Z0-9 ,.%()\-]*$/', $s)) {
                    $err[$name] = 'Недопустимые символы'; break;
                }
                if ($type === 'href' && $s !== '' && !preg_match('/^(#[A-Za-z0-9_-]+|\/[A-Za-z0-9_\/.-]*(\?[A-Za-z0-9_=&%.-]*)?)$/', $s)) {
                    $err[$name] = 'Ссылка вида #plants или /cart'; break;
                }
                $out[$name] = $s;
                break;

            case 'money':
            case 'money_null':
                if ($type === 'money_null' && ($v === null || $v === '')) { $out[$name] = null; break; }
                $n = is_string($v) ? str_replace(',', '.', trim($v)) : $v;
                                if (!is_numeric($n) || $n < 0 || $n > 10000000) { $err[$name] = 'Укажите сумму от 0 до 10 000 000'; break; }
                $out[$name] = round((float)$n, 2);
                break;

            case 'int':
                if (!is_numeric($v) || (float)$v != floor((float)$v)) { $err[$name] = 'Нужно целое число'; break; }
                $n = (int)$v;
                $min = $o['min'] ?? -1000000;
                $max = $o['max'] ?? 1000000;
                if ($n < $min || $n > $max) { $err[$name] = "От {$min} до {$max}"; break; }
                $out[$name] = $n;
                break;
                         case 'int_null':
                if ($v === null || $v === '') { $out[$name] = null; break; }
                if (!is_numeric($v) || (float)$v != floor((float)$v)) { $err[$name] = 'Нужно целое число или пусто'; break; }
                $n = (int)$v;
                $min = $o['min'] ?? 0;
                $max = $o['max'] ?? 100000;
                if ($n < $min || $n > $max) { $err[$name] = "От {$min} до {$max}"; break; }
                $out[$name] = $n;
                break;       
            case 'bool':
                $out[$name] = filter_var($v, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE) ? 1 : 0;
                break;

            case 'color':
                if (!is_string($v) || !preg_match('/^#[0-9A-Fa-f]{6}$/', $v)) { $err[$name] = 'Цвет вида #4F7A5E'; break; }
                $out[$name] = strtoupper($v);
                break;
                        case 'gallery':
                if (!is_array($v)) { $err[$name] = 'Некорректный список фото'; break; }
                $paths = [];
                foreach ($v as $p) {
                    if (!is_string($p) || !preg_match('/^\/uploads\/[A-Za-z0-9._-]+$/', $p)) {
                        $err[$name] = 'Некорректный путь к картинке';
                        break 2;
                    }
                    if (!in_array($p, $paths, true)) $paths[] = $p;
                }
                if (count($paths) > 8) { $err[$name] = 'Не больше 8 дополнительных фото'; break; }
                $out[$name] = json_encode($paths, JSON_UNESCAPED_SLASHES);
                break;    
            case 'path':
                $s = is_string($v) ? trim($v) : '';
                if ($s !== '' && !preg_match('/^\/uploads\/[A-Za-z0-9._-]+$/', $s)) { $err[$name] = 'Некорректный путь к картинке'; break; }
                $out[$name] = $s;
                break;
        }
    }

    return [$out, $err];
}

// Приводит строку из базы к типам для JSON
function cast_item(array $row, array $spec): array {
    $r = ['id' => (int)$row['id']];

    foreach ($spec as $name => $def) {
        $v = $row[$name] ?? null;
        switch ($def[0]) {
            case 'int':
                $r[$name] = (int)$v;
                break;
            case 'bool':
                $r[$name] = (bool)(int)$v;
                break;
            case 'money':
                $r[$name] = (float)$v;
                break;
            case 'money_null':
                $r[$name] = $v === null ? null : (float)$v;
                break;
            case 'int_null':
                $r[$name] = $v === null ? null : (int)$v;
                break;    
            case 'gallery':
                $j = json_decode((string)$v, true);
                $r[$name] = is_array($j) ? array_values($j) : [];
                break;
            default:
                $r[$name] = (string)($v ?? '');
        }
    }

    $r['created_at'] = (string)($row['created_at'] ?? '');
    return $r;
}

// ── Проверка полей форм (одни правила для сайта и админки) ──

function phone_rules(): array {
    // код страны => [минимум, максимум цифр после кода]
    // Те же правила записаны в src/lib/phone.js (RULES): меняйте в обоих местах.
    return [
        '371' => [8, 8],
        '370' => [8, 8],
        '372' => [7, 8],
        '380' => [9, 9],
        '375' => [9, 9],
        '48' => [9, 9],
        '7' => [10, 10],
    ];
}

// Возвращает номер вида «+37120123456» или null, если он неверный
function phone_normalize(string $raw): ?string {
    $raw = trim($raw);
    if ($raw === '' || mb_strlen($raw) > 30 || !preg_match('/^[+\d\s()\-.]+$/', $raw)) return null;

    $plus = $raw[0] === '+';
    $d = (string)preg_replace('/\D+/', '', $raw);
    if (!$plus && strncmp($d, '00', 2) === 0) {
        $d = substr($d, 2);
    } elseif (!$plus && strlen($d) === 11 && $d[0] === '8') {
        $d = '7' . substr($d, 1);
    }
    if ($d === '' || strlen($d) > 15) return null;

    $rules = phone_rules();
    foreach ([3, 2, 1] as $n) {
        $code = substr($d, 0, $n);
        if (strlen($code) === $n && isset($rules[$code])) {
            $len = strlen($d) - $n;
            return ($len >= $rules[$code][0] && $len <= $rules[$code][1]) ? '+' . $d : null;
        }
    }
    return strlen($d) >= 9 ? '+' . $d : null;
}

// Функции ниже возвращают текст ошибки или null, если всё в порядке
function v_name(string $s): ?string {
    if (mb_strlen($s) < 2) return 'Укажите имя';
    if (mb_strlen($s) > 60 || !preg_match('/^[\p{L}\p{M}][\p{L}\p{M}\s.\'’-]*$/u', $s)) {
        return 'Только буквы, пробел и дефис';
    }
    return null;
}

function v_email(string $s): ?string {
    if ($s === '') return null;
    if (mb_strlen($s) > 120 || !filter_var($s, FILTER_VALIDATE_EMAIL)) return 'Проверьте e-mail';
    return null;
}

function v_address(string $s): ?string {
    if (mb_strlen($s) < 5) return 'Укажите адрес доставки';
    if (!preg_match('/\p{L}/u', $s) || !preg_match('/\d/', $s)) return 'Укажите улицу и номер дома';
    return null;
}
function page_slugs(): array {
    return ['privacy', 'delivery', 'warranty', 'care'];
}

// ── Пароль администратора, сессии, папка картинок ──

function admin_row(): ?array {
    $pdo = db_or_null();
    if (!$pdo) return null;
    try {
        $r = $pdo->query('SELECT pass_hash, epoch FROM admin_auth WHERE id = 1')->fetch();
        return $r ?: null;
    } catch (Throwable $e) {
        return null; // таблицы admin_auth ещё нет
    }
}

// «Эпоха» входа: когда она растёт, все старые сессии перестают действовать
function admin_epoch(): int {
    $r = admin_row();
    return $r ? (int)$r['epoch'] : 0;
}

function admin_hash(): string {
    $r = admin_row();
    if ($r && (string)$r['pass_hash'] !== '') return (string)$r['pass_hash'];
    return (string)(cfg()['admin']['hash'] ?? '');
}

function admin_session_valid(): bool {
    return !empty($_SESSION['admin']) && (int)($_SESSION['epoch'] ?? 0) === admin_epoch();
}

function uploads_dir(): string {
    return dirname(__DIR__) . '/uploads';
}

// Папка с картинками: пустой index.html (чтобы не показывался список файлов)
// и запрет выполнения скриптов
function uploads_guard(string $dir): void {
    if (!is_dir($dir)) return;

    if (!is_file($dir . '/index.html')) @file_put_contents($dir . '/index.html', '');

    if (!is_file($dir . '/.htaccess')) {
        $ht = <<<'HT'
# Здесь лежат только картинки: скрипты не выполняем
<FilesMatch "\.(php[0-9]?|phtml|phar|pl|py|cgi)$">
  <IfModule mod_authz_core.c>
    Require all denied
  </IfModule>
  <IfModule !mod_authz_core.c>
    Order allow,deny
    Deny from all
  </IfModule>
</FilesMatch>

HT;
        @file_put_contents($dir . '/.htaccess', $ht);
    }
}

// ── Защита от спама ──

function antispam_limits(): array {
    $d = [
        'order_ip_hour' => 6,         // заказов с одного адреса за час
        'order_ip_day' => 20,         // заказов с одного адреса за сутки
        'order_phone_hour' => 4,      // заказов на один номер за час
        'burst_ip_10min' => 40,       // любых обращений к форме заказа или брони за 10 минут
        'min_fill_seconds' => 3,      // быстрее форму заполнить нельзя
        'dup_minutes' => 10,          // одинаковый заказ раньше этого срока отклоняется (0 = выключено)
        'reserve_ip_hour' => 5,       // броней с одного адреса за час
        'reserve_phone_active' => 2,  // активных броней на один номер
        'reserve_repeat_hours' => 3,  // повторная бронь того же товара тем же номером (0 = выключено)
    ];
    $o = cfg()['antispam'] ?? [];
    foreach ($d as $k => $v) {
        if (isset($o[$k]) && is_int($o[$k]) && $o[$k] >= 0) $d[$k] = $o[$k];
    }
    return $d;
}

function rate_add(PDO $pdo, string $bucket, string $key): void {
    try {
        $pdo->prepare('INSERT INTO rate_hits (bucket, k, created_at) VALUES (?, ?, NOW())')
            ->execute([$bucket, substr($key, 0, 64)]);
        if (random_int(1, 60) === 1) {
            $pdo->exec('DELETE FROM rate_hits WHERE created_at < (NOW() - INTERVAL 8 DAY)');
        }
    } catch (Throwable $e) {
        error_log('rate_add: ' . $e->getMessage());
    }
}

function rate_count(PDO $pdo, string $bucket, string $key, int $seconds): int {
    try {
        $st = $pdo->prepare(
            'SELECT COUNT(*) FROM rate_hits WHERE bucket = ? AND k = ? AND created_at > (NOW() - INTERVAL ' . (int)$seconds . ' SECOND)'
        );
        $st->execute([$bucket, substr($key, 0, 64)]);
        return (int)$st->fetchColumn();
    } catch (Throwable $e) {
        error_log('rate_count: ' . $e->getMessage());
        return 0; // если защита дала сбой, лучше пропустить покупателя
    }
}

// Токен формы: время выдачи + случайность + подпись. Подделать его без секретов сервера нельзя
function antispam_secret(): string {
    $c = cfg();
    return hash('sha256', json_encode($c['db'] ?? []) . '|' . (string)($c['telegram']['token'] ?? '') . '|form');
}

function form_token_make(): string {
    $p = time() . '.' . bin2hex(random_bytes(6));
    return $p . '.' . substr(hash_hmac('sha256', $p, antispam_secret()), 0, 32);
}

// null: всё в порядке. Иначе причина: missing | bad | fast | old | used
function form_token_check($token, PDO $pdo): ?string {
    if (!is_string($token) || $token === '') return 'missing';

    $p = explode('.', $token);
    if (count($p) !== 3 || !ctype_digit($p[0]) || !preg_match('/^[a-f0-9]{12}$/', $p[1])) return 'bad';

    $sign = substr(hash_hmac('sha256', $p[0] . '.' . $p[1], antispam_secret()), 0, 32);
    if (!hash_equals($sign, $p[2])) return 'bad';

    $age = time() - (int)$p[0];
    if ($age < antispam_limits()['min_fill_seconds']) return 'fast';
    if ($age > 86400) return 'old';
    if (rate_count($pdo, 'tok', $p[1], 8 * 86400) > 0) return 'used';
    return null;
}

// Токен можно использовать один раз: «сжигаем» его после успешной отправки
function form_token_burn(PDO $pdo, string $token): void {
    $p = explode('.', $token);
    if (isset($p[1]) && preg_match('/^[a-f0-9]{12}$/', $p[1])) rate_add($pdo, 'tok', $p[1]);
}

function form_token_error(string $reason): array {
    $msg = [
        'fast' => 'Слишком быстро. Подождите пару секунд и нажмите кнопку ещё раз.',
        'old' => 'Форма устарела. Нажмите кнопку ещё раз.',
        'used' => 'Форма уже отправлена. Если это другая заявка, нажмите кнопку ещё раз.',
    ];
    return [
        'ok' => false,
        'code' => 'form_token',
        'error' => $msg[$reason] ?? 'Страница устарела. Обновите её (Ctrl+F5) и повторите.',
    ];
}

// ── Капча Cloudflare Turnstile (если ключи не заданы в config.php, проверка отключена) ──

function captcha_enabled(): bool {
    $t = cfg()['turnstile'] ?? [];
    return !empty($t['site_key']) && !empty($t['secret']);
}

// Возвращает текст ошибки или null, если проверка пройдена (или отключена)
function captcha_verify($token): ?string {
    if (!captcha_enabled()) return null;

    $token = is_string($token) ? trim($token) : '';
    if ($token === '' || strlen($token) > 2048) {
        return 'Подтвердите, что вы не робот. Если проверка не появилась, подождите секунду.';
    }
    if (!function_exists('curl_init')) return null;

    $ch = curl_init('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'secret' => (string)cfg()['turnstile']['secret'],
            'response' => $token,
            'remoteip' => client_ip(),
        ]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_TIMEOUT => 8,
    ]);
    $raw = curl_exec($ch);
    $err = curl_error($ch);
    curl_close($ch);

    if ($raw === false) {
        error_log('turnstile: ' . $err);
        return null; // нет связи с Cloudflare: покупателей не блокируем
    }

    $j = json_decode((string)$raw, true);
    if (is_array($j) && !empty($j['success'])) return null;
    return 'Проверка не пройдена. Обновите страницу и попробуйте ещё раз.';
}

// Сокращённый IP для журнала согласий: последняя часть обнуляется
function mask_ip(string $ip): string {
    $bin = @inet_pton($ip);
    if ($bin === false) return '';
    if (strlen($bin) === 4) {
        $bin[3] = "\0";
    } else {
        $bin = substr($bin, 0, 6) . str_repeat("\0", 10);
    }
    return (string)inet_ntop($bin);
}

// ── Блок «Ярмарка»: настройки хранятся в таблице settings (ключ fair) ──

function fair_default(): array {
    return ['on' => false, 'title' => 'Ярмарка', 'subtitle' => '', 'cover' => '', 'text' => '', 'media' => []];
}

function fair_load(?PDO $pdo): array {
    $f = fair_default();
    if (!$pdo) return $f;

    try {
        $st = $pdo->prepare("SELECT v FROM settings WHERE k = 'fair'");
        $st->execute();
        $j = json_decode((string)$st->fetchColumn(), true);
    } catch (Throwable $e) {
        return $f;
    }
    if (!is_array($j)) return $f;

    foreach (['title', 'subtitle', 'cover', 'text'] as $k) {
        if (isset($j[$k]) && is_string($j[$k])) $f[$k] = $j[$k];
    }
    $f['on'] = !empty($j['on']);
    if (isset($j['media']) && is_array($j['media'])) {
        $f['media'] = array_values(array_filter($j['media'], 'is_array'));
    }
    return $f;
}

// Ссылка на видео → адрес для встраивания. Поддерживаются YouTube, RuTube и VK Видео, остальное null
function fair_embed_url(string $u): ?string {
    $u = trim($u);
    if ($u === '' || strlen($u) > 300) return null;

    if (preg_match('~^https?://(?:www\.|m\.)?youtube\.com/watch\?(?:[^#]*&)?v=([A-Za-z0-9_-]{11})~i', $u, $m)
        || preg_match('~^https?://youtu\.be/([A-Za-z0-9_-]{11})~i', $u, $m)
        || preg_match('~^https?://(?:www\.)?youtube(?:-nocookie)?\.com/(?:shorts|embed)/([A-Za-z0-9_-]{11})~i', $u, $m)) {
        return 'https://www.youtube-nocookie.com/embed/' . $m[1];
    }

    if (preg_match('~^https?://rutube\.ru/(?:video|play/embed)/([a-f0-9]{32})~i', $u, $m)) {
        return 'https://rutube.ru/play/embed/' . strtolower($m[1]);
    }

    if (preg_match('~^https?://(?:vk\.com|vkvideo\.ru)/video_ext\.php\?([^#]+)~i', $u, $m)) {
        parse_str($m[1], $q);
        $oid = (string)($q['oid'] ?? '');
        $vid = (string)($q['id'] ?? '');
        $hash = (string)($q['hash'] ?? '');
        if (!preg_match('/^-?\d{1,12}$/', $oid) || !preg_match('/^\d{1,12}$/', $vid)) return null;
        $out = 'https://vk.com/video_ext.php?oid=' . $oid . '&id=' . $vid;
        if ($hash !== '' && preg_match('/^[a-f0-9]{8,32}$/i', $hash)) $out .= '&hash=' . $hash;
        return $out;
    }
    if (preg_match('~^https?://(?:vk\.com|vkvideo\.ru)/video(-?\d{1,12})_(\d{1,12})~i', $u, $m)) {
        return 'https://vk.com/video_ext.php?oid=' . $m[1] . '&id=' . $m[2];
    }

    return null;
}

// Снимает отметку «Новинка» у товаров, у которых прошёл срок (7 дней)
function new_expire(PDO $pdo): void {
    foreach (['products', 'planters', 'fertilizers'] as $t) {
        try {
            $pdo->exec("UPDATE `{$t}` SET is_new = 0, new_until = NULL WHERE is_new = 1 AND new_until IS NOT NULL AND new_until <= NOW()");
        } catch (Throwable $e) {
            error_log('new_expire: ' . $e->getMessage());
        }
    }
}