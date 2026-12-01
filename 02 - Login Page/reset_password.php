<?php

$usersFile = __DIR__ . '/../03 - Data/users.json';

$errorMessage = "";
$success = false;
$tokenValid = false;

$requestMethod = $_SERVER["REQUEST_METHOD"] ?? "GET";

$tokenInput = $_POST["token"] ?? $_GET["token"] ?? "";
$token = is_string($tokenInput) ? trim($tokenInput) : "";

// Only allow GET and POST requests
if (!in_array($requestMethod, ["GET", "POST"], true)) {
    http_response_code(405);
    $errorMessage = "This request method is not allowed.";

} elseif (!preg_match('/\A[a-f0-9]{64}\z/i', $token)) {

    $errorMessage = "This reset link is invalid or has expired.";

} elseif (!is_file($usersFile) || !is_readable($usersFile)) {

    http_response_code(500);
    $errorMessage = "User data file is unavailable.";

} else {

    $fileHandle = fopen(
        $usersFile,
        $requestMethod === "POST" ? "r+" : "r"
    );

    if ($fileHandle === false) {

        http_response_code(500);
        $errorMessage = "Unable to access user data.";

    } elseif (!flock($fileHandle, LOCK_EX)) {

        fclose($fileHandle);

        http_response_code(500);
        $errorMessage = "Unable to access user data.";

    } else {

        try {

            // Read user data
            rewind($fileHandle);

            $usersJson = stream_get_contents($fileHandle);

            $data = $usersJson === false
                ? null
                : json_decode($usersJson, true);

            if (
                !is_array($data) ||
                !isset($data["users"]) ||
                !is_array($data["users"])
            ) {

                http_response_code(500);
                $errorMessage = "Unable to read user data.";

            } else {

                $userIndex = null;
                $tokenHash = hash("sha256", $token);

                // Find account with a valid reset token
                foreach ($data["users"] as $index => $user) {

                    // Admin accounts cannot be reset here, even with an older token
                    if (
                        is_array($user) &&
                        strtolower(trim((string) ($user["role"] ?? ""))) === "admin"
                    ) {
                        continue;
                    }

                    if (
                        !is_array($user) ||
                        !isset(
                            $user["reset_token"],
                            $user["reset_expires"]
                        ) ||
                        !is_string($user["reset_token"]) ||
                        !is_int($user["reset_expires"])
                    ) {
                        continue;
                    }

                    if (
                        hash_equals(
                            $user["reset_token"],
                            $tokenHash
                        ) &&
                        $user["reset_expires"] > time()
                    ) {

                        $userIndex = $index;
                        break;
                    }
                }

                if ($userIndex === null) {

                    $errorMessage =
                        "This reset link is invalid or has expired.";

                } else {

                    $tokenValid = true;
                }

                // Process password update
                if (
                    $tokenValid &&
                    $requestMethod === "POST"
                ) {

                    $passwordInput = $_POST["password"] ?? "";
                    $confirmPasswordInput =
                        $_POST["confirm_password"] ?? "";

                    $password = is_string($passwordInput)
                        ? $passwordInput
                        : "";

                    $confirmPassword =
                        is_string($confirmPasswordInput)
                            ? $confirmPasswordInput
                            : "";

                    if (strlen($password) < 8) {

                        $errorMessage =
                            "Password must be at least 8 characters long.";

                    } elseif (strlen($password) > 4096) {

                        $errorMessage =
                            "Password is too long.";

                    } elseif ($password !== $confirmPassword) {

                        $errorMessage =
                            "Passwords do not match.";

                    } else {

                        // Hash new password
                        $passwordHash = password_hash(
                            $password,
                            PASSWORD_DEFAULT
                        );

                        if ($passwordHash === false) {

                            http_response_code(500);
                            $errorMessage =
                                "Unable to secure your new password.";

                        } else {

                            // Update account password
                            $data["users"][$userIndex]["password"] =
                                $passwordHash;

                            // Remove used reset token
                            unset(
                                $data["users"][$userIndex]["reset_token"]
                            );

                            unset(
                                $data["users"][$userIndex]["reset_expires"]
                            );

                            // Encode updated user data
                            $updatedData = json_encode(
                                $data,
                                JSON_PRETTY_PRINT |
                                JSON_UNESCAPED_SLASHES |
                                JSON_UNESCAPED_UNICODE
                            );

                            if ($updatedData === false) {

                                http_response_code(500);
                                $errorMessage =
                                    "Unable to update your password.";

                            } else {

                                // Save updated user data
                                rewind($fileHandle);

                                if (!ftruncate($fileHandle, 0)) {

                                    http_response_code(500);
                                    $errorMessage =
                                        "Unable to update your password.";

                                } else {

                                    $written = fwrite(
                                        $fileHandle,
                                        $updatedData
                                    );

                                    if (
                                        $written === false ||
                                        $written !== strlen($updatedData) ||
                                        !fflush($fileHandle)
                                    ) {

                                        http_response_code(500);
                                        $errorMessage =
                                            "Unable to save your new password.";

                                    } else {

                                        $success = true;
                                    }
                                }
                            }
                        }
                    }
                }
            }

        } catch (Throwable $exception) {

            http_response_code(500);
            $errorMessage =
                "An unexpected error occurred. Please try again.";

        } finally {

            flock($fileHandle, LOCK_UN);
            fclose($fileHandle);
        }
    }
}

