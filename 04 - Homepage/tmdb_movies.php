<?php

require_once __DIR__ . "/tmdb_api.php";
require_once __DIR__ . "/catalog_bridge.php";

if (session_status() === PHP_SESSION_ACTIVE) {
    session_write_close();
}

header("Content-Type: application/json; charset=utf-8");

function sendJson(array $payload, int $status = 200, int $maxAge = 600): void
{
    http_response_code($status);

    // TMDB data is not personal, so the browser may reuse successful
    // responses for a few minutes. Errors are never cached.
    header(
        "Cache-Control: " . (
            $status !== 200
                ? "no-store"
                : ($maxAge > 0 ? "private, max-age=" . $maxAge : "no-cache")
        )
    );

    try {
        echo json_encode(
            $payload,
            JSON_UNESCAPED_SLASHES
                | JSON_UNESCAPED_UNICODE
                | JSON_INVALID_UTF8_SUBSTITUTE
                | JSON_THROW_ON_ERROR
        );
    } catch (JsonException $error) {
        error_log(
            "Unable to encode TMDB response: " . $error->getMessage()
        );

        header("Cache-Control: no-store");
        http_response_code(500);
        echo '{"error":"Unable to encode the movie service response."}';
    }
}

$type = $_GET["type"] ?? "trending";

if (!is_string($type)) {
    sendJson(["error" => "Invalid request type."], 400);
    exit;
}

$pageValue = $_GET["page"] ?? "1";
$page = filter_var($pageValue, FILTER_VALIDATE_INT);

if ($page === false || $page < 1 || $page > 500) {
    sendJson(
        ["error" => "Page must be an integer from 1 to 500."],
        400
    );
    exit;
}

$queryValue = $_GET["query"] ?? "";

if (!is_string($queryValue)) {
    sendJson(["error" => "Query must be a string."], 400);
    exit;
}

$query = trim($queryValue);

if (strlen($query) > 200) {
    sendJson(
        ["error" => "Query must be 200 characters or fewer."],
        400
    );
    exit;
}

$personIdValue = $_GET["person_id"] ?? $_GET["id"] ?? "";
$personId = filter_var($personIdValue, FILTER_VALIDATE_INT);

$movieIdValue = $_GET["movie_id"] ?? $_GET["id"] ?? "";
$movieId = filter_var($movieIdValue, FILTER_VALIDATE_INT);

$genreValue = $_GET["genre"] ?? "";
$genre = is_string($genreValue) && preg_match('/^\d+(?:,\d+)*$/', $genreValue)
    ? $genreValue
    : "";
$from = $_GET["from"] ?? "";
$to = $_GET["to"] ?? "";

if (
    $type === "discover" &&
    $genre === ""
) {
    sendJson(
        ["error" => "A valid movie genre is required."],
        400
    );
    exit;
}

// Movies an admin has hidden. A direct request for one is refused.
$hidden = cinemax_hidden_movie_ids();

if (
    in_array($type, ["movie", "videos"], true)
    && $movieId !== false
    && isset($hidden[(string) $movieId])
) {
    sendJson(["error" => "This movie is not available."], 404);
    exit;
}

// Never let the browser reuse these, so admin changes show up on the next refresh.
$maxAge = in_array($type, ["search", "movie", "videos"], true) ? 0 : 600;

// Uses the admin's title and synopsis in place of TMDB's.
function applyCatalogText(array $item, array $catalogMovie): array
{
    foreach (["title" => "title", "description" => "overview"] as $from => $to) {
        $value = trim((string) ($catalogMovie[$from] ?? ""));

        if ($value !== "") {
            $item[$to] = $value;
        }
    }

    return $item;
}

