<?php

require_once __DIR__ . "/functions.php";

start_session();
header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store, no-cache, must-revalidate");

function collections_respond(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

if (($_SESSION["logged_in"] ?? false) !== true) {
    collections_respond(["error" => "Please log in to access personal collections."], 401);
}
if (($_SESSION["role"] ?? "") === "admin") {
    collections_respond(["error" => "Administrator accounts cannot access personal collections."], 403);
}

$username = strtolower(trim((string) ($_SESSION["username"] ?? "")));
if ($username === "") {
    collections_respond(["error" => "Your account session is missing a username."], 401);
}

$limit = current_user_collection_limit();
if ($limit === 0) {
    collections_respond(["error" => "Personal collections are available on CineMax Plus and Ultimate."], 403);
}

$dataFile = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "collections.json";
$directory = dirname($dataFile);
if (!is_dir($directory) || !is_writable($directory)) {
    collections_respond(["error" => "The collection data folder is not writable."], 500);
}

$handle = @fopen($dataFile, "c+");
if ($handle === false || !flock($handle, LOCK_EX)) {
    if (is_resource($handle)) fclose($handle);
    collections_respond(["error" => "Unable to access personal collections."], 500);
}

$fail = static function (string $message, int $status = 400) use ($handle): never {
    flock($handle, LOCK_UN);
    fclose($handle);
    collections_respond(["error" => $message], $status);
};

$contents = stream_get_contents($handle);
$data = $contents === false || trim($contents) === "" ? [] : json_decode($contents, true);
if (!is_array($data)) {
    $fail("Collection data contains invalid JSON.", 500);
}

$collections = $data[$username] ?? [];
if (!is_array($collections)) {
    $fail("Collection data is invalid.", 500);
}
$collections = array_values(array_filter($collections, "is_array"));

$method = $_SERVER["REQUEST_METHOD"] ?? "GET";
if ($method === "GET") {
    flock($handle, LOCK_UN);
    fclose($handle);
    collections_respond(["success" => true, "collections" => $collections, "limit" => $limit]);
}

if ($method !== "POST") {
    header("Allow: GET, POST");
    $fail("Unsupported request method.", 405);
}

$providedToken = $_SERVER["HTTP_X_CSRF_TOKEN"] ?? "";
$sessionToken = $_SESSION["admin_csrf_token"] ?? "";
if (!is_string($providedToken) || !is_string($sessionToken) || $sessionToken === "" || !hash_equals($sessionToken, $providedToken)) {
    $fail("Your session expired. Reload the page and try again.", 403);
}

$contentType = strtolower((string) ($_SERVER["CONTENT_TYPE"] ?? ""));
$uploadedCover = null;
if (str_starts_with($contentType, "multipart/form-data")) {
    $input = $_POST;
    $uploadedCover = $_FILES["cover_image"] ?? null;
} else {
    $input = json_decode(file_get_contents("php://input"), true);
}
if (!is_array($input)) {
    $fail("Invalid collection request.", 400);
}

$action = $input["action"] ?? "";
$newCoverPath = null;
$coverFilenameToDelete = "";
if ($uploadedCover !== null && $action !== "update") {
    $fail("Collection covers can only be changed when updating a collection.", 400);
}
if ($action === "create") {
    $name = trim(is_string($input["name"] ?? null) ? $input["name"] : "");
    if ($name === "" || cinemax_utf8_length($name) > 40) {
        $fail("Collection names must be from 1 to 40 characters.", 400);
    }
    if ($limit !== null && count($collections) >= $limit) {
        $fail("CineMax Plus includes up to 2 personal collections.", 403);
    }

    $collections[] = [
        "id" => bin2hex(random_bytes(8)),
        "name" => $name,
        "movie_ids" => []
    ];
} elseif (in_array($action, ["delete", "add_movie", "add_movies", "remove_movie", "update"], true)) {
    $collectionId = $input["collection_id"] ?? "";
    if (!is_string($collectionId) || !preg_match('/^[a-f0-9]{16}$/', $collectionId)) {
        $fail("Choose a valid collection.", 400);
    }

    $collectionIndex = null;
    foreach ($collections as $index => $collection) {
        if (($collection["id"] ?? null) === $collectionId) {
            $collectionIndex = $index;
            break;
        }
    }
    if ($collectionIndex === null) {
        $fail("Collection not found.", 404);
    }

    if ($action === "update") {
        $removeCover = in_array($input["remove_cover_image"] ?? false, [true, 1, "1"], true);
        $uploadError = is_array($uploadedCover)
            ? ($uploadedCover["error"] ?? UPLOAD_ERR_NO_FILE)
            : UPLOAD_ERR_NO_FILE;
        if ($removeCover && $uploadError === UPLOAD_ERR_OK) {
            $fail("Choose either an uploaded cover or the movie collage.", 400);
        }
        $canDescribe = in_array(current_user_plan_key(), ["plus", "ultimate"], true);
        $name = trim(is_string($input["name"] ?? null) ? $input["name"] : "");
        $description = trim(is_string($input["description"] ?? null) ? $input["description"] : "");
        $validateMovieIds = static function ($value) use ($fail): array {
            if (!is_array($value) || count($value) > 500) {
                $fail("Movie selections must be valid lists of up to 500 movies.", 400);
            }
            $movieIds = [];
            foreach ($value as $movieId) {
                if (!is_string($movieId) || !preg_match('/^[A-Za-z0-9_-]{1,80}$/', $movieId)) {
                    $fail("One of the selected movies is invalid.", 400);
                }
                $movieIds[] = $movieId;
            }
            return array_values(array_unique($movieIds));
        };
        $movieIdsToAdd = $validateMovieIds($input["add_movie_ids"] ?? []);
        $movieIdsToRemove = $validateMovieIds($input["remove_movie_ids"] ?? []);
        if ($name === "" || cinemax_utf8_length($name) > 40) {
            $fail("Collection names must be from 1 to 40 characters.", 400);
        }
        if (!$canDescribe && $description !== "") {
            $fail("Collection descriptions are available to Plus and Ultimate members.", 403);
        }
        if (cinemax_utf8_length($description) > 240) {
            $fail("Collection descriptions can be up to 240 characters.", 400);
        }
        if (array_intersect($movieIdsToAdd, $movieIdsToRemove)) {
            $fail("A movie cannot be both added and removed in the same save.", 400);
        }
        $currentMovieIds = is_array($collections[$collectionIndex]["movie_ids"] ?? null)
            ? array_values(array_unique(array_map("strval", $collections[$collectionIndex]["movie_ids"])))
            : [];
        foreach ($movieIdsToRemove as $movieId) {
            if (!in_array($movieId, $currentMovieIds, true)) {
                $fail("One of the selected movies is no longer in this collection. Reload and try again.", 409);
            }
        }
        $removedMovieIdMap = array_fill_keys($movieIdsToRemove, true);
        $movieIds = array_values(array_filter(
            $currentMovieIds,
            static fn(string $movieId): bool => !isset($removedMovieIdMap[$movieId])
        ));
        foreach ($movieIdsToAdd as $movieId) {
            if (!in_array($movieId, $movieIds, true)) {
                $movieIds[] = $movieId;
            }
        }

        $newCoverFilename = null;
        if ($uploadError !== UPLOAD_ERR_NO_FILE) {
            if ($uploadError !== UPLOAD_ERR_OK) {
                $fail("The cover upload failed. Choose the image again.", 400);
            }
            $temporaryFile = $uploadedCover["tmp_name"] ?? "";
            $size = (int) ($uploadedCover["size"] ?? 0);
            if (!is_string($temporaryFile) || !is_uploaded_file($temporaryFile) || $size < 1 || $size > 2 * 1024 * 1024) {
                $fail("Choose an image that is 2 MB or smaller.", 400);
            }
            $imageInfo = @getimagesize($temporaryFile);
            $mime = is_array($imageInfo) ? ($imageInfo["mime"] ?? "") : "";
            $extensions = [
                "image/jpeg" => "jpg",
                "image/png" => "png",
                "image/webp" => "webp"
            ];
            if (!isset($extensions[$mime])) {
                $fail("Use a JPG, PNG, or WebP image.", 400);
            }
            if (($imageInfo[0] ?? 0) > 4096 || ($imageInfo[1] ?? 0) > 4096) {
                $fail("The cover dimensions must be 4096 pixels or smaller.", 400);
            }

            $coverDirectory = $directory . DIRECTORY_SEPARATOR . "collection_covers";
            if (!is_dir($coverDirectory) && !@mkdir($coverDirectory, 0755, true) && !is_dir($coverDirectory)) {
                $fail("The collection cover folder could not be created.", 500);
            }
            if (!is_writable($coverDirectory)) {
                $fail("The collection cover folder is not writable.", 500);
            }
            $newCoverFilename = bin2hex(random_bytes(16)) . "." . $extensions[$mime];
            $newCoverPath = $coverDirectory . DIRECTORY_SEPARATOR . $newCoverFilename;
            if (!move_uploaded_file($temporaryFile, $newCoverPath)) {
                $newCoverPath = null;
                $fail("The collection cover could not be saved.", 500);
            }
        }

        $previousCover = (string) ($collections[$collectionIndex]["cover_image"] ?? "");
        if ($newCoverFilename !== null) {
            $collections[$collectionIndex]["cover_image"] = $newCoverFilename;
            if (preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $previousCover)) {
                $coverFilenameToDelete = $previousCover;
            }
        } elseif ($removeCover) {
            unset($collections[$collectionIndex]["cover_image"]);
            if (preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $previousCover)) {
                $coverFilenameToDelete = $previousCover;
            }
        }
        $collections[$collectionIndex]["name"] = $name;
        $collections[$collectionIndex]["movie_ids"] = $movieIds;
        $collections[$collectionIndex]["description"] = $description;
        unset($collections[$collectionIndex]["poster_movie_id"]);
    } elseif ($action === "delete") {
        $coverFilenameToDelete = (string) ($collections[$collectionIndex]["cover_image"] ?? "");
        if (!preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $coverFilenameToDelete)) {
            $coverFilenameToDelete = "";
        }
        array_splice($collections, $collectionIndex, 1);
    } elseif ($action === "add_movies") {
        $movieIdsToAdd = $input["movie_ids"] ?? null;
        if (!is_array($movieIdsToAdd) || count($movieIdsToAdd) < 1 || count($movieIdsToAdd) > 500) {
            $fail("Select at least one valid catalog movie.", 400);
        }
        $movieIds = is_array($collections[$collectionIndex]["movie_ids"] ?? null)
            ? array_values(array_map("strval", $collections[$collectionIndex]["movie_ids"]))
            : [];
        foreach ($movieIdsToAdd as $movieId) {
            if (!is_string($movieId) || !preg_match('/^[A-Za-z0-9_-]{1,80}$/', $movieId)) {
                $fail("One of the selected movies is invalid.", 400);
            }
            if (!in_array($movieId, $movieIds, true)) {
                $movieIds[] = $movieId;
            }
        }
        $collections[$collectionIndex]["movie_ids"] = $movieIds;
    } else {
        $movieId = $input["movie_id"] ?? "";
        if (!is_string($movieId) || !preg_match('/^[A-Za-z0-9_-]{1,80}$/', $movieId)) {
            $fail("Choose a valid movie.", 400);
        }
        $movieIds = is_array($collections[$collectionIndex]["movie_ids"] ?? null)
            ? array_values(array_map("strval", $collections[$collectionIndex]["movie_ids"]))
            : [];

        if ($action === "add_movie" && !in_array($movieId, $movieIds, true)) {
            $movieIds[] = $movieId;
        } elseif ($action === "remove_movie") {
            $movieIds = array_values(array_filter($movieIds, static fn($id) => $id !== $movieId));
            if ((string) ($collections[$collectionIndex]["poster_movie_id"] ?? "") === $movieId) {
                unset($collections[$collectionIndex]["poster_movie_id"]);
            }
        }
        $collections[$collectionIndex]["movie_ids"] = $movieIds;
    }
} else {
    $fail("Unsupported collection action.", 400);
}

$data[$username] = $collections;
$json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
if ($json === false) {
    if ($newCoverPath !== null) @unlink($newCoverPath);
    $fail("Unable to encode collection data.", 500);
}

rewind($handle);
if (!ftruncate($handle, 0) || fwrite($handle, $json) !== strlen($json) || !fflush($handle)) {
    if ($newCoverPath !== null) @unlink($newCoverPath);
    $fail("Unable to save personal collections.", 500);
}

flock($handle, LOCK_UN);
fclose($handle);
if ($coverFilenameToDelete !== "") {
    $oldCoverPath = $directory . DIRECTORY_SEPARATOR . "collection_covers" . DIRECTORY_SEPARATOR . $coverFilenameToDelete;
    if (is_file($oldCoverPath) && !@unlink($oldCoverPath)) {
        error_log("Unable to remove stale personal collection cover: " . $coverFilenameToDelete);
    }
}
collections_respond(["success" => true, "collections" => $collections, "limit" => $limit]);
