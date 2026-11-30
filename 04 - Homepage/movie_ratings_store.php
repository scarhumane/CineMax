<?php

function cinemax_movies_with_average_ratings(array $movies): array
{
    $reviewsDirectory = __DIR__ . "/reviews.json";

    foreach ($movies as &$movie) {
        if (!is_array($movie)) {
            continue;
        }

        $movie["rating"] = 0;
        $movie["rating_count"] = 0;

        $id = $movie["id"] ?? null;
        if (
            (!is_string($id) && !is_int($id))
            || !preg_match('/^[1-9][0-9]{0,7}$/', (string) $id)
        ) {
            continue;
        }

        $reviewFile = $reviewsDirectory . "/movie_" . $id . ".json";
        if (!is_file($reviewFile)) {
            continue;
        }

        $handle = fopen($reviewFile, "rb");
        if ($handle === false) {
            throw new RuntimeException("Unable to open review data for movie " . $id . ".");
        }

        try {
            if (!flock($handle, LOCK_SH)) {
                throw new RuntimeException("Unable to lock review data for movie " . $id . ".");
            }

            $contents = stream_get_contents($handle);
            flock($handle, LOCK_UN);
        } finally {
            fclose($handle);
        }

        if ($contents === false) {
            throw new RuntimeException("Unable to read review data for movie " . $id . ".");
        }

        $reviews = json_decode($contents, true);
        if (!is_array($reviews)) {
            throw new RuntimeException("Review data for movie " . $id . " is invalid.");
        }

        $ratingTotal = 0;
        $ratingCount = 0;

        foreach ($reviews as $review) {
            if (!is_array($review)) {
                continue;
            }

            $rating = filter_var($review["rating"] ?? null, FILTER_VALIDATE_INT);
            if ($rating !== false && $rating >= 1 && $rating <= 5) {
                $ratingTotal += $rating;
                $ratingCount++;
            }
        }

        if ($ratingCount > 0) {
            $movie["rating"] = round($ratingTotal / $ratingCount, 1);
            $movie["rating_count"] = $ratingCount;
        }
    }
    unset($movie);

    return $movies;
}
