<?php

$usersFile = __DIR__ . '/../03 - Data/users.json';

if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    header("Location: forgot_password.html");
    exit;
}

header("Content-Type: text/html; charset=UTF-8");

$emailInput = $_POST["email"] ?? "";
$email = is_string($emailInput)
    ? strtolower(trim($emailInput))
    : "";

$errorMessage = "";
$resetLink = null;

$requestMessage = "If an account exists with that email, a reset link is ready.";

// Validate email
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    http_response_code(400);
    $errorMessage = "Please enter a valid email address.";

} elseif (
    !is_file($usersFile) ||
    !is_readable($usersFile) ||
    !is_writable($usersFile)
) {
    http_response_code(500);
    $errorMessage = "Password recovery is temporarily unavailable.";

} else {

    $fileHandle = fopen($usersFile, "r+");

    if ($fileHandle === false) {
        http_response_code(500);
        $errorMessage = "Password recovery is temporarily unavailable.";

    } elseif (!flock($fileHandle, LOCK_EX)) {
        fclose($fileHandle);

        http_response_code(500);
        $errorMessage = "Password recovery is temporarily unavailable.";

    } else {

        try {

            // Read user data while holding the file lock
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
                throw new RuntimeException("Invalid user data.");
            }

            // Find matching account
            foreach ($data["users"] as $index => $user) {

                if (
                    !is_array($user) ||
                    !isset($user["email"]) ||
                    !is_string($user["email"]) ||
                    strtolower(trim($user["email"])) !== $email
                ) {
                    continue;
                }

                // Admin accounts cannot use this reset flow. Stop here without
                // creating a token, so the page looks the same as for an unknown email.
                if (strtolower(trim((string) ($user["role"] ?? ""))) === "admin") {
                    break;
                }

                // Generate a secure random token
                $token = bin2hex(random_bytes(32));

                // Store only the token hash
                $data["users"][$index]["reset_token"] =
                    hash("sha256", $token);

                // Token expires after 30 minutes
                $data["users"][$index]["reset_expires"] =
                    time() + 1800;

                // Encode updated user data
                $updatedData = json_encode(
                    $data,
                    JSON_PRETTY_PRINT |
                    JSON_UNESCAPED_SLASHES |
                    JSON_UNESCAPED_UNICODE
                );

                if ($updatedData === false) {
                    throw new RuntimeException("JSON encoding failed.");
                }

                // Replace file contents while still locked
                rewind($fileHandle);

                if (!ftruncate($fileHandle, 0)) {
                    throw new RuntimeException("Unable to clear user data.");
                }

                $written = fwrite($fileHandle, $updatedData);

                if (
                    $written === false ||
                    $written !== strlen($updatedData) ||
                    !fflush($fileHandle)
                ) {
                    throw new RuntimeException("Unable to save reset token.");
                }

                // Local XAMPP demonstration link
                $resetLink =
                    "reset_password.php?token=" .
                    urlencode($token);

                break;
            }

        } catch (Throwable $exception) {

            http_response_code(500);
            $errorMessage =
                "Unable to generate your password reset link.";

            $resetLink = null;

        } finally {

            // Always release the lock
            flock($fileHandle, LOCK_UN);
            fclose($fileHandle);
        }
    }
}

?>

<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">

    <title>Password Reset Request | CineMax</title>

    <link rel="stylesheet" href="login_page.css">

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
                <a href="subscription_page.html" class="cinema-login-subscribe">
                    Subscribe <span>↗</span>
                </a>
            </nav>

        </header>

        <!-- Main Content -->
        <main class="cinema-login-main">

            <section class="cinema-login-card" aria-labelledby="recovery-title">

                <div class="cinema-login-ticket-line"></div>

                <div class="cinema-login-admit">
                    <i data-lucide="ticket"></i>
                    <span>ACCOUNT RECOVERY</span>
                </div>

                <div class="cinema-login-heading cinema-recovery-heading">

                    <?php if ($errorMessage !== ""): ?>

                        <h1 id="recovery-title">
                            Request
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
                            Reset your
                            <em>password</em>
                        </h1>

                        <p>
                            <?= htmlspecialchars(
                                $requestMessage,
                                ENT_QUOTES,
                                "UTF-8"
                            ) ?>
                        </p>

                    <?php endif; ?>

                </div>

                <?php if ($errorMessage !== ""): ?>

                    <a class="cinema-login-button" href="forgot_password.html">
                        <span>Try Again</span>
                    </a>

                <?php elseif ($resetLink !== null): ?>

                    <a
                        class="cinema-login-button"
                        href="<?= htmlspecialchars(
                            $resetLink,
                            ENT_QUOTES,
                            "UTF-8"
                        ) ?>"
                    >
                        <span>Reset My Password</span>
                    </a>

                    <p class="recovery-expiry">
                        <i data-lucide="clock"></i>
                        <span>This link expires in 30 minutes</span>
                    </p>

                <?php endif; ?>

                <div class="cinema-login-divider">
                    <span></span>
                    <p>YOUR NEXT FILM AWAITS</p>
                    <span></span>
                </div>

                <p class="cinema-login-signup cinema-recovery-back">
                    Remember your password?
                    <a href="login_page.html">Back to Log In</a>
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