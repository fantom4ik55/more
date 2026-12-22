<?php
require __DIR__ . '/../_telegram.php';
require_admin();
session_write_close();
@set_time_limit(60);

$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');
$root = dirname(__DIR__, 2);

if ($method === 'POST' && $action === 'harden') {
    $dir = uploads_dir();
    if (!is_dir($dir)) @mkdir($dir, 0755, true);
    uploads_guard($dir);
} elseif ($method !== 'GET') {
    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
}

// Запрос к собственному сайту: возвращает код ответа, заголовки и начало тела
function probe(string $url): array {
    if (!function_exists('curl_init')) return ['err' => 'расширение curl не включено'];

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_TIMEOUT => 6,
        CURLOPT_USERAGENT => 'Greenery-self-check',
    ]);
    $raw = curl_exec($ch);
    if ($raw === false) {
        $e = curl_error($ch);
        curl_close($ch);
        return ['err' => $e !== '' ? $e : 'нет ответа'];
    }
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $hs = (int)curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);

    $headers = [];
    foreach (explode("\r\n", substr($raw, 0, $hs)) as $line) {
        $p = strpos($line, ':');
        if ($p > 0) $headers[strtolower(trim(substr($line, 0, $p)))] = trim(substr($line, $p + 1));
    }
    return ['code' => $code, 'headers' => $headers, 'body' => substr($raw, $hs, 6000)];
}

function add(array &$list, string $id, string $title, string $status, string $detail, bool $fix = false): void {
    $list[] = ['id' => $id, 'title' => $title, 'status' => $status, 'detail' => $detail, 'fix' => $fix];
}

$checks = [];

// ── Пароль ──
$row = admin_row();
if ($row && (string)$row['pass_hash'] !== '') {
    add($checks, 'password', 'Пароль администратора', 'ok', 'Пароль сменён и хранится только в виде хэша.');
} else {
    add($checks, 'password', 'Пароль администратора', 'warn', 'Сейчас действует пароль из config.php. Смените его в блоке «Пароль» выше.');
}

// ── Забытые тестовые файлы ──
$left = [];
foreach (['/api/hash.php', '/api/tgcheck.php', '/hash.php', '/tgcheck.php', '/api/test.php', '/phpinfo.php', '/info.php'] as $f) {
    if (is_file($root . $f)) $left[] = $f;
}
if ($left) {
    add($checks, 'leftovers', 'Временные файлы', 'fail', 'Удалите с хостинга: ' . implode(', ', $left));
} else {
    add($checks, 'leftovers', 'Временные файлы', 'ok', 'Забытых тестовых файлов нет.');
}

// ── PHP ──
$de = strtolower((string)ini_get('display_errors'));
$showErr = in_array($de, ['1', 'on', 'true', 'yes', 'stdout'], true);
$phpOk = version_compare(PHP_VERSION, '8.0.0', '>=');
$detail = 'PHP ' . PHP_VERSION . ($phpOk ? '' : ' устарела, обновите версию в панели хостинга');
if ($showErr) $detail .= '. Ошибки PHP показываются посетителям: отключите display_errors в настройках PHP';
add($checks, 'php', 'Версия и настройки PHP', ($phpOk && !$showErr) ? 'ok' : 'warn', $detail . '.');

$missing = [];
if (!function_exists('curl_init')) $missing[] = 'curl (нужен для Telegram)';
if (!function_exists('imagecreatefromstring')) $missing[] = 'GD (нужен для обработки картинок)';
if ($missing) {
    add($checks, 'ext', 'Расширения PHP', 'warn', 'Не включены: ' . implode(', ', $missing) . '.');
} else {
    add($checks, 'ext', 'Расширения PHP', 'ok', 'curl и GD включены. Лимит загрузки файла: ' . ini_get('upload_max_filesize') . '.');
}

// ── Папка картинок ──
$ud = uploads_dir();
if (is_file($ud . '/index.html') && is_file($ud . '/.htaccess')) {
    add($checks, 'uploads', 'Защита папки картинок', 'ok', 'Список файлов скрыт, скрипты в папке не выполняются.');
} else {
    add($checks, 'uploads', 'Защита папки картинок', 'warn', 'Нет защитных файлов в папке uploads. Нажмите «Исправить».', true);
}

// ── Проверки через запросы к собственному сайту ──
$origin = site_origin();
$why = 'Откройте админку по адресу https://, чтобы выполнить эту проверку.';

