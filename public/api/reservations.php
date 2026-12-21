<?php
require __DIR__ . '/_lib.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);
}

$pdo = db_or_null();
if (!$pdo) json_out(200, ['ok' => true, 'reserved' => (object)[]]);

$part = function (string $kind, string $table): string {
    return "SELECT '{$kind}' AS k, id, TIMESTAMPDIFF(SECOND, NOW(), reserved_until) AS s
            FROM `{$table}` WHERE reservable = 1 AND is_active = 1 AND reserved_until > NOW()";
};

$out = [];
try {
    $sql = $part('plant', 'products') . ' UNION ALL ' . $part('planter', 'planters') . ' UNION ALL ' . $part('care', 'fertilizers');
    foreach ($pdo->query($sql) as $r) {
        $out[$r['k'] . '-' . (int)$r['id']] = max(0, (int)$r['s']);
    }
} catch (Throwable $e) {
    error_log('reservations: ' . $e->getMessage());
}

json_out(200, ['ok' => true, 'reserved' => (object)$out]);