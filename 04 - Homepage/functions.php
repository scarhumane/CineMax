<?php

require_once __DIR__ . "/profile_menu.php";
require_once __DIR__ . "/../06 - Admin/cinemax_shared.php";
require_once __DIR__ . "/../06 - Admin/admin_auth.php";

// Save PHP errors where the admin dashboard (Settings > System errors) can read them.
ini_set("log_errors", "1");
ini_set("error_log", __DIR__ . "/../03 - Data/errors.log");


function start_session(): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }

    enforce_maintenance_mode();
    enforce_account_status();
}


function session_is_admin(): bool
{
    return ($_SESSION["role"] ?? "") === "admin";
}


/* Ends the session of a blocked member. Pages are sent to the login page,
   background (JSON) requests get a 403. */
function end_member_session(string $reason): never
{
    $_SESSION = [];

    if (ini_get("session.use_cookies")) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            "",
            time() - 42000,
            $params["path"],
            $params["domain"],
            $params["secure"],
            $params["httponly"]
        );
    }

    session_destroy();

    $dest = $_SERVER["HTTP_SEC_FETCH_DEST"] ?? "";
    $isPage = $dest === "document"
        || ($dest === "" && str_contains($_SERVER["HTTP_ACCEPT"] ?? "", "text/html"));

    if ($isPage) {
        header("Location: ../02 - Login Page/login_page.html?account=" . rawurlencode($reason));
        exit;
    }

    http_response_code(403);
    header("Content-Type: application/json; charset=utf-8");
    echo json_encode(["error" => "This account is " . $reason . ". Contact CineMax support."]);
    exit;
}


/* Runs once per request for signed-in members:
   - blocks suspended or deactivated accounts straight away
   - re-reads the plan from users.json, so changes made in the admin
     dashboard apply immediately instead of at the next login */
function enforce_account_status(): void
{
    static $checked = false;

    if ($checked) {
        return;
    }
    $checked = true;

    if (($_SESSION["logged_in"] ?? false) !== true || session_is_admin()) {
        return;
    }

    $username = $_SESSION["username"] ?? "";
    $file = __DIR__ . "/../03 - Data/users.json";
    $contents = is_string($username) && $username !== "" && is_readable($file)
        ? file_get_contents($file)
        : false;
    $data = $contents === false ? null : json_decode($contents, true);

    // If the file can't be read, let the visitor through rather than lock everyone out.
    if (!is_array($data) || !is_array($data["users"] ?? null)) {
        return;
    }

    $record = null;

    foreach ($data["users"] as $user) {
        if (is_array($user) && strcasecmp((string) ($user["username"] ?? ""), $username) === 0) {
            $record = $user;
            break;
        }
    }

    // A missing account counts as deactivated.
    $accountStatus = $record === null ? "deactivated" : (string) ($record["account_status"] ?? "active");

    if ($accountStatus !== "active") {
        end_member_session($accountStatus);
    }

    $billing = cinemax_billing_state($record);
    $status = (string) ($record["subscription_status"] ?? "active");
    $plan = (string) ($record["subscription_plan"] ?? "");

    // Past the grace period: save the subscription as expired. Paying again restores it.
    if ($billing["state"] === "expired" && $status === "active") {
        cinemax_mark_expired($username);
        $status = "expired";
    }

    $_SESSION["billing_state"] = $billing["state"];
    $_SESSION["billing_days_overdue"] = $billing["days_overdue"];
    $_SESSION["next_charge"] = $billing["next_charge"];

    $_SESSION["subscription_plan"] = $status === "active" ? $plan : "";
    $_SESSION["subscription_status"] = $status;
    $_SESSION["billing_period"] = (string) ($record["billing_period"] ?? "");
    $_SESSION["has_subscription"] = $_SESSION["subscription_plan"] !== "";
    $_SESSION["email"] = (string) ($record["email"] ?? ($_SESSION["email"] ?? ""));
}


/* Settings saved by the admin dashboard (03 - Data/settings.json). */
function cinemax_site_settings(): array
{
    static $cache = null;

    if ($cache === null) {
        $file = __DIR__ . "/../03 - Data/settings.json";
        $data = is_readable($file) ? json_decode((string) file_get_contents($file), true) : null;
        $cache = is_array($data) ? $data : [];
    }

    return $cache;
}


