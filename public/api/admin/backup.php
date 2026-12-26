<?php
require __DIR__ . '/../_lib.php';
require_admin();
session_write_close();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

@set_time_limit(120);
$pdo = db();
$skip = ['login_attempts', 'admin_auth'];

function sql_val(PDO $pdo, $v): string {
    if ($v === null) return 'NULL';
    if (is_int($v) || is_float($v)) return (string)$v;
    return $pdo->quote((string)$v);
}

// Список таблиц получаем до начала скачивания, чтобы при ошибке вернуть понятный ответ
try {
    $tables = [];
    foreach ($pdo->query('SHOW TABLES') as $row) {
        $t = (string)array_values($row)[0];
        if (preg_match('/^[A-Za-z0-9_]+$/', $t) && !in_array($t, $skip, true)) $tables[] = $t;
    }
} catch (Throwable $e) {
    error_log('backup: ' . $e->getMessage());
    json_out(500, ['ok' => false, 'error' => 'Не удалось прочитать список таблиц']);
}

header('Content-Type: application/sql; charset=utf-8');
header('Content-Disposition: attachment; filename="greenery-backup-' . date('Y-m-d-His') . '.sql"');
header('Cache-Control: no-store');

echo "-- Море цветов: копия базы данных\n";
echo '-- Создана: ' . date('Y-m-d H:i:s') . "\n";
echo "-- Восстановление: phpMyAdmin, вкладка «Импорт»\n\n";
echo "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n";

try {
    foreach ($tables as $t) {
        $create = $pdo->query("SHOW CREATE TABLE `{$t}`")->fetch();
        echo "-- Таблица {$t}\n";
        echo "DROP TABLE IF EXISTS `{$t}`;\n" . (string)($create['Create Table'] ?? '') . ";\n\n";

        // Читаем строки по одной, чтобы не занимать память
        $pdo->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);
        $st = $pdo->query("SELECT * FROM `{$t}`");

        $head = null;
        $batch = [];
        while ($r = $st->fetch(PDO::FETCH_ASSOC)) {
            if ($head === null) {
                $head = "INSERT INTO `{$t}` (`" . implode('`, `', array_keys($r)) . "`) VALUES\n";
            }
            $vals = [];
            foreach ($r as $v) $vals[] = sql_val($pdo, $v);
            $batch[] = '(' . implode(', ', $vals) . ')';

            if (count($batch) >= 100) {
                echo $head . implode(",\n", $batch) . ";\n";
                $batch = [];
            }
        }
        if ($batch) echo $head . implode(",\n", $batch) . ";\n";

        $st->closeCursor();
        $pdo->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, true);
        echo "\n";
        flush();
    }

    echo "SET FOREIGN_KEY_CHECKS = 1;\n-- Конец копии\n";
} catch (Throwable $e) {
    error_log('backup: ' . $e->getMessage());
    echo "\n-- ОШИБКА: копия неполная\n";
}