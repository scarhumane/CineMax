<?php
require_once __DIR__ . "/functions.php";
require_once __DIR__ . "/catalog_bridge.php";

header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store, no-cache, must-revalidate");

start_session();

const CW_MAX_ENTRIES = 20;
const CW_COMPLETE_RATIO = 0.95;
const CW_MAX_DURATION = 86400; // seconds

function cw_send_json(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode(
        $payload,
        JSON_UNESCAPED_SLASHES
            | JSON_UNESCAPED_UNICODE
            | JSON_INVALID_UTF8_SUBSTITUTE
    );
    exit;
}

function cw_clean_text($value, int $maxLength = 200): string
{
    if (!is_string($value) && !is_numeric($value)) {
        return "";
    }

    $value = trim((string) $value);

    if (function_exists("mb_substr")) {
        return mb_substr($value, 0, $maxLength, "UTF-8");
    }

    return substr($value, 0, $maxLength);
}

function cw_clean_image($value): string
{
    $url = cw_clean_text($value, 500);

    if ($url === "") {
        return "";
    }

    $parts = parse_url($url);

    if (
        !is_array($parts)
        || ($parts["scheme"] ?? "") !== "https"
        || ($parts["host"] ?? "") !== "image.tmdb.org"
        || !str_starts_with($parts["path"] ?? "", "/t/p/")
    ) {
        return "";
    }

    return $url;
}

function cw_hidden_ids(): array
{
    // Movies an admin has hidden from the catalog (keys are movie IDs).
    if (!function_exists("cinemax_hidden_movie_ids")) {
        return [];
    }

    $hidden = cinemax_hidden_movie_ids();

    return is_array($hidden) ? $hidden : [];
}

/* Returns the cleaned entry, or a string describing what is wrong. */
function cw_clean_entry($movie)
{
    if (!is_array($movie)) {
        return "The movie information is invalid.";
    }

    $id = cw_clean_text($movie["id"] ?? "", 80);
    if ($id === "" || !preg_match('/^[a-zA-Z0-9_-]+$/', $id)) {
        return "A valid movie ID is required.";
    }

    $title = cw_clean_text($movie["title"] ?? "", 200);
    if ($title === "") {
        return "A movie title is required.";
    }

    $videoKey = cw_clean_text($movie["videoKey"] ?? "", 20);
    if (!preg_match('/^[\w-]{6,20}$/', $videoKey)) {
        return "A valid video key is required.";
    }

    $duration = $movie["duration"] ?? null;
    if (!is_numeric($duration) || !is_finite((float) $duration)) {
        return "A valid duration is required.";
    }

    $duration = (float) $duration;
    if ($duration <= 0 || $duration > CW_MAX_DURATION) {
        return "The duration is out of range.";
    }

    $position = $movie["position"] ?? null;
    if (!is_numeric($position) || !is_finite((float) $position)) {
        return "A valid position is required.";
    }

    $position = (float) $position;
    if ($position < 0 || $position > $duration + 1) {
        return "The position must be between 0 and the duration.";
    }

    $position = min($position, $duration);

    $mediaType = ($movie["mediaType"] ?? "movie") === "tv" ? "tv" : "movie";

    return [
        "id" => (string) $id,
        "mediaType" => $mediaType,
        "title" => $title,
        "year" => cw_clean_text($movie["year"] ?? "", 10),
        "poster" => cw_clean_image($movie["poster"] ?? ""),
        "backdrop" => cw_clean_image($movie["backdrop"] ?? ""),
        "videoKey" => $videoKey,
        "position" => round($position, 2),
        "duration" => round($duration, 2),
        "updated_at" => gmdate("c")
    ];
}

function cw_open_data_file(string $path)
{
    $directory = dirname($path);

    if (!is_dir($directory) || !is_writable($directory)) {
        cw_send_json(["error" => "The data folder is not writable."], 500);
    }

    $handle = fopen($path, "c+");
    if ($handle === false) {
        cw_send_json(["error" => "Unable to open the Continue Watching data file."], 500);
    }

    if (!flock($handle, LOCK_EX)) {
        fclose($handle);
        cw_send_json(["error" => "Unable to access the Continue Watching data file."], 500);
    }

    $contents = stream_get_contents($handle);
    $data = json_decode($contents ?: "{}", true);

    if (!is_array($data)) {
        $data = [];
    }

    return [$handle, $data];
}

function cw_release($handle): void
{
    flock($handle, LOCK_UN);
    fclose($handle);
}