header("Content-Type: text/html; charset=UTF-8");

?>

<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>Reset Password | CineMax</title>

    <link rel="stylesheet" href="login_page.css">

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>

    <link
        href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Hanken+Grotesk:wght@400;500;600;700&display=swap"
        rel="stylesheet"
    >

    <script src="https://unpkg.com/lucide@latest"></script>

</head>

<body class="cinema-login-page">

    <!-- Background -->
    <div class="cinema-login-background" aria-hidden="true"></div>
    <div class="cinema-login-overlay" aria-hidden="true"></div>
    <div class="cinema-login-light" aria-hidden="true"></div>
    <div class="cinema-login-grain" aria-hidden="true"></div>

    <div class="cinema-login-container">

        <!-- Header -->
        <header class="cinema-login-header">

            <a href="landing_page.html" class="cinema-login-logo">
                CINEMAX
            </a>

            <nav class="cinema-login-nav" aria-label="Main navigation">

                <a href="landing_page.html">Home</a>

                <a href="signup_page.html">Sign Up</a>

                <a href="features_page.html">Features</a>

                <a href="about_us.html">About Us</a>

                <a
                    href="subscription_page.html"
                    class="cinema-login-subscribe"
                >
                    Subscribe <span>↗</span>
                </a>

            </nav>

        </header>

        <!-- Main Content -->
        <main class="cinema-login-main">

            <section
                class="cinema-login-card"
                aria-labelledby="recovery-title"
            >

                <div class="cinema-login-ticket-line"></div>

                <!-- Card Label -->
                <div class="cinema-login-admit">

                    <i data-lucide="lock-keyhole"></i>

                    <span>ACCOUNT RECOVERY</span>

                </div>

                <!-- Heading -->
                <div class="cinema-login-heading">

                    <?php if ($success): ?>

                        <h1 id="recovery-title">
                            Password updated,<br>
                            <em>the show awaits.</em>
                        </h1>

                        <p>
                            Your CineMax password has been successfully
                            updated. You can now log in using your new password.
                        </p>

                    <?php elseif (!$tokenValid): ?>

                        <h1 id="recovery-title">
                            Reset link<br>
                            <em>unavailable.</em>
                        </h1>

                        <p>
                            <?= htmlspecialchars(
                                $errorMessage,
                                ENT_QUOTES,
                                "UTF-8"
                            ) ?>
                        </p>

                    <?php else: ?>

                        <h1 id="recovery-title">
                            Create a new<br>
                            <em>password.</em>
                        </h1>

                        <p>
                            Choose a new password for your CineMax account
                            and get back to enjoying your favorite films.
                        </p>

                    <?php endif; ?>

                </div>

                <!-- Success State -->
                <?php if ($success): ?>

                    <a
                        href="login_page.html"
                        class="cinema-login-button"
                    >
                        <span>Go to Log In</span>
                        <i data-lucide="arrow-right"></i>
                    </a>

                <!-- Invalid or Expired Link -->
                <?php elseif (!$tokenValid): ?>

                    <a
                        href="forgot_password.html"
                        class="cinema-login-button"
                    >
                        <span>Request a New Link</span>
                        <i data-lucide="arrow-right"></i>
                    </a>

                <!-- New Password Form -->
                <?php else: ?>

                    <form
                        id="login-form"
                        action="reset_password.php"
                        method="POST"
                    >

                        <input
                            type="hidden"
                            name="token"
                            value="<?= htmlspecialchars(
                                $token,
                                ENT_QUOTES,
                                "UTF-8"
                            ) ?>"
                        >

                        <!-- Error Message -->
                        <p
                            class="login-error"
                            role="alert"
                            aria-live="polite"
                        >
                            <?= htmlspecialchars(
                                $errorMessage,
                                ENT_QUOTES,
                                "UTF-8"
                            ) ?>
                        </p>

                        <!-- New Password -->
                        <div class="cinema-login-field">

                            <input
                                type="password"
                                id="password"
                                name="password"
                                placeholder=" "
                                autocomplete="new-password"
                                minlength="8"
                                required
                            >

                            <label for="password">
                                New Password
                            </label>

                        </div>

                        <!-- Confirm Password -->
                        <div class="cinema-login-field">

                            <input
                                type="password"
                                id="confirm_password"
                                name="confirm_password"
                                placeholder=" "
                                autocomplete="new-password"
                                minlength="8"
                                required
                            >

                            <label for="confirm_password">
                                Confirm New Password
                            </label>

                        </div>

                        <!-- Submit -->
                        <button
                            type="submit"
                            class="cinema-login-button"
                        >
                            <span>Update Password</span>
                            <i data-lucide="arrow-right"></i>
                        </button>

                    </form>

                <?php endif; ?>

                <!-- Divider -->
                <div class="cinema-login-divider">

                    <span></span>

                    <p>YOUR NEXT FILM AWAITS</p>

                    <span></span>

                </div>

                <!-- Back to Login -->
                <p class="cinema-login-signup">

                    <a href="login_page.html">
                        Back to Log In
                    </a>

                </p>

            </section>

        </main>

        <!-- Footer -->
        <footer class="cinema-login-footer">

            <p>&copy; 2026 CineMax. All rights reserved.</p>

        </footer>

    </div>

    <script>
        lucide.createIcons();
    </script>

</body>
</html>