switch ($type) {
    case "catalog":
        // Movies added in the admin dashboard. Never cached, so new ones show up at once.
        $maxAge = 0;
        $result = [
            "results" => array_map(
                "cinemax_catalog_to_tmdb",
                array_reverse(cinemax_catalog_movies())
            )
        ];
        break;

    case "trending":
        $result = getTrendingMovies();
        break;

    case "popular":
        $result = getPopularMovies($page);
        break;

    case "top-rated":
        $result = getTopRatedMovies($page);
        break;

    case "tv-top-rated":
        $result = getTopRatedTV($page);
        break;

    case "new-releases":
        if (!is_string($from) || !is_string($to) || !DateTime::createFromFormat("!Y-m-d", $from) || !DateTime::createFromFormat("!Y-m-d", $to)) {
            sendJson(["error" => "A valid release date range is required."], 400);
            exit;
        }
        $result = getNewReleases($from, $to, $page);
        break;

    case "upcoming":
        $result = getUpcomingMovies($page);
        break;

    case "tv-binge":
        $result = getBingeWorthyTV($page);
        break;

    case "discover":
        $result = discoverMovies($genre, $page);
        break;

    case "search":
        $result = $query === ""
            ? ["results" => []]
            : searchMovies($query, $page);

        if ($query !== "" && is_array($result["results"] ?? null)) {
            $catalog = [];

            foreach (array_reverse(cinemax_catalog_movies()) as $catalogMovie) {
                $catalogId = cinemax_catalog_tmdb_id($catalogMovie["id"] ?? null);
                if ($catalogId !== null) {
                    $catalog[$catalogId] = $catalogMovie;
                }
            }

            $adminMatches = [];
            $otherResults = [];
            $found = [];

            // TMDB results that are also in the admin catalog get the admin's
            // details and move to the top.
            foreach ($result["results"] as $item) {
                $id = (int) ($item["id"] ?? 0);

                if (isset($catalog[$id])) {
                    $adminMatches[] = applyCatalogText($item, $catalog[$id]);
                    $found[$id] = true;
                } else {
                    $otherResults[] = $item;
                }
            }

            // Admin movies that TMDB didn't return, matched by the admin's title.
            if ($page === 1) {
                foreach ($catalog as $id => $catalogMovie) {
                    $catalogTitle = (string) ($catalogMovie["title"] ?? "");
                    $titleMatchesQuery = function_exists("mb_stripos")
                        ? mb_stripos($catalogTitle, $query, 0, "UTF-8") !== false
                        : stripos($catalogTitle, $query) !== false;

                    if (!isset($found[$id]) && $titleMatchesQuery) {
                        $adminMatches[] = cinemax_catalog_to_tmdb($catalogMovie);
                    }
                }
            }

            $result["results"] = array_merge($adminMatches, $otherResults);
        }
        break;

    case "genres":
        $result = getMovieGenres();
        break;

    case "people":
        $result = $query === ""
            ? getPopularPeople($page)
            : searchPeople($query, $page);
        break;

    case "person":
        if ($personId === false || $personId <= 0) {
            sendJson(
                ["error" => "A valid person ID is required."],
                400
            );
            exit;
        }

        $person = getPersonDetails($personId);

        if (isset($person["error"])) {
            $result = $person;
            break;
        }

        $credits = getPersonMovieCredits($personId);

        if (isset($credits["error"])) {
            $result = $credits;
            break;
        }

        $tvCredits = getPersonTVCredits($personId);

        $result = [
            "person" => $person,
            "credits" => $credits,
            "tv_credits" => !isset($tvCredits["error"]) ? $tvCredits : ["cast" => [], "crew" => []]
        ];

        break;

    case "movie":
        if ($movieId === false || $movieId <= 0) {
            sendJson(
                ["error" => "A valid movie ID is required."],
                400
            );
            exit;
        }

        $catalogMovie = cinemax_catalog_find($movieId);
        $result = getMovieDetails($movieId);

        if (isset($result["error"])) {
            // TMDB doesn't know this movie (manual admin entry): use the catalog copy.
            if ($catalogMovie !== null) {
                $result = cinemax_catalog_to_tmdb($catalogMovie);
                $maxAge = 0;
            }
        } else {
            $providerData = getMovieWatchProviders($movieId);

            $result["watch_providers"] = !isset($providerData["error"])
                ? ($providerData["results"]["PH"] ?? null)
                : null;

            if ($catalogMovie !== null) {
                $result = applyCatalogText($result, $catalogMovie);

                // The admin's trailer replaces TMDB's trailers.
                $catalogTrailer = cinemax_catalog_trailer($catalogMovie);
                if ($catalogTrailer !== null) {
                    $result["videos"]["results"] = [$catalogTrailer];
                }
            }
        }

        break;

    case "videos":
        if ($movieId === false || $movieId <= 0) {
            sendJson(
                ["error" => "A valid movie ID is required."],
                400
            );
            exit;
        }

        // Used by the featured banner. The admin's trailer comes first here too.
        $catalogMovie = cinemax_catalog_find($movieId);
        $catalogTrailer = $catalogMovie === null ? null : cinemax_catalog_trailer($catalogMovie);

        if ($catalogTrailer !== null) {
            $result = [
                "id" => $movieId,
                "videos" => ["results" => [$catalogTrailer]]
            ];
            break;
        }

        $details = getMovieDetails($movieId);

        $result = isset($details["error"])
            ? $details
            : [
                "id" => $details["id"] ?? $movieId,
                "videos" => [
                    "results" => $details["videos"]["results"] ?? []
                ]
            ];

        break;

    case "tv":
        if ($movieId === false || $movieId <= 0) {
            sendJson(["error" => "A valid TV show ID is required."], 400);
            exit;
        }

        $result = getTVDetails($movieId);
        break;

    default:
        sendJson(
            ["error" => "Unsupported request type."],
            400
        );
        exit;
}

// Take hidden movies out of lists, search results, recommendations and filmographies.
if ($hidden && !in_array($type, ["tv-top-rated", "tv-binge", "tv", "catalog", "genres", "people"], true)) {
    if (is_array($result["results"] ?? null)) {
        $result["results"] = cinemax_remove_hidden($result["results"], $hidden);
    }

    if (is_array($result["recommendations"]["results"] ?? null)) {
        $result["recommendations"]["results"] = cinemax_remove_hidden($result["recommendations"]["results"], $hidden);
    }

    if ($type === "person") {
        foreach (["cast", "crew"] as $part) {
            if (is_array($result["credits"][$part] ?? null)) {
                $result["credits"][$part] = cinemax_remove_hidden($result["credits"][$part], $hidden);
            }
        }
    }
}

$status = $result["_status"] ?? 200;
unset($result["_status"]);

if (isset($result["error"]) && $status === 200) {
    $status = 502;
}

sendJson($result, $status, $maxAge);
