<?php

require_once __DIR__ . "/functions.php";
start_session();
header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store, no-cache, must-revalidate");

function watched_genres_respond(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

if (($_SESSION["logged_in"] ?? false) !== true || !in_array(current_user_plan_key(), ["basic", "plus", "ultimate"], true)) {
    watched_genres_respond(["error" => "Please sign in with an active CineMax plan."], 403);
}
if (($_SERVER["REQUEST_METHOD"] ?? "GET") !== "POST") {
    header("Allow: POST");
    watched_genres_respond(["error" => "Unsupported request method."], 405);
}

$input = json_decode((string) file_get_contents("php://input"), true);
$movieId = is_array($input) && is_string($input["movie_id"] ?? null) ? $input["movie_id"] : "";
$genres = is_array($input) && is_array($input["genres"] ?? null) ? $input["genres"] : [];
$validGenres = ["Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy", "History", "Horror", "Music", "Mystery", "Romance", "Science Fiction", "TV Movie", "Thriller", "War", "Western"];
if (!preg_match('/^[A-Za-z0-9_-]{1,80}$/', $movieId)) {
    watched_genres_respond(["error" => "Invalid movie."], 400);
}
$genres = array_values(array_unique(array_filter($genres, static fn($genre): bool => is_string($genre) && in_array($genre, $validGenres, true))));
if (!$genres) {
    watched_genres_respond(["error" => "No valid movie genres were provided."], 400);
}

$username = strtolower(trim((string) ($_SESSION["username"] ?? "")));
$path = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "watched_genres.json";
$handle = @fopen($path, "c+");
if ($handle === false || !flock($handle, LOCK_EX)) {
    if (is_resource($handle)) fclose($handle);
    watched_genres_respond(["error" => "Unable to save your viewing history."], 500);
}
$data = json_decode((string) stream_get_contents($handle), true);
if (!is_array($data)) $data = [];
if (!is_array($data[$username] ?? null)) $data[$username] = [];
$data[$username][$movieId] = $genres;
$json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
rewind($handle);
if ($json === false || !ftruncate($handle, 0) || fwrite($handle, $json) !== strlen($json) || !fflush($handle)) {
    flock($handle, LOCK_UN);
    fclose($handle);
    watched_genres_respond(["error" => "Unable to save your viewing history."], 500);
}
flock($handle, LOCK_UN);
fclose($handle);
watched_genres_respond(["success" => true, "top_genres" => current_user_top_genres()]);