if ($origin === null) {
    foreach ([['config', 'Файл настроек не виден снаружи'], ['listing', 'Список файлов в папках'], ['headers', 'Заголовки безопасности'], ['api', 'Закрытый доступ к админскому API']] as $c) {
        add($checks, $c[0], $c[1], 'unknown', $why);
    }
} else {
    // Файл настроек
    $urls = ['/api/config.php'];
    if (is_file($root . '/config.php')) $urls[] = '/config.php';
    $leak = [];
    $fails = 0;
    foreach ($urls as $u) {
        $r = probe($origin . $u);
        if (isset($r['err'])) { $fails++; continue; }
        $body = (string)$r['body'];
        if ($r['code'] === 200 && (strpos($body, '<?php') !== false || preg_match('/[\'"](token|hash|pass)[\'"]\s*=>/', $body))) {
            $leak[] = $u;
        }
    }
    if ($leak) {
        add($checks, 'config', 'Файл настроек не виден снаружи', 'fail', 'СРОЧНО: содержимое видно в браузере (' . implode(', ', $leak) . '). Обратитесь в поддержку хостинга: PHP не выполняется.');
    } elseif ($fails === count($urls)) {
        add($checks, 'config', 'Файл настроек не виден снаружи', 'unknown', 'Сервер не смог обратиться к собственному сайту.');
    } else {
        add($checks, 'config', 'Файл настроек не виден снаружи', 'ok', 'Содержимое config.php снаружи недоступно.');
    }

    // Списки файлов
    $listed = [];
    $err = 0;
    foreach (['/api/', '/api/admin/', '/uploads/'] as $d) {
        $r = probe($origin . $d);
        if (isset($r['err'])) { $err++; continue; }
        if ($r['code'] === 200 && stripos((string)$r['body'], 'Index of') !== false) $listed[] = $d;
    }
    if ($listed) {
        add($checks, 'listing', 'Список файлов в папках', 'fail', 'Посетители видят содержимое папок: ' . implode(', ', $listed) . '. Добавьте строку «Options -Indexes» в начало .htaccess (шаг 7.11).');
    } elseif ($err === 3) {
        add($checks, 'listing', 'Список файлов в папках', 'unknown', 'Сервер не смог обратиться к собственному сайту.');
    } else {
        add($checks, 'listing', 'Список файлов в папках', 'ok', 'Содержимое папок не раскрывается.');
    }

    // Заголовки безопасности
    $r = probe($origin . '/');
    if (isset($r['err'])) {
        add($checks, 'headers', 'Заголовки безопасности', 'unknown', 'Сервер не смог обратиться к собственному сайту.');
    } else {
        $need = ['x-content-type-options', 'x-frame-options', 'referrer-policy'];
        $miss = [];
        foreach ($need as $h) {
            if (!isset($r['headers'][$h])) $miss[] = $h;
        }
        if ($miss) {
            add($checks, 'headers', 'Заголовки безопасности', 'warn', 'Не заданы: ' . implode(', ', $miss) . '. Обновите .htaccess (шаг 7.11).');
        } else {
            add($checks, 'headers', 'Заголовки безопасности', 'ok', 'Защитные заголовки отправляются.');
        }
    }

    // Админское API без входа
    $r = probe($origin . '/api/admin/items.php?type=products');
    if (isset($r['err'])) {
        add($checks, 'api', 'Закрытый доступ к админскому API', 'unknown', 'Сервер не смог обратиться к собственному сайту.');
    } elseif ($r['code'] === 401) {
        add($checks, 'api', 'Закрытый доступ к админскому API', 'ok', 'Без входа данные не отдаются.');
    } else {
        add($checks, 'api', 'Закрытый доступ к админскому API', 'fail', 'Без входа получен ответ ' . $r['code'] . ' вместо 401.');
    }
}

// ── Перенаправление на HTTPS ──
$host = (string)($_SERVER['HTTP_HOST'] ?? '');
if (preg_match('/^[a-z0-9.-]+$/i', $host)) {
    $r = probe('http://' . $host . '/');
    if (isset($r['err'])) {
        add($checks, 'https', 'Перенаправление на HTTPS', 'unknown', 'Сервер не смог обратиться к собственному сайту.');
    } elseif (in_array($r['code'], [301, 302, 307, 308], true) && stripos((string)($r['headers']['location'] ?? ''), 'https://') === 0) {
        add($checks, 'https', 'Перенаправление на HTTPS', 'ok', 'Адрес с http:// ведёт на https://.');
    } elseif ($r['code'] === 200) {
        add($checks, 'https', 'Перенаправление на HTTPS', 'warn', 'Сайт открывается и без HTTPS. Включите перенаправление в панели хостинга (настройки SSL домена).');
    } else {
        add($checks, 'https', 'Перенаправление на HTTPS', 'unknown', 'Ответ сервера: ' . $r['code'] . '.');
    }
} else {
    add($checks, 'https', 'Перенаправление на HTTPS', 'unknown', 'Не удалось определить адрес сайта.');
}

json_out(200, ['ok' => true, 'checks' => $checks]);