/* While maintenance mode is on, everyone except admins sees the message. */
function enforce_maintenance_mode(): void
{
    static $checked = false;

    if ($checked) {
        return;
    }
    $checked = true;

    if (session_is_admin()) {
        return;
    }

    $maintenance = cinemax_site_settings()["maintenance"] ?? null;

    if (!is_array($maintenance) || ($maintenance["enabled"] ?? false) !== true) {
        return;
    }

    $message = trim((string) ($maintenance["message"] ?? ""));
    if ($message === "") {
        $message = "CineMax is down for maintenance. Please check back soon.";
    }

    http_response_code(503);
    header("Retry-After: 300");
    header("Cache-Control: no-store");

    $dest = $_SERVER["HTTP_SEC_FETCH_DEST"] ?? "";
    $isPage = $dest === "document"
        || ($dest === "" && str_contains($_SERVER["HTTP_ACCEPT"] ?? "", "text/html"));

    if (!$isPage) {
        header("Content-Type: application/json; charset=utf-8");
        echo json_encode(["error" => $message]);
        exit;
    }

    header("Content-Type: text/html; charset=utf-8");
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">'
        . '<meta name="viewport" content="width=device-width, initial-scale=1.0">'
        . '<title>CineMax | Maintenance</title>'
        . '<style>'
        . 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#050a14;'
        . 'color:#d6e9f5;font-family:system-ui,sans-serif;text-align:center;padding:24px}'
        . '.logo{margin:0 0 24px;color:#5cc3dc;font-size:22px;font-weight:600;letter-spacing:.34em}'
        . 'h1{margin:0 0 12px;font-size:28px}'
        . '.message{max-width:420px;margin:0 auto;color:#8ba4b7}'
        . '</style></head><body><main><p class="logo">CINEMAX</p>'
        . '<h1>We\'ll be right back</h1>'
        . '<p class="message">' . e($message) . '</p></main></body></html>';
    exit;
}


/* The announcement bar set in Settings > Homepage. Empty when it is off. */
function cinemax_announcement_html(): string
{
    $banner = cinemax_site_settings()["banner"] ?? null;

    if (!is_array($banner) || ($banner["enabled"] ?? false) !== true) {
        return "";
    }

    $text = trim((string) ($banner["text"] ?? ""));

    if ($text === "") {
        return "";
    }

    return '<div class="site-announcement" role="status">' . e($text) . '</div>';
}


/* A small notice for members whose payment is due soon or overdue. */
function render_billing_notice(): string
{
    start_session();

    $state = $_SESSION["billing_state"] ?? "";
    $next = (string) ($_SESSION["next_charge"] ?? "");

    if (!in_array($state, ["due_soon", "grace"], true) || $next === "") {
        return "";
    }

    $date = date("M j, Y", (int) strtotime($next));

    if ($state === "grace") {
        $left = cinemax_settings()["billing_grace_days"] - (int) ($_SESSION["billing_days_overdue"] ?? 0);
        $message = "Your payment was due on " . $date . ". "
            . ($left > 0
                ? "Pay within " . $left . " more day" . ($left === 1 ? "" : "s")
                : "Pay today")
            . " to keep watching, or your subscription will expire.";
    } else {
        $message = "Your " . current_user_plan() . " plan renews on " . $date . ".";
    }

    return '<div class="billing-notice" role="status">'
        . e($message)
        . ' <a href="../02 - Login Page/subscription_page.html">Renew now</a></div>';
}


function current_user_name(): string
{
    start_session();

    foreach (["display_name", "username", "first_name", "name"] as $key) {
        $name = $_SESSION[$key] ?? null;

        if (is_string($name) && trim($name) !== "") {
            return trim($name);
        }
    }

    return "User";
}


function current_user_plan(): string
{
    start_session();

    if (session_is_admin()) {
        return "Administrator";
    }

    $plan = $_SESSION["subscription_plan"] ?? "";

    if (!is_string($plan) || trim($plan) === "") {
        return "No Active Plan";
    }

    $plan = strtolower(trim($plan));
    $plan = preg_replace('/[^a-z]/', '', $plan);

    switch ($plan) {
        case "basic":
        case "cinemaxbasic":
            return "CineMax Basic";

        case "plus":
        case "cineplus":
        case "cinemaxplus":
            return "CineMax Plus";

        case "ultimate":
        case "cinemaxultimate":
            return "CineMax Ultimate";

        default:
            return "No Active Plan";
    }
}

function current_user_plan_key(): string
{
    start_session();

    if (session_is_admin()) {
        return "admin";
    }

    $plan = preg_replace(
        '/[^a-z]/',
        '',
        strtolower(trim((string) ($_SESSION["subscription_plan"] ?? "")))
    ) ?? "";

    return match ($plan) {
        "basic", "cinemaxbasic" => "basic",
        "plus", "cineplus", "cinemaxplus" => "plus",
        "ultimate", "cinemaxultimate" => "ultimate",
        default => "",
    };
}

