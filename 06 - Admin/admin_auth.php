<?php

function current_user_is_admin(): bool
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    return ($_SESSION["role"] ?? "") === "admin";
}

function admin_csrf_token(): string
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    if (!isset($_SESSION["admin_csrf_token"])) {
        $_SESSION["admin_csrf_token"] = bin2hex(random_bytes(32));
    }

    return $_SESSION["admin_csrf_token"];
}

// Use at the top of every admin PAGE.
function require_admin(): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    if (($_SESSION["logged_in"] ?? false) !== true) {
        header("Location: admin_login.php");
        exit;
    }

    if (!current_user_is_admin()) {
        http_response_code(403);
        exit("Administrator access is required.");
    }

    // Don't let the browser keep a copy of admin pages
    header("Cache-Control: no-store");
}