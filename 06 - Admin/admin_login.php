<?php

require_once __DIR__ . "/admin_auth.php";

session_set_cookie_params([
    "path" => "/",
    "httponly" => true,
    "samesite" => "Lax",
    "secure" => !empty($_SERVER["HTTPS"]) && $_SERVER["HTTPS"] !== "off"
]);
session_start();

header("Cache-Control: no-store");

const MAX_ATTEMPTS = 5;
const LOCK_SECONDS = 300;

// Already logged in as admin
if (($_SESSION["logged_in"] ?? false) === true && current_user_is_admin()) {
    header("Location: dashboard.php");
    exit;
}

// Count login attempts per visitor address.
// Returns false when the visitor must wait.
function admin_attempt_allowed(string $file): bool
{
    $handle = fopen($file, "c+");

    if ($handle === false || !flock($handle, LOCK_EX)) {
        return false;
    }

    $record = json_decode((string) stream_get_contents($handle), true);

    if (!is_array($record) || time() - (int) ($record["start"] ?? 0) >= LOCK_SECONDS) {
        $record = ["start" => time(), "count" => 0];
    }

    $allowed = $record["count"] < MAX_ATTEMPTS;

    if ($allowed) {
        $record["count"]++;
        rewind($handle);
        ftruncate($handle, 0);
        fwrite($handle, json_encode($record));
        fflush($handle);
    }

    flock($handle, LOCK_UN);
    fclose($handle);

    return $allowed;
}

function admin_password_matches(string $password, string $stored): bool
{
    if (str_starts_with($stored, "pbkdf2_sha256$")) {
        $parts = explode("$", $stored);
        if (count($parts) !== 4 || !ctype_digit($parts[1]) || $parts[1] < 100000) {
            return false;
        }

        $expected = base64_decode($parts[3], true);
        if ($expected === false) {
            return false;
        }

        $actual = hash_pbkdf2("sha256", $password, $parts[2], (int) $parts[1], strlen($expected), true);
        return hash_equals($expected, $actual);
    }

    return password_verify($password, $stored);
}

function find_admin(string $login, string $password): ?array
{
    $usersFile = __DIR__ . "/../03 - Data/users.json";
    $contents = is_readable($usersFile) ? file_get_contents($usersFile) : false;
    $data = $contents === false ? null : json_decode($contents, true);

    if (!is_array($data) || !is_array($data["users"] ?? null)) {
        error_log("Admin login: unable to read user data.");
        return null;
    }

    foreach ($data["users"] as $user) {
        if (
            strcasecmp((string) ($user["username"] ?? ""), $login) === 0 ||
            strcasecmp((string) ($user["email"] ?? ""), $login) === 0
        ) {
            $valid = admin_password_matches($password, (string) ($user["password"] ?? ""));

            return $valid && ($user["role"] ?? "") === "admin" ? $user : null;
        }
    }

    return null;
}

$error = "";
$login = "";

if (!isset($_SESSION["admin_login_token"])) {
    $_SESSION["admin_login_token"] = bin2hex(random_bytes(32));
}

if ($_SERVER["REQUEST_METHOD"] === "POST") {
    $token = $_POST["token"] ?? "";
    $login = is_string($_POST["login"] ?? null) ? trim($_POST["login"]) : "";
    $password = is_string($_POST["password"] ?? null) ? $_POST["password"] : "";

    $attemptFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR
        . "cinemax_admin_" . hash("sha256", $_SERVER["REMOTE_ADDR"] ?? "") . ".json";

    if (!is_string($token) || !hash_equals($_SESSION["admin_login_token"], $token)) {
        $error = "Your session expired. Please try again.";
    } elseif ($login === "" || $password === "") {
        $error = "Please enter your username/email and password.";
    } elseif (!admin_attempt_allowed($attemptFile)) {
        $error = "Too many attempts. Please wait 5 minutes.";
    } else {
        $admin = find_admin($login, $password);

        if ($admin !== null) {
            if (is_file($attemptFile)) {
                unlink($attemptFile);
            }

            // Start clean so no user account data carries over
            $_SESSION = [];
            session_regenerate_id(true);

            $_SESSION["logged_in"] = true;
            $_SESSION["role"] = "admin";
            $_SESSION["username"] = $admin["username"] ?? "";
            $_SESSION["email"] = $admin["email"] ?? "";

            header("Location: dashboard.php");
            exit;
        }

        $error = "Incorrect login details.";
    }
}