function current_user_collection_limit(): ?int
{
    return match (current_user_plan_key()) {
        "plus" => 2,
        "ultimate" => null,
        default => 0,
    };
}

function current_user_watchlist_limit(): ?int
{
    return match (current_user_plan_key()) {
        "basic" => 10,
        "plus" => 50,
        "ultimate" => null,
        default => 0,
    };
}

function current_user_can_rate_movies(): bool
{
    return in_array(current_user_plan_key(), ["plus", "ultimate"], true);
}

function current_user_profile_photo(): string
{
    start_session();

    $photo = $_SESSION["profile_photo"] ?? "";

    return is_string($photo)
        && preg_match('#^\.\./03 - Data/profile_photos/[a-f0-9]{32}\.(?:jpg|png|webp)$#', $photo)
            ? $photo
            : "";
}

function current_user_top_genres(): array
{
    start_session();

    $username = strtolower(trim((string) ($_SESSION["username"] ?? "")));
    if ($username === "") {
        return [];
    }

    $historyFile = __DIR__ . "/../03 - Data/watched_genres.json";
    $history = is_readable($historyFile)
        ? json_decode((string) file_get_contents($historyFile), true)
        : null;
    $watchedMovies = is_array($history) && is_array($history[$username] ?? null)
        ? $history[$username]
        : [];
    $genreCounts = [];

    foreach ($watchedMovies as $genres) {
        if (!is_array($genres)) {
            continue;
        }

        foreach (array_unique($genres) as $genre) {
            if (is_string($genre) && trim($genre) !== "") {
                $genreCounts[$genre] = ($genreCounts[$genre] ?? 0) + 1;
            }
        }
    }

    uksort(
        $genreCounts,
        static fn(string $first, string $second): int =>
            ($genreCounts[$second] <=> $genreCounts[$first])
            ?: strcasecmp($first, $second)
    );

    return array_slice(array_keys($genreCounts), 0, 3);
}

function cinemax_utf8_length(string $value): int
{
    if (function_exists("mb_strlen")) {
        return mb_strlen($value, "UTF-8");
    }

    $length = preg_match_all('/./us', $value);

    return $length === false ? strlen($value) : $length;
}


function e(string $value): string
{
    return htmlspecialchars(
        $value,
        ENT_QUOTES | ENT_SUBSTITUTE,
        "UTF-8"
    );
}


function first_letter(string $name): string
{
    return strtoupper(substr(trim($name) ?: "U", 0, 1));
}


/* the visitor must be logged in AND have chosen a plan.*/
function require_subscription(): void
{
    start_session();

    if (($_SESSION["logged_in"] ?? false) !== true) {
        header("Location: ../02 - Login Page/login_page.html");
        exit;
    }

    // Admins can browse the whole site without a plan.
    if (session_is_admin()) {
        return;
    }

    $plan = $_SESSION["subscription_plan"] ?? "";

    if (!is_string($plan) || trim($plan) === "") {
        header("Location: ../02 - Login Page/subscription_page.html");
        exit;
    }
}


function render_homepage(): void
{
    render_page("homepage.html");
}


function render_page(string $filename, array $replacements = []): void
{
    start_session();

    $file = $filename === "admin_movies.html"
        ? __DIR__ . "/../06 - Admin/admin_movies.html"
        : __DIR__ . "/" . $filename;

    if (!is_file($file) || !is_readable($file)) {
        http_response_code(404);
        exit("Page not found.");
    }

    $html = file_get_contents($file);

    if ($html === false) {
        http_response_code(500);
        exit("Unable to load page.");
    }

    $name = current_user_name();

    $values = [
        "{{profile_name}}" => e($name),
        "{{profile_initial}}" => e(first_letter($name)),
        "{{profile_plan}}" => e(current_user_plan()),
        "{{profile_menu}}" => render_profile_menu(),
        "{{admin_csrf_token}}" => e(admin_csrf_token()),
        "{{current_year}}" => date("Y"),
        "{{movie_navigation}}" => '<a href="movies.php">Movies</a>'
            . '<a href="genres.php">Genres</a>'
            . '<a href="people.php">People</a>',
        "{{announcement}}" => cinemax_announcement_html(),
        "{{billing_notice}}" => render_billing_notice()
    ];

    foreach ($replacements as $key => $value) {
        $values["{{" . $key . "}}"] = (string) $value;
    }

    $html = str_replace(array_keys($values), array_values($values), $html);

    echo $html;
}
