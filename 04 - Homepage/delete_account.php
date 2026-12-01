<?php

require_once __DIR__ . "/functions.php";

start_session();

if (($_SESSION["logged_in"] ?? false) !== true) {
    header("Location: ../02 - Login Page/login_page.html");
    exit;
}

if (current_user_is_admin()) {
    http_response_code(403);
    exit("Administrator accounts cannot be deleted here.");
}

if (($_SERVER["REQUEST_METHOD"] ?? "GET") !== "POST") {
    header("Allow: POST");
    http_response_code(405);
    exit("Use the account page to delete your account.");
}

$providedToken = $_POST["csrf_token"] ?? "";
$expectedToken = admin_csrf_token();
if (!is_string($providedToken) || !hash_equals($expectedToken, $providedToken)) {
    http_response_code(403);
    exit("Your session expired. Reload your account page and try again.");
}

if (($_POST["confirm_delete"] ?? "") !== "1") {
    http_response_code(400);
    exit("Confirm that you understand the account deletion before continuing.");
}

$username = trim((string) ($_SESSION["username"] ?? ""));
$usernameKey = strtolower($username);
if ($usernameKey === "") {
    http_response_code(401);
    exit("Your account session is incomplete. Please sign in again.");
}

$dataDirectory = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data";
$usersFile = $dataDirectory . DIRECTORY_SEPARATOR . "users.json";
$dataPaths = [
    $dataDirectory . DIRECTORY_SEPARATOR . "watchlists.json" => "user_map",
    $dataDirectory . DIRECTORY_SEPARATOR . "collections.json" => "collections",
    $dataDirectory . DIRECTORY_SEPARATOR . "watched_genres.json" => "user_map",
    $dataDirectory . DIRECTORY_SEPARATOR . "movie_ratings.json" => "ratings",
];

function delete_account_update_json(string $path, callable $update): void
{
    if (!is_file($path)) {
        return;
    }

    $handle = @fopen($path, "c+");
    if ($handle === false || !flock($handle, LOCK_EX)) {
        if (is_resource($handle)) fclose($handle);
        throw new RuntimeException("Unable to update account data.");
    }

    try {
        rewind($handle);
        $contents = stream_get_contents($handle);
        $data = json_decode($contents ?: "", true);
        if (!is_array($data)) {
            throw new RuntimeException("Account data contains invalid JSON.");
        }

        $updated = $update($data);
        $json = json_encode(
            $updated,
            JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE
        );
        if ($json === false || !ftruncate($handle, 0)) {
            throw new RuntimeException("Unable to save account data.");
        }

        rewind($handle);
        if (fwrite($handle, $json) !== strlen($json) || !fflush($handle)) {
            throw new RuntimeException("Unable to save account data.");
        }
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

try {
    $removedCoverFilenames = [];
    foreach ($dataPaths as $path => $shape) {
        delete_account_update_json($path, static function (array $data) use ($shape, $usernameKey, &$removedCoverFilenames): array {
            if ($shape === "user_map" || $shape === "collections") {
                foreach (array_keys($data) as $key) {
                    if (is_string($key) && strtolower($key) === $usernameKey) {
                        if ($shape === "collections" && is_array($data[$key])) {
                            foreach ($data[$key] as $collection) {
                                $filename = is_array($collection) ? (string) ($collection["cover_image"] ?? "") : "";
                                if (preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $filename)) {
                                    $removedCoverFilenames[] = $filename;
                                }
                            }
                        }
                        unset($data[$key]);
                    }
                }
                return $data;
            }

            if ($shape === "ratings" && is_array($data["ratings"] ?? null)) {
                $data["ratings"] = array_values(array_filter(
                    $data["ratings"],
                    static fn($rating): bool => !is_array($rating)
                        || strtolower((string) ($rating["username"] ?? "")) !== $usernameKey
                ));
            }
            return $data;
        });
    }
    foreach (array_unique($removedCoverFilenames) as $filename) {
        $coverPath = $dataDirectory . DIRECTORY_SEPARATOR . "collection_covers" . DIRECTORY_SEPARATOR . $filename;
        if (is_file($coverPath) && !@unlink($coverPath)) {
            error_log("Unable to remove collection cover after account deletion: " . $filename);
        }
    }

    $reviewDirectory = __DIR__ . DIRECTORY_SEPARATOR . "reviews.json";
    foreach (glob($reviewDirectory . DIRECTORY_SEPARATOR . "*.json") ?: [] as $reviewFile) {
        delete_account_update_json($reviewFile, static function (array $reviews) use ($usernameKey): array {
            $userKey = hash("sha256", $usernameKey);
            return array_values(array_filter(
                $reviews,
                static fn($review): bool => !is_array($review)
                    || !hash_equals($userKey, (string) ($review["user_key"] ?? ""))
            ));
        });
    }

    $photo = (string) ($_SESSION["profile_photo"] ?? "");
    $removedBannerPath = "";
    delete_account_update_json($usersFile, static function (array $data) use ($usernameKey, &$removedBannerPath): array {
        if (!is_array($data["users"] ?? null)) {
            throw new RuntimeException("The account data file is invalid.");
        }
        $before = count($data["users"]);
        foreach ($data["users"] as $user) {
            if (is_array($user) && strtolower((string) ($user["username"] ?? "")) === $usernameKey) {
                $removedBannerPath = (string) ($user["profile_banner"] ?? "");
                break;
            }
        }
        $data["users"] = array_values(array_filter(
            $data["users"],
            static fn($user): bool => !is_array($user)
                || strtolower((string) ($user["username"] ?? "")) !== $usernameKey
        ));
        if (count($data["users"]) === $before) {
            throw new RuntimeException("The account could not be found.");
        }
        return $data;
    });

    if (str_starts_with($photo, "../03 - Data/profile_photos/")) {
        $filename = basename($photo);
        if (preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $filename)) {
            @unlink($dataDirectory . DIRECTORY_SEPARATOR . "profile_photos" . DIRECTORY_SEPARATOR . $filename);
        }
    }
    if (str_starts_with($removedBannerPath, "../03 - Data/profile_photos/")) {
        $filename = basename($removedBannerPath);
        if (preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $filename)) {
            @unlink($dataDirectory . DIRECTORY_SEPARATOR . "profile_photos" . DIRECTORY_SEPARATOR . $filename);
        }
    }
} catch (RuntimeException $error) {
    http_response_code(500);
    exit(e($error->getMessage()));
}

$_SESSION = [];
if (ini_get("session.use_cookies")) {
    $params = session_get_cookie_params();
    setcookie(session_name(), "", time() - 42000, $params["path"], $params["domain"], $params["secure"], $params["httponly"]);
}
session_destroy();
?>
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Account Deleted | CineMax</title>
    <link rel="stylesheet" href="homepage.css">
</head>
<body>
    <main class="account-page">
        <section class="account-profile-card">
            <div>
                <p class="account-eyebrow">CINEMAX ACCOUNT</p>
                <h1>Your account has been deleted</h1>
                <p class="account-plan-label">Your profile and saved account data have been removed.</p>
                <a class="account-edit-link" href="../02 - Login Page/login_page.html">Return to CineMax</a>
            </div>
        </section>
    </main>
</body>
</html>
