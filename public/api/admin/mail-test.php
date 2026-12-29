<?php
require __DIR__ . '/../_mail.php';
require_admin();
session_write_close();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_out(405, ['ok' => false, 'error' => 'Метод не поддерживается']);

$to = trim((string)(cfg()['mail']['to'] ?? ''));
if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
    json_out(422, ['ok' => false, 'error' => 'В config.php не задан адрес получателя (блок mail, поле to).']);
}

$viaSmtp = !empty(cfg()['mail']['smtp']['host'] ?? '');
$ok = send_mail($to, 'Проверка почты сайта', "Это тестовое письмо с вашего сайта.\n\nЕсли вы его видите, коды входа и уведомления покупателям будут доходить.");

if (!$ok) {
    json_out(502, ['ok' => false, 'error' => 'Письмо не отправлено: ' . (mail_error() ?: 'неизвестная ошибка')]);
}
json_out(200, ['ok' => true, 'to' => $to, 'method' => $viaSmtp ? 'через SMTP' : 'функцией mail() хостинга']);