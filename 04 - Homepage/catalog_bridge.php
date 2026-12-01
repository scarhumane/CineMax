<?php

/* Lets the homepage show movies that admins added in the dashboard.*/

function cinemax_catalog_movies(): array
{
    $file = __DIR__ . "/../03 - Data/admin_movies.json";

    if (!is_readable($file)) {
        return [];
    }

    $handle = fopen($file, "rb");
    if ($handle === false) {
        return [];
    }

    flock($handle, LOCK_SH);
    $raw = (string) stream_get_contents($handle);
    flock($handle, LOCK_UN);
    fclose($handle);

    $data = json_decode($raw, true);
    $movies = [];

    foreach (is_array($data["movies"] ?? null) ? $data["movies"] : [] as $movie) {
        if (is_array($movie) && cinemax_catalog_tmdb_id($movie["id"] ?? null) !== null) {
            $movies[] = $movie;
        }
    }

    return $movies;
}

function cinemax_catalog_tmdb_id(mixed $id): ?int
{
    if (is_string($id) || is_int($id)) {
        $id = trim((string) $id);
        if (preg_match('/^(?:tmdb-)?([1-9][0-9]{0,7})$/i', $id, $match)) {
            return (int) $match[1];
        }
    }

    return null;
}

function cinemax_catalog_find(int $id): ?array
{
    foreach (cinemax_catalog_movies() as $movie) {
        if (cinemax_catalog_tmdb_id($movie["id"] ?? null) === $id) {
            return $movie;
        }
    }

    return null;
}

function cinemax_tmdb_image_path(mixed $url): string
{
    if (is_string($url)
        && preg_match('#^https://image\.tmdb\.org/t/p/(?:w\d+|original)(/[A-Za-z0-9._/-]+)$#', $url, $match)) {
        return $match[1];
    }

    return "";
}

function cinemax_youtube_key(mixed $url): string
{
    if (is_string($url) && preg_match('#/embed/([A-Za-z0-9_-]{11})$#', $url, $match)) {
        return $match[1];
    }

    return "";
}

function cinemax_catalog_trailer(array $movie): ?array
{
    $key = cinemax_youtube_key($movie["youtube_url"] ?? "");

    return $key === ""
        ? null
        : ["site" => "YouTube", "type" => "Trailer", "official" => true, "key" => $key, "name" => "Trailer"];
}

function cinemax_catalog_to_tmdb(array $movie): array
{
    $id = cinemax_catalog_tmdb_id($movie["id"] ?? null);
    if ($id === null) {
        throw new InvalidArgumentException("Catalog movie has an invalid TMDB ID.");
    }

    $year = (string) ($movie["year"] ?? "");
    $crew = [];
    $cast = [];
    $genres = [];

    $director = trim((string) ($movie["director"] ?? ""));
    if ($director !== "") {
        $crew[] = [
            "job"          => "Director",
            "name"         => $director,
            "profile_path" => cinemax_tmdb_image_path($movie["director_photo"] ?? ""),
        ];
    }

    foreach (is_array($movie["cast"] ?? null) ? $movie["cast"] : [] as $person) {
        if (is_array($person) && is_string($person["name"] ?? null)) {
            $cast[] = [
                "name"         => $person["name"],
                "character"    => "",
                "profile_path" => cinemax_tmdb_image_path($person["photo"] ?? ""),
            ];
        }
    }

    foreach (is_array($movie["genres"] ?? null) ? $movie["genres"] : [] as $genre) {
        if (is_string($genre) && $genre !== "") {
            $genres[] = ["id" => 0, "name" => $genre];
        }
    }

    $trailer = cinemax_catalog_trailer($movie);

    return [
        "id"             => $id,
        "title"          => (string) ($movie["title"] ?? "Untitled"),
        "release_date"   => preg_match('/^\d{4}$/', $year) ? $year . "-01-01" : "",
        "overview"       => (string) ($movie["description"] ?? ""),
        "vote_average"   => 0,
        "poster_path"    => cinemax_tmdb_image_path($movie["poster"] ?? ""),
        "backdrop_path"  => cinemax_tmdb_image_path($movie["backdrop"] ?? ""),
        "genres"         => $genres,
        "credits"        => ["cast" => $cast, "crew" => $crew],
        "videos"         => ["results" => $trailer ? [$trailer] : []],
        "runtime"        => null,
        "watch_providers" => null,
        "media_type"     => "movie",
    ];
}

/* ---------- Movies an admin has hidden from the site ---------- */

// IDs of TMDB movies hidden in the admin dashboard, as [id => true].
function cinemax_hidden_movie_ids(): array
{
    $file = __DIR__ . "/../03 - Data/hidden_movies.json";
    $data = is_readable($file) ? json_decode((string) file_get_contents($file), true) : null;
    $ids = [];

    foreach (is_array($data["movies"] ?? null) ? $data["movies"] : [] as $movie) {
        if (is_array($movie) && isset($movie["id"])) {
            $ids[(string) $movie["id"]] = true;
        }
    }

    return $ids;
}

// Takes a list of movies and drops the hidden ones.
function cinemax_remove_hidden(array $items, array $hidden): array
{
    return array_values(array_filter(
        $items,
        static function ($item) use ($hidden): bool {
            if (!is_array($item)) {
                return true;
            }

            $id = (string) ($item["id"] ?? "");
            $tmdbId = preg_replace('/^tmdb-/i', "", $id) ?? $id;

            return !isset($hidden[$id]) && !isset($hidden[$tmdbId]);
        }
    ));
}
