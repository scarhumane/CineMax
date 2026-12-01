<?php

require_once __DIR__ . "/admin_lib.php";
require_once __DIR__ . "/admin_stats.php";

admin_api_guard();

$method = $_SERVER["REQUEST_METHOD"] ?? "GET";

if ($method === "GET") {
    $reviews = admin_all_reviews();

    admin_json([
        "success" => true,
        "reviews" => array_slice($reviews, 0, 500),
        "total"   => count($reviews),
        "flags"   => admin_review_flags($reviews),
    ]);
}

if ($method !== "POST") {
    header("Allow: GET, POST");
    admin_json(["error" => "Unsupported request method."], 405);
}

$input = json_decode(file_get_contents("php://input"), true);
if (!is_array($input)) {
    admin_json(["error" => "Invalid request data."], 400);
}

$action = is_string($input["action"] ?? null) ? $input["action"] : "";

try {
    if ($action === "delete") {
        // Delete one review.
        $kind = (string) ($input["kind"] ?? "");
        $titleId = (string) ($input["title_id"] ?? "");
        $reviewId = (string) ($input["id"] ?? "");

        if (!in_array($kind, ["movie", "tv"], true)
            || !preg_match('/^[A-Za-z0-9_-]{1,80}$/', $titleId)
            || $reviewId === "") {
            throw new AdminInputError("Invalid review.", 400);
        }

        $file = admin_reviews_directory() . "/" . $kind . "_" . $titleId . ".json";
        if (!is_file($file)) {
            throw new AdminInputError("That review no longer exists.", 404);
        }

        $removed = admin_mutate_json($file, static function (array &$list) use ($reviewId): int {
            $before = count($list);
            $list = array_values(array_filter(
                $list,
                static fn($r) => !is_array($r) || (string) ($r["id"] ?? "") !== $reviewId
            ));

            return $before - count($list);
        }, []);

        if ($removed === 0) {
            throw new AdminInputError("That review no longer exists.", 404);
        }

        admin_log("review_deleted", $kind . ":" . $titleId, "review " . $reviewId);
        admin_json(["success" => true, "removed" => $removed]);
    }

    if ($action === "delete_user_reviews") {
        // Delete every review written by one user (the review-bomb cleanup).
        $userKey = (string) ($input["user_key"] ?? "");

        if (!preg_match('/^[a-f0-9]{64}$/', $userKey)) {
            throw new AdminInputError("Invalid user.", 400);
        }

        $removed = 0;
        foreach (glob(admin_reviews_directory() . "/*.json") ?: [] as $file) {
            if (!preg_match('/^(movie|tv)_[A-Za-z0-9_-]{1,80}\.json$/', basename($file))) {
                continue;
            }

            $removed += (int) admin_mutate_json($file, static function (array &$list) use ($userKey): int {
                $before = count($list);
                $list = array_values(array_filter(
                    $list,
                    static fn($r) => !is_array($r) || (string) ($r["user_key"] ?? "") !== $userKey
                ));

                return $before - count($list);
            }, []);
        }

        $name = admin_user_key_map()[$userKey] ?? substr($userKey, 0, 8);
        admin_log("reviews_purged", $name, $removed . " reviews deleted");
        admin_json(["success" => true, "removed" => $removed]);
    }

    throw new AdminInputError("Unknown action.", 400);
} catch (AdminInputError $error) {
    admin_json(["error" => $error->getMessage()], $error->getCode() ?: 400);
} catch (RuntimeException $error) {
    error_log("Review moderation: " . $error->getMessage());
    admin_json(["error" => "Unable to update the reviews."], 500);
}