function h(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES, "UTF-8");
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>Admin Login | CineMax</title>

    <!-- Same stylesheet as the user login, so both pages match -->
    <link rel="stylesheet" href="../02 - Login Page/login_page.css">

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Hanken+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">

    <script src="https://unpkg.com/lucide@latest"></script>
    <script src="admin_login.js" defer></script>
</head>

<body class="cinema-login-page">

    <div class="cinema-login-background" aria-hidden="true"></div>
    <div class="cinema-login-overlay" aria-hidden="true"></div>
    <div class="cinema-login-light" aria-hidden="true"></div>
    <div class="cinema-login-grain" aria-hidden="true"></div>

    <div class="cinema-login-container">

       <header class="cinema-login-header">
    <a href="../02 - Login Page/landing_page.html" class="cinema-login-logo">
        CINEMAX
    </a>

    <nav class="cinema-login-nav" aria-label="Main navigation">
        <a href="../02 - Login Page/landing_page.html">Home</a>
        <a href="../02 - Login Page/signup_page.html">Sign Up</a>
        <a href="../02 - Login Page/features_page.html">Features</a>
        <a href="../02 - Login Page/about_us.html">About Us</a>
        <a href="../02 - Login Page/subscription_page.html" class="cinema-login-subscribe">
            Subscribe <span>↗</span>
        </a>
    </nav>
    </header>

        <main class="cinema-login-main">

            <section class="cinema-login-card">

                <div class="cinema-login-ticket-line"></div>

                <div class="cinema-login-admit">
                    <i data-lucide="shield-check"></i>
                    <span>ADMINS ONLY</span>
                </div>

                <div class="cinema-login-heading">
                    <h1>
                        Cinemax Administration<br>
                        <em>Welcome back.</em>
                    </h1>

                    <p>Log in with your administrator account.</p>
                </div>

                <form id="login-form" action="admin_login.php" method="post">

                    <input type="hidden" name="token" value="<?= h($_SESSION["admin_login_token"]) ?>">

                    <div class="cinema-login-field">
                        <input type="text" id="login" name="login" placeholder=" "
                               value="<?= h($login) ?>" autocomplete="username" required>
                        <label for="login">Admin Username or Email</label>
                    </div>

                 <div class="cinema-login-field cinema-password-field">
                <input type="password" id="password" name="password" placeholder=" "
                    autocomplete="current-password" required>
                <label for="password">Password</label>

                <button type="button" id="toggle-password" class="cinema-password-toggle"
                    aria-label="Show password" aria-pressed="false">
                    <i data-lucide="eye-off"></i>
                </button>
                </div>

<p class="login-error" role="alert"><?= h($error) ?></p>

                    <p class="login-error" role="alert"><?= h($error) ?></p>

                    <button type="submit" class="cinema-login-button">
                        <span>Enter Dashboard</span>
                    </button>

                </form>

                <div class="cinema-login-divider">
                    <span></span>
                    <p>AUTHORIZED PERSONNEL ONLY</p>
                    <span></span>
                </div>

                <p class="cinema-login-signup">
                    Not an admin?
                    <a href="../02 - Login Page/login_page.html">User Login</a>
                </p>

            </section>

        </main>

        <footer class="cinema-login-footer">
            <p>&copy; 2026 CineMax. All rights reserved.</p>
        </footer>

    </div>

</body>
</html>
