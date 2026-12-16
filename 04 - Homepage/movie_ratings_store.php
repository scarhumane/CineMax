<?php

function cinemax_movie_ratings_file(): string
{
    return dirname(__DIR__)
        . DIRECTORY_SEPARATOR . "03 - Data"
        . DIRECTORY_SEPARATOR . "movie_ratings.json";
}

function cinemax_read_movie_ratings($handle): array
{
    rewind($handle);
    $contents = stream_get_contents($handle);

    if ($contents === false) {
        throw new RuntimeException("Unable to read movie rating data.");
    }

    if ($contents === "") {
        return [];
    }

    $data = json_decode($contents, true);
    if (!is_array($data) || !isset($data["ratings"]) || !is_array($data["ratings"])) {
        throw new RuntimeException("Movie rating data contains invalid JSON.");
    }

    return array_values($data["ratings"]);
}

function cinemax_get_movie_rating_records(): array
{
    $file = cinemax_movie_ratings_file();
    if (!file_exists($file)) {
        return [];
    }

    $handle = fopen($file, "rb");
    if ($handle === false) {
        throw new RuntimeException("Unable to open movie rating data.");
    }

    if (!flock($handle, LOCK_SH)) {
        fclose($handle);
        throw new RuntimeException("Unable to lock movie rating data.");
    }

    try {
        return cinemax_read_movie_ratings($handle);
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function cinemax_get_user_movie_ratings(string $username): array
{
    $ratings = [];
    foreach (cinemax_get_movie_rating_records() as $record) {
        if (
            is_array($record)
            && ($record["username"] ?? null) === $username
            && is_string($record["movie_id"] ?? null)
            && is_numeric($record["rating"] ?? null)
        ) {
            $ratings[$record["movie_id"]] = (int) $record["rating"];
        }
    }

    return $ratings;
}

function cinemax_save_user_movie_ratings(string $username, array $newRatings): array
{
    $file = cinemax_movie_ratings_file();
    $directory = dirname($file);

    if (!is_dir($directory) || !is_writable($directory)) {
        throw new RuntimeException("The movie rating data folder is not writable.");
    }

    $handle = fopen($file, "c+");
    if ($handle === false) {
        throw new RuntimeException("Unable to open movie rating data.");
    }

    if (!flock($handle, LOCK_EX)) {
        fclose($handle);
        throw new RuntimeException("Unable to lock movie rating data.");
    }

    try {
        $records = cinemax_read_movie_ratings($handle);

        foreach ($newRatings as $movieId => $rating) {
            $found = false;
            foreach ($records as &$record) {
                if (
                    is_array($record)
                    && ($record["username"] ?? null) === $username
                    && (string) ($record["movie_id"] ?? "") === (string) $movieId
                ) {
                    $record["rating"] = $rating;
                    $record["updated_at"] = date("c");
                    $found = true;
                    break;
                }
            }
            unset($record);

            if (!$found) {
                $records[] = [
                    "movie_id" => (string) $movieId,
                    "username" => $username,
                    "rating" => $rating,
                    "updated_at" => date("c")
                ];
            }
        }

        $json = json_encode(
            ["ratings" => $records],
            JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE
        );
        if ($json === false) {
            throw new RuntimeException("Unable to encode movie rating data.");
        }

        rewind($handle);
        if (!ftruncate($handle, 0)) {
            throw new RuntimeException("Unable to prepare movie rating data for saving.");
        }

        $written = fwrite($handle, $json);
        if ($written !== strlen($json) || !fflush($handle)) {
            throw new RuntimeException("Unable to save movie rating data.");
        }

        return cinemax_ratings_from_records($records, $username);
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

function cinemax_ratings_from_records(array $records, string $username): array
{
    $ratings = [];
    foreach ($records as $record) {
        if (
            is_array($record)
            && ($record["username"] ?? null) === $username
            && is_string($record["movie_id"] ?? null)
            && is_numeric($record["rating"] ?? null)
        ) {
            $ratings[$record["movie_id"]] = (int) $record["rating"];
        }
    }

    return $ratings;
}

function cinemax_normalize_movie_rating_id(mixed $value): string
{
    $movieId = trim((string) $value);
    if (preg_match('/^(?:tmdb[-_:])?([0-9]+)$/i', $movieId, $match)) {
        return $match[1];
    }

    return $movieId;
}

function cinemax_get_community_movie_reviews(): array
{
    $directory = dirname(__DIR__)
        . DIRECTORY_SEPARATOR . "04 - Homepage"
        . DIRECTORY_SEPARATOR . "reviews.json";

    if (!is_dir($directory)) {
        return [];
    }

    $files = glob($directory . DIRECTORY_SEPARATOR . "movie_*.json");
    if ($files === false) {
        throw new RuntimeException("Unable to list community movie reviews.");
    }

    $movies = [];
    foreach ($files as $file) {
        if (!preg_match('/^movie_([0-9]+)\.json$/', basename($file), $match)) {
            continue;
        }

        $handle = fopen($file, "rb");
        if ($handle === false) {
            throw new RuntimeException("Unable to open community movie reviews.");
        }

        try {
            if (!flock($handle, LOCK_SH)) {
                throw new RuntimeException("Unable to lock community movie reviews.");
            }

            $contents = stream_get_contents($handle);
            flock($handle, LOCK_UN);
            if ($contents === false) {
                throw new RuntimeException("Unable to read community movie reviews.");
            }
        } finally {
            fclose($handle);
        }

        $reviews = json_decode($contents, true);
        if (!is_array($reviews)) {
            throw new RuntimeException("Community movie reviews contain invalid JSON.");
        }

        foreach ($reviews as $review) {
            if (!is_array($review) || !is_string($review["user_key"] ?? null)) {
                continue;
            }

            $userKey = strtolower($review["user_key"]);
            $rating = filter_var($review["rating"] ?? null, FILTER_VALIDATE_INT);
            if (!preg_match('/^[a-f0-9]{64}$/', $userKey) || $rating === false || $rating < 1 || $rating > 5) {
                continue;
            }

            $movieId = $match[1];
            $title = trim((string) ($review["movie_title"] ?? ""));
            if (!isset($movies[$movieId])) {
                $movies[$movieId] = ["title" => "", "ratings" => []];
            }
            if ($title !== "") {
                $movies[$movieId]["title"] = $title;
            }
            $movies[$movieId]["ratings"][$userKey] = $rating;
        }
    }

    return $movies;
}

function cinemax_mark_reviewed_movies(array $movies, array $communityReviews): array
{
    foreach ($movies as &$movie) {
        if (!is_array($movie)) {
            continue;
        }

        $movieId = cinemax_normalize_movie_rating_id($movie["id"] ?? "");
        $movie["is_reviewed"] = $movieId !== ""
            && !empty($communityReviews[$movieId]["ratings"]);
    }
    unset($movie);

    return $movies;
}

function cinemax_movies_with_average_ratings(array $movies, bool $markReviewedMovies = false): array
{
    $ratingsByMovie = [];
    foreach (cinemax_get_movie_rating_records() as $record) {
        if (
            !is_array($record)
            || !is_string($record["movie_id"] ?? null)
            || !is_string($record["username"] ?? null)
            || !is_numeric($record["rating"] ?? null)
        ) {
            continue;
        }

        $rating = (float) $record["rating"];
        if ($rating < 1 || $rating > 5) {
            continue;
        }

        $movieId = cinemax_normalize_movie_rating_id($record["movie_id"]);
        $username = trim($record["username"]);
        if ($movieId === "" || $username === "") {
            continue;
        }

        $userKey = hash("sha256", strtolower($username));
        $ratingsByMovie[$movieId][$userKey] = $rating;
    }

    $communityReviews = cinemax_get_community_movie_reviews();
    foreach ($communityReviews as $movieId => $reviewData) {
        foreach ($reviewData["ratings"] as $userKey => $rating) {
            $ratingsByMovie[$movieId][$userKey] = $rating;
        }
    }

    if ($markReviewedMovies) {
        $movies = cinemax_mark_reviewed_movies($movies, $communityReviews);
    }

    $totals = [];
    foreach ($ratingsByMovie as $movieId => $ratings) {
        $totals[$movieId] = [
            "sum" => array_sum($ratings),
            "count" => count($ratings),
        ];
    }

    foreach ($movies as &$movie) {
        if (!is_array($movie)) {
            continue;
        }

        $movieId = cinemax_normalize_movie_rating_id($movie["id"] ?? "");
        $total = $totals[$movieId] ?? null;
        $movie["rating"] = $total
            ? round($total["sum"] / $total["count"], 1)
            : 0;
        $movie["rating_count"] = $total["count"] ?? 0;
    }
    unset($movie);

    return $movies;
}
