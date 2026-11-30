<?php

require_once __DIR__ . "/profile_menu.php";
require_once __DIR__ . "/../06 - Admin/admin_auth.php";


function start_session(): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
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

function current_user_profile_photo(): string
{
    start_session();

    $photo = $_SESSION["profile_photo"] ?? "";
    return is_string($photo) ? $photo : "";
}

function current_user_top_genres(): array
{
    start_session();
    $username = strtolower(trim((string) ($_SESSION["username"] ?? "")));
    if ($username === "") {
        return [];
    }

    $historyPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "watched_genres.json";
    if (!is_readable($historyPath)) {
        return [];
    }

    $history = json_decode((string) file_get_contents($historyPath), true);
    $movies = is_array($history) && is_array($history[$username] ?? null) ? $history[$username] : [];
    $counts = [];
    foreach ($movies as $genres) {
        if (!is_array($genres)) continue;
        foreach (array_unique($genres) as $genre) {
            if (is_string($genre) && trim($genre) !== "") {
                $counts[$genre] = ($counts[$genre] ?? 0) + 1;
            }
        }
    }
    uksort($counts, static fn(string $first, string $second): int => ($counts[$second] <=> $counts[$first]) ?: strcasecmp($first, $second));
    return array_slice(array_keys($counts), 0, 3);
}

function current_user_plan_key(): string
{
    start_session();

    $plan = $_SESSION["subscription_plan"] ?? "";

    if (!is_string($plan) || trim($plan) === "") {
        return "";
    }

    $plan = strtolower(trim($plan));
    $plan = preg_replace('/[^a-z]/', '', $plan);

    switch ($plan) {
        case "basic":
        case "cinemaxbasic":
            return "basic";

        case "plus":
        case "cineplus":
        case "cinemaxplus":
            return "plus";

        case "ultimate":
        case "cinemaxultimate":
            return "ultimate";

        default:
            return "";
    }
}

function current_user_plan(): string
{
    return match (current_user_plan_key()) {
        "basic" => "CineMax Basic",
        "plus" => "CineMax Plus",
        "ultimate" => "CineMax Ultimate",
        default => "No Active Plan",
    };
}

function current_user_can_rate_movies(): bool
{
    return in_array(current_user_plan_key(), ["plus", "ultimate"], true);
}

function current_user_can_write_reviews(): bool
{
    return current_user_can_rate_movies();
}

function current_user_watchlist_limit(): ?int
{
    return match (current_user_plan_key()) {
        "basic" => 10,
        "plus" => 50,
        default => null,
    };
}

function current_user_collection_limit(): ?int
{
    return match (current_user_plan_key()) {
        "basic" => 0,
        "plus" => 2,
        default => null,
    };
}


function e(string $value): string
{
    return htmlspecialchars(
        $value,
        ENT_QUOTES | ENT_SUBSTITUTE,
        "UTF-8"
    );
}

function cinemax_utf8_length(string $value): int
{
    if (function_exists("mb_strlen")) {
        return mb_strlen($value, "UTF-8");
    }

    if (function_exists("iconv_strlen")) {
        $length = iconv_strlen($value, "UTF-8");
        if ($length !== false) {
            return $length;
        }
    }

    $length = preg_match_all('/./us', $value);
    return $length === false ? strlen($value) : $length;
}

function cinemax_valid_utf8(string $value): bool
{
    if (function_exists("mb_check_encoding")) {
        return mb_check_encoding($value, "UTF-8");
    }

    return preg_match('//u', $value) === 1;
}


function first_letter(string $name): string
{
    return strtoupper(substr(trim($name) ?: "U", 0, 1));
}


function render_homepage(): void
{
    render_page("homepage.html");
}

function render_movie_navigation(string $currentPage = "movies"): string
{
    if (current_user_is_admin()) {
        return '<a href="../06 - Admin/admin_movies.php">Manage Movies</a>';
    }

    $hasCollection = false;
    $collectionFile = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "admin_movies.json";
    if (is_readable($collectionFile)) {
        $collection = json_decode((string) file_get_contents($collectionFile), true);
        $hasCollection = is_array($collection["movies"] ?? null) && count($collection["movies"]) > 0;
    }

    return ($hasCollection ? '<a href="movies.php"' . ($currentPage === "movies" ? ' class="active"' : '') . '>Movies</a>' : '')
        . ($hasCollection ? '<a href="genres.php"' . ($currentPage === "genres" ? ' class="active"' : '') . '>Genres</a>' : '')
        . ($hasCollection ? '<a href="people.php"' . ($currentPage === "people" ? ' class="active"' : '') . '>People</a>' : '');
}


function render_page(string $filename, array $extraPlaceholders = []): void
{
    start_session();

    if (
        current_user_is_admin()
        && $filename !== "admin_movies.html"
    ) {
        header("Location: ../06 - Admin/admin_movies.php");
        exit;
    }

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
    $currentPage = match ($filename) {
        "people.html" => "people",
        "genres.html" => "genres",
        "movies.html" => "movies",
        default => "",
    };

    $placeholders = [
            "{{profile_name}}",
            "{{profile_initial}}",
            "{{profile_plan}}",
            "{{profile_menu}}",
            "{{admin_csrf_token}}",
            "{{admin_mode}}",
            "{{movie_navigation}}",
            "{{current_year}}"
        ];
    $values = [
            e($name),
            e(first_letter($name)),
            e(current_user_plan()),
            render_profile_menu(),
            e(admin_csrf_token()),
            current_user_is_admin() ? "true" : "false",
            render_movie_navigation($currentPage),
            date("Y")
        ];

    foreach ($extraPlaceholders as $key => $value) {
        if (!is_string($key) || !is_string($value)) {
            continue;
        }

        $placeholders[] = "{{" . $key . "}}";
        $values[] = $value;
    }

    $html = str_replace($placeholders, $values, $html);

    echo $html;
}