function cw_save_and_close($handle, array $data): void
{
    $json = json_encode(
        $data,
        JSON_PRETTY_PRINT
            | JSON_UNESCAPED_SLASHES
            | JSON_UNESCAPED_UNICODE
            | JSON_INVALID_UTF8_SUBSTITUTE
    );

    if ($json === false) {
        cw_release($handle);
        cw_send_json(["error" => "Unable to encode the Continue Watching data."], 500);
    }

    rewind($handle);
    ftruncate($handle, 0);

    if (fwrite($handle, $json) === false) {
        cw_release($handle);
        cw_send_json(["error" => "Unable to save the Continue Watching data."], 500);
    }

    fflush($handle);
    cw_release($handle);
}

/* Newest first, without hidden movies, at most 20. */
function cw_visible_list(array $entries, array $hidden): array
{
    $entries = array_values(array_filter(
        $entries,
        static fn($entry) => is_array($entry)
            && isset($entry["id"])
            && !isset($hidden[(string) $entry["id"]])
    ));

    usort(
        $entries,
        static fn($a, $b) => strcmp((string) ($b["updated_at"] ?? ""), (string) ($a["updated_at"] ?? ""))
    );

    return array_slice($entries, 0, CW_MAX_ENTRIES);
}

if (($_SESSION["logged_in"] ?? false) !== true) {
    cw_send_json(["error" => "Please log in to use Continue Watching."], 401);
}

$username = $_SESSION["username"] ?? "";
if (!is_string($username) || trim($username) === "") {
    cw_send_json(["error" => "Your account session is missing a username."], 401);
}

$username = trim($username);

// Release the session lock so the 5-second saves never block other requests.
if (session_status() === PHP_SESSION_ACTIVE) {
    session_write_close();
}

$method = $_SERVER["REQUEST_METHOD"] ?? "GET";

if ($method !== "GET" && $method !== "POST") {
    cw_send_json(["error" => "Unsupported request method."], 405);
}

$input = [];

if ($method === "POST") {
    // Blocks plain cross-site form posts. fetch() and sendBeacon() both send JSON.
    $contentType = strtolower((string) ($_SERVER["CONTENT_TYPE"] ?? ""));
    if (!str_contains($contentType, "application/json")) {
        cw_send_json(["error" => "Requests must be sent as JSON."], 415);
    }

    $input = json_decode(file_get_contents("php://input"), true);
    if (!is_array($input)) {
        cw_send_json(["error" => "Invalid request body."], 400);
    }
}

$hidden = cw_hidden_ids();
$dataFile = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "continue_watching.json";
[$handle, $all] = cw_open_data_file($dataFile);

if (!isset($all[$username]) || !is_array($all[$username])) {
    $all[$username] = [];
}

$current = array_values($all[$username]);

if ($method === "GET") {
    cw_release($handle);
    cw_send_json(["success" => true, "items" => cw_visible_list($current, $hidden)]);
}

$action = $input["action"] ?? "";

if ($action === "save") {
    $entry = cw_clean_entry($input["movie"] ?? null);

    if (is_string($entry)) {
        cw_release($handle);
        cw_send_json(["error" => $entry], 400);
    }

    if (isset($hidden[$entry["id"]])) {
        cw_release($handle);
        cw_send_json(["error" => "This movie is not available."], 404);
    }

    // One entry per movie ID: drop the old one first.
    $current = array_values(array_filter(
        $current,
        static fn($saved) => (string) ($saved["id"] ?? "") !== $entry["id"]
    ));

    $completed = ($input["completed"] ?? false) === true
        || $entry["position"] / $entry["duration"] >= CW_COMPLETE_RATIO;

    if (!$completed) {
        $current[] = $entry;
    }

    $current = cw_visible_list($current, []);
    $all[$username] = $current;
    cw_save_and_close($handle, $all);

    cw_send_json([
        "success" => true,
        "completed" => $completed,
        "items" => cw_visible_list($current, $hidden)
    ]);
}

if ($action === "remove") {
    $id = cw_clean_text($input["id"] ?? "", 80);
    if ($id === "" || !preg_match('/^[a-zA-Z0-9_-]+$/', $id)) {
        cw_release($handle);
        cw_send_json(["error" => "A valid movie ID is required."], 400);
    }

    $current = array_values(array_filter(
        $current,
        static fn($saved) => (string) ($saved["id"] ?? "") !== (string) $id
    ));

    $all[$username] = $current;
    cw_save_and_close($handle, $all);

    cw_send_json(["success" => true, "items" => cw_visible_list($current, $hidden)]);
}

cw_release($handle);
cw_send_json(["error" => "Unsupported action."], 400);
