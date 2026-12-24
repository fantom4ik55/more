<?php
require __DIR__ . '/../_lib.php';
require_admin();
session_write_close();

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$pdo = db();

try {
    $total = (int)$pdo->query('SELECT COUNT(*) FROM consents')->fetchColumn();
    $visitors = (int)$pdo->query('SELECT COUNT(DISTINCT visitor) FROM consents')->fetchColumn();

    // Текущее решение каждого браузера = его последняя запись
    $now = ['yes' => 0, 'no' => 0];
    $rows = $pdo->query(
        'SELECT c.analytics, COUNT(*) AS n FROM consents c
         WHERE c.id = (SELECT MAX(id) FROM consents x WHERE x.visitor = c.visitor)
         GROUP BY c.analytics'
    )->fetchAll();
    foreach ($rows as $r) $now[(int)$r['analytics'] === 1 ? 'yes' : 'no'] = (int)$r['n'];

    $recent = array_map(function ($r) {
        return [
            'id' => (int)$r['id'],
            'visitor' => substr((string)$r['visitor'], 0, 8),
            'version' => (int)$r['version'],
            'analytics' => (bool)(int)$r['analytics'],
            'ip' => $r['ip_masked'],
            'ua' => $r['user_agent'],
            'user_id' => $r['user_id'] !== null ? (int)$r['user_id'] : null,
            'created_at' => $r['created_at'],
        ];
    }, $pdo->query('SELECT * FROM consents ORDER BY id DESC LIMIT 30')->fetchAll());

    json_out(200, ['ok' => true, 'total' => $total, 'visitors' => $visitors, 'now' => $now, 'recent' => $recent]);
} catch (Throwable $e) {
    error_log('admin consents: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Нет таблицы consents. Выполните SQL из шага 14.1.']);
}