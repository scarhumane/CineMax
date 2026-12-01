<?php

require_once __DIR__ . "/admin_auth.php";
require_once __DIR__ . "/cinemax_shared.php";

// Save PHP errors where Settings > System errors can read them.
ini_set("log_errors", "1");
ini_set("error_log", __DIR__ . "/../03 - Data/errors.log");

class AdminInputError extends RuntimeException
{
}

/* ---------- Plans ---------- */

function cinemax_plans(): array
{
    // Plus and Ultimate prices can be changed in Settings; Basic is always free.
    $prices = [
        "CineMax Plus"     => ["monthly" => 199, "yearly" => 990],
        "CineMax Ultimate" => ["monthly" => 249, "yearly" => 1490],
    ];

    $file = __DIR__ . "/../03 - Data/settings.json";
    $saved = is_readable($file) ? json_decode((string) file_get_contents($file), true) : null;

    foreach (array_keys($prices) as $plan) {
        foreach (["monthly", "yearly"] as $period) {
            $value = $saved["prices"][$plan][$period] ?? null;

            if (is_int($value) && $value >= 1 && $value <= 99999) {
                $prices[$plan][$period] = $value;
            }
        }
    }

    return ["CineMax Basic" => ["monthly" => 0, "yearly" => 0]] + $prices;
}

/* ---------- Files ---------- */

function admin_data_path(string $file): string
{
    return __DIR__ . "/../03 - Data/" . $file;
}

function admin_read_json(string $path, array $default = []): array
{
    if (!is_file($path)) {
        return $default;
    }

    $handle = fopen($path, "rb");
    if ($handle === false) {
        throw new RuntimeException("Unable to open " . basename($path));
    }

    try {
        flock($handle, LOCK_SH);
        $raw = (string) stream_get_contents($handle);
        flock($handle, LOCK_UN);
    } finally {
        fclose($handle);
    }

    if (trim($raw) === "") {
        return $default;
    }

    $data = json_decode($raw, true);
    if (!is_array($data)) {
        throw new RuntimeException(basename($path) . " contains invalid data.");
    }

    return $data;
}

/* Read, change and save a JSON file while holding one exclusive lock.
   $change receives the decoded data by reference. If it throws,
   nothing is written. */
function admin_mutate_json(string $path, callable $change, array $default = []): mixed
{
    $handle = fopen($path, "c+");
    if ($handle === false) {
        throw new RuntimeException("Unable to open " . basename($path));
    }

    try {
        if (!flock($handle, LOCK_EX)) {
            throw new RuntimeException("Unable to lock " . basename($path));
        }

        $raw = (string) stream_get_contents($handle);
        $data = trim($raw) === "" ? $default : json_decode($raw, true);

        if (!is_array($data)) {
            throw new RuntimeException(basename($path) . " contains invalid data. Nothing was changed.");
        }

        $result = $change($data);

        $json = json_encode(
            $data,
            JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
        );
        if ($json === false) {
            throw new RuntimeException("Unable to encode " . basename($path));
        }

        rewind($handle);
        if (!ftruncate($handle, 0) || fwrite($handle, $json) === false) {
            throw new RuntimeException("Unable to save " . basename($path));
        }

        fflush($handle);
        flock($handle, LOCK_UN);

        return $result;
    } finally {
        fclose($handle);
    }
}

/* ---------- Members ---------- */

function admin_users_file(): string
{
    return admin_data_path("users.json");
}

// What the dashboard may see about a member. Never the password hash.
function admin_public_member(array $user): array
{
    $plan = (string) ($user["subscription_plan"] ?? "");
    $profilePhoto = (string) ($user["profile_photo"] ?? "");
    if (!preg_match('#^\.\./03 - Data/profile_photos/[a-f0-9]{32}\.(?:jpg|png|webp)$#', $profilePhoto)) {
        $profilePhoto = "";
    }

    return [
        "username"             => (string) ($user["username"] ?? ""),
        "email"                => (string) ($user["email"] ?? ""),
        "profile_photo"        => $profilePhoto,
        "plan"                 => $plan,
        "billing_period"       => (string) ($user["billing_period"] ?? ""),
        "subscription_status"  => $plan === "" ? "" : (string) ($user["subscription_status"] ?? "active"),
        "account_status"       => (string) ($user["account_status"] ?? "active"),
        "created_at"           => (string) ($user["created_at"] ?? ""),
        "subscribed_at"        => (string) ($user["subscribed_at"] ?? ""),
        "next_charge"          => (string) ($user["next_charge"] ?? ""),
        "payment_method"       => (string) ($user["payment_method"] ?? ""),
        "payment_reference"    => (string) ($user["payment_reference"] ?? ""),
    ];
}

