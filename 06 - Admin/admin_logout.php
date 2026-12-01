<?php

require_once __DIR__ . "/admin_auth.php";

require_admin();

$token = $_POST["token"] ?? "";

if (
    $_SERVER["REQUEST_METHOD"] !== "POST" ||
    !is_string($token) ||
    !hash_equals(admin_csrf_token(), $token)
) {
    http_response_code(403);
    exit("Invalid logout request.");
}

$_SESSION = [];

if (ini_get("session.use_cookies")) {
    $cookie = session_get_cookie_params();
    setcookie(session_name(), "", [
        "expires" => time() - 3600,
        "path" => $cookie["path"],
        "domain" => $cookie["domain"],
        "secure" => $cookie["secure"],
        "httponly" => $cookie["httponly"],
        "samesite" => $cookie["samesite"] ?: "Lax"
    ]);
}

session_destroy();

header("Location: admin_login.php");
exit;