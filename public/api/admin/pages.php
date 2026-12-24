<?php
require __DIR__ . '/../_lib.php';
require_admin();

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];
$action = (string)($_GET['action'] ?? '');

try {
    if ($method === 'GET') {
        $out = [];
        foreach ($pdo->query('SELECT slug, body, updated_at FROM pages') as $r) {
            $out[$r['slug']] = ['body' => (string)$r['body'], 'updated_at' => $r['updated_at']];
        }
        json_out(200, ['ok' => true, 'pages' => (object)$out]);
    }

    if ($method !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

    $slug = (string)($_GET['slug'] ?? '');
    if (!in_array($slug, page_slugs(), true)) json_out(404, ['ok' => false, 'error' => 'Страница не найдена']);

    $del = $pdo->prepare('DELETE FROM pages WHERE slug = ?');

    if ($action === 'reset') {
        $del->execute([$slug]);
        json_out(200, ['ok' => true]);
    }

    if ($action === 'save') {
        $b = read_json()['body'] ?? '';
        $b = is_string($b) ? $b : '';

        if (!mb_check_encoding($b, 'UTF-8')) json_out(422, ['ok' => false, 'error' => 'Некорректные символы в тексте']);
        $b = str_replace("\r\n", "\n", $b);
        $b = trim((string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]+/', '', $b));

        // Пустой текст = вернуть исходный шаблон
        if ($b === '') {
            $del->execute([$slug]);
            json_out(200, ['ok' => true]);
        }
        if (mb_strlen($b) > 30000) json_out(422, ['ok' => false, 'error' => 'Текст длиннее 30 000 символов']);

        $pdo->prepare('INSERT INTO pages (slug, body) VALUES (?, ?) ON DUPLICATE KEY UPDATE body = VALUES(body)')
            ->execute([$slug, $b]);
        json_out(200, ['ok' => true]);
    }

    json_out(404, ['ok' => false, 'error' => 'Неизвестное действие']);
} catch (Throwable $e) {
    error_log('pages: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Ошибка сервера. Проверьте, что в базе создана таблица pages (SQL из шага 7.1).']);
}