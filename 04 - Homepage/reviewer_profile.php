<?php

require_once __DIR__ . "/functions.php";
start_session();
header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store, no-cache, must-revalidate");

function reviewer_profile_respond(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

if (($_SESSION["logged_in"] ?? false) !== true || current_user_is_admin()) {
    reviewer_profile_respond(["error" => "Please sign in with a CineMax account to view profiles."], 401);
}

$profileId = $_GET["profile_id"] ?? "";
if (!is_string($profileId) || !preg_match('/^[a-f0-9]{64}$/', $profileId)) {
    reviewer_profile_respond(["error" => "That reviewer profile could not be found."], 400);
}

$usersPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "users.json";
$data = is_readable($usersPath) ? json_decode((string) file_get_contents($usersPath), true) : null;
if (!is_array($data) || !is_array($data["users"] ?? null)) {
    reviewer_profile_respond(["error" => "Account profiles are unavailable right now."], 500);
}

foreach ($data["users"] as $user) {
    if (!is_array($user)) continue;
    $username = strtolower(trim((string) ($user["username"] ?? "")));
    if ($username === "" || !hash_equals($profileId, hash("sha256", $username))) continue;

    $planValue = strtolower(preg_replace('/[^a-z]/', '', (string) ($user["subscription_plan"] ?? $user["plan"] ?? "")));
    $plan = match ($planValue) {
        "basic", "cinemaxbasic" => "CineMax Basic",
        "plus", "cineplus", "cinemaxplus" => "CineMax Plus",
        "ultimate", "cinemaxultimate" => "CineMax Ultimate",
        default => "CineMax member",
    };
    $photo = (string) ($user["profile_photo"] ?? "");
    if (!preg_match('#^\.\./03 - Data/profile_photos/[a-f0-9]{32}\.(?:jpg|png|webp)$#', $photo)) {
        $photo = "";
    }
    $banner = (string) ($user["profile_banner"] ?? "");
    if (!preg_match('#^\.\./03 - Data/profile_photos/[a-f0-9]{32}\.(?:jpg|png|webp)$#', $banner)) {
        $banner = "";
    }
    $favoriteGenres = is_array($user["favorite_genres"] ?? null)
        ? array_values(array_filter($user["favorite_genres"], "is_string"))
        : [];
    $mostWatchedGenres = [];
    $historyPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "watched_genres.json";
    $history = is_readable($historyPath) ? json_decode((string) file_get_contents($historyPath), true) : null;
    $watchedMovies = is_array($history) && is_array($history[$username] ?? null) ? $history[$username] : [];
    $genreCounts = [];
    foreach ($watchedMovies as $genres) {
        if (!is_array($genres)) continue;
        foreach (array_unique($genres) as $genre) {
            if (is_string($genre)) $genreCounts[$genre] = ($genreCounts[$genre] ?? 0) + 1;
        }
    }
    uksort($genreCounts, static fn(string $first, string $second): int => ($genreCounts[$second] <=> $genreCounts[$first]) ?: strcasecmp($first, $second));
    $mostWatchedGenres = array_slice(array_keys($genreCounts), 0, 3);

    $collections = [];
    $collectionsPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "collections.json";
    $collectionsData = is_readable($collectionsPath) ? json_decode((string) file_get_contents($collectionsPath), true) : null;
    $userCollections = is_array($collectionsData) && is_array($collectionsData[$username] ?? null)
        ? $collectionsData[$username]
        : [];
    $catalogPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "admin_movies.json";
    $catalogData = is_readable($catalogPath) ? json_decode((string) file_get_contents($catalogPath), true) : null;
    $moviesById = [];
    foreach (is_array($catalogData["movies"] ?? null) ? $catalogData["movies"] : [] as $movie) {
        if (!is_array($movie) || !isset($movie["id"])) continue;
        $poster = trim((string) ($movie["poster"] ?? ""));
        $posterParts = parse_url($poster);
        $validPoster = is_array($posterParts)
            && in_array($posterParts["scheme"] ?? "", ["http", "https"], true)
            && filter_var($poster, FILTER_VALIDATE_URL) !== false;
        if (!$validPoster && !preg_match('/^[a-zA-Z0-9_./ -]+\.(?:avif|gif|jpe?g|png|webp)$/i', $poster)) {
            $poster = "";
        }
        $moviesById[(string) $movie["id"]] = [
            "id" => (string) $movie["id"],
            "title" => trim((string) ($movie["title"] ?? "Untitled")),
            "poster" => $poster,
        ];
    }
    foreach ($userCollections as $collection) {
        if (!is_array($collection)) continue;
        $coverFilename = (string) ($collection["cover_image"] ?? "");
        $coverImage = preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $coverFilename)
            ? "../03 - Data/collection_covers/" . $coverFilename
            : "";
        $movies = [];
        foreach (is_array($collection["movie_ids"] ?? null) ? $collection["movie_ids"] : [] as $movieId) {
            $movie = $moviesById[(string) $movieId] ?? null;
            if ($movie !== null) $movies[] = $movie;
        }
        $collections[] = [
            "name" => trim((string) ($collection["name"] ?? "Untitled collection")),
            "description" => trim((string) ($collection["description"] ?? "")),
            "cover_image" => $coverImage,
            "movies" => $movies,
        ];
    }

    reviewer_profile_respond([
        "success" => true,
        "profile" => [
            "name" => trim((string) ($user["display_name"] ?? "")) ?: (string) ($user["username"] ?? "CineMax member"),
            "photo" => $photo,
            "banner" => $banner,
            "plan" => $plan,
            "favorite_genres" => $favoriteGenres,
            "most_watched_genres" => $mostWatchedGenres,
            "collections" => $collections,
        ],
    ]);
}

reviewer_profile_respond(["error" => "That reviewer profile could not be found."], 404);
