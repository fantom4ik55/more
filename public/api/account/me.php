<?php
require_once __DIR__ . '/../_account.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$u = current_user();
json_out(200, [
    'ok' => true,
    'user' => $u ? user_public($u) : null,
    'csrf' => $u ? (string)$u['csrf'] : '',
]);