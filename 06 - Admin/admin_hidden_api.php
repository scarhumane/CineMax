<?php

require_once __DIR__ . "/admin_lib.php";

admin_api_guard();

$file = admin_data_path("hidden_movies.json");
$method = $_SERVER["REQUEST_METHOD"] ?? "GET";

if ($method === "GET") {
    try {
        $data = admin_read_json($file, ["movies" => []]);
    } catch (RuntimeException $error) {
        admin_json(["error" => "Unable to read the hidden movies list."], 500);
    }

    admin_json(["success" => true, "movies" => array_values($data["movies"] ?? [])]);
}

if ($method !== "POST") {
    header("Allow: GET, POST");
    admin_json(["error" => "Unsupported request method."], 405);
}

$input = json_decode(file_get_contents("php://input"), true);
if (!is_array($input)) {
    admin_json(["error" => "Invalid request data."], 400);
}

$action = (string) ($input["action"] ?? "");
$id = (string) ($input["id"] ?? "");

if (!preg_match('/^[1-9][0-9]{0,7}$/', $id)) {
    admin_json(["error" => "Invalid movie ID."], 400);
}

try {
    $movies = admin_mutate_json($file, static function (array &$data) use ($action, $id, $input): array {
        $list = array_values(is_array($data["movies"] ?? null) ? $data["movies"] : []);

        if ($action === "hide") {
            foreach ($list as $movie) {
                if ((string) ($movie["id"] ?? "") === $id) {
                    throw new AdminInputError("That movie is already hidden.", 409);
                }
            }

            $list[] = [
                "id"        => $id,
                "title"     => substr(trim((string) ($input["title"] ?? "")), 0, 160),
                "poster"    => substr(trim((string) ($input["poster"] ?? "")), 0, 500),
                "hidden_at" => gmdate("c"),
            ];
        } elseif ($action === "unhide") {
            $list = array_values(array_filter(
                $list,
                static fn($m) => (string) ($m["id"] ?? "") !== $id
            ));
        } else {
            throw new AdminInputError("Unknown action.", 400);
        }

        $data["movies"] = $list;

        return $list;
    }, ["movies" => []]);
} catch (AdminInputError $error) {
    admin_json(["error" => $error->getMessage()], $error->getCode() ?: 400);
} catch (RuntimeException $error) {
    error_log("Hidden movies: " . $error->getMessage());
    admin_json(["error" => "Unable to save the hidden movies list."], 500);
}

admin_log($action === "hide" ? "movie_hidden" : "movie_unhidden", (string) ($input["title"] ?? $id));
admin_json(["success" => true, "movies" => $movies]);