function admin_load_members(): array
{
    $data = admin_read_json(admin_users_file(), ["users" => []]);
    $members = [];

    foreach ($data["users"] ?? [] as $user) {
        if (is_array($user) && ($user["role"] ?? "user") !== "admin") {
            $members[] = admin_public_member($user);
        }
    }

    return $members;
}

function admin_find_member_index(array $users, string $username): int
{
    foreach ($users as $index => $user) {
        if (
            is_array($user)
            && ($user["role"] ?? "user") !== "admin"
            && strcasecmp((string) ($user["username"] ?? ""), $username) === 0
        ) {
            return $index;
        }
    }

    throw new AdminInputError("That user was not found.", 404);
}

// Estimated monthly revenue: monthly plans at full price, yearly plans at 1/12.
function admin_member_monthly_value(array $member): float
{
    if ($member["subscription_status"] !== "active") {
        return 0.0;
    }

    $prices = cinemax_plans()[$member["plan"]] ?? null;
    if ($prices === null) {
        return 0.0;
    }

    return $member["billing_period"] === "yearly"
        ? $prices["yearly"] / 12
        : (float) $prices["monthly"];
}

/* ---------- Activity log ---------- */

function admin_log(string $type, string $target = "", string $detail = ""): void
{
    $line = json_encode(
        [
            "t"      => gmdate("c"),
            "type"   => $type,
            "actor"  => (string) ($_SESSION["username"] ?? ""),
            "target" => $target,
            "detail" => $detail,
        ],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
    );

    if ($line !== false) {
        @file_put_contents(admin_data_path("activity.jsonl"), $line . "\n", FILE_APPEND | LOCK_EX);
    }
}

function admin_recent_activity(int $limit = 8): array
{
    $path = admin_data_path("activity.jsonl");
    $lines = is_file($path) ? @file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) : false;

    if ($lines === false) {
        return [];
    }

    $events = [];
    foreach (array_reverse(array_slice($lines, -$limit)) as $line) {
        $event = json_decode($line, true);
        if (is_array($event)) {
            $events[] = $event;
        }
    }

    return $events;
}

/* ---------- Catalog and review totals ---------- */

function admin_movie_count(): int
{
    $data = admin_read_json(admin_data_path("admin_movies.json"), ["movies" => []]);

    return is_array($data["movies"] ?? null) ? count($data["movies"]) : 0;
}

function admin_review_totals(): array
{
    $directory = __DIR__ . "/../04 - Homepage/reviews.json";
    $count = 0;
    $sum = 0;

    foreach (glob($directory . "/*.json") ?: [] as $file) {
        $list = json_decode((string) @file_get_contents($file), true);
        if (!is_array($list)) {
            continue;
        }

        foreach ($list as $review) {
            if (is_array($review)) {
                $count++;
                $sum += (int) ($review["rating"] ?? 0);
            }
        }
    }

    return ["count" => $count, "average" => $count ? round($sum / $count, 1) : 0];
}

/* ---------- Formatting ---------- */

function admin_e(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, "UTF-8");
}

function admin_peso(float $amount): string
{
    return "₱" . number_format($amount, 0);
}

function admin_format_time(string $iso): string
{
    try {
        $time = new DateTime($iso);
        $time->setTimezone(new DateTimeZone("Asia/Manila"));

        return $time->format("M j, g:i A");
    } catch (Exception) {
        return "";
    }
}

/* ---------- JSON API helpers ---------- */

function admin_json(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode(
        $payload,
        JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE
    );
    exit;
}

// Every admin API starts with this: admin only, and POSTs need the CSRF token.
function admin_api_guard(): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    header("Content-Type: application/json; charset=utf-8");
    header("Cache-Control: no-store");

    if (($_SESSION["logged_in"] ?? false) !== true) {
        admin_json(["error" => "Please sign in first."], 401);
    }

    if (!current_user_is_admin()) {
        admin_json(["error" => "Administrator access is required."], 403);
    }

    if (($_SERVER["REQUEST_METHOD"] ?? "GET") !== "GET") {
        $provided = $_SERVER["HTTP_X_CSRF_TOKEN"] ?? "";
        $expected = $_SESSION["admin_csrf_token"] ?? "";

        if (!is_string($provided) || !is_string($expected) || $expected === ""
            || !hash_equals($expected, $provided)) {
            admin_json(["error" => "Your session expired. Reload the page and try again."], 403);
        }
    }
}
