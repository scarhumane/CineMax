<?php

session_start();

// USER DATA FILE
$usersFile = __DIR__ . '/../03 - Data/users.json';

// ONLY ACCEPT POST REQUESTS
if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    header("Location: login_page.html");
    exit;
}

// GET LOGIN DETAILS
$login = trim($_POST["login"] ?? "");
$password = $_POST["password"] ?? "";

// CHECK REQUIRED FIELDS
if ($login === "" || $password === "") {
    exit("Please enter your username/email and password.");
}

// CHECK USER DATA FILE
if (!file_exists($usersFile)) {
    exit("User data file not found.");
}

// READ JSON DATA
$jsonData = file_get_contents($usersFile);

if ($jsonData === false) {
    exit("Unable to access user data.");
}

$data = json_decode($jsonData, true);

// VALIDATE JSON STRUCTURE
if (
    !is_array($data) ||
    !isset($data["users"]) ||
    !is_array($data["users"])
) {
    exit("Unable to read user data.");
}

// FIND USER ACCOUNT
foreach ($data["users"] as $user) {

    $existingUsername = $user["username"] ?? "";
    $existingEmail = $user["email"] ?? "";
    $hashedPassword = $user["password"] ?? "";

    // MATCH USERNAME OR EMAIL
    if (
        strtolower($existingUsername) === strtolower($login) ||
        strtolower($existingEmail) === strtolower($login)
    ) {

        // VERIFY PASSWORD
        $passwordMatches = password_verify($password, $hashedPassword);
        if (!$passwordMatches && str_starts_with($hashedPassword, "pbkdf2_sha256$")) {
            $parts = explode("$", $hashedPassword);
            if (count($parts) === 4 && ctype_digit($parts[1]) && (int) $parts[1] >= 100000) {
                $expected = base64_decode($parts[3], true);
                if ($expected !== false) {
                    $actual = hash_pbkdf2("sha256", $password, $parts[2], (int) $parts[1], strlen($expected), true);
                    $passwordMatches = hash_equals($expected, $actual);
                }
            }
        }

        if ($passwordMatches) {

            // ADMIN ACCOUNTS MUST USE THE SEPARATE ADMIN LOGIN
            if (($user["role"] ?? "") === "admin") {
                break;
            }

            // BLOCK SUSPENDED OR DEACTIVATED ACCOUNTS
            // Checked after the password, so only the owner sees the status
            $accountStatus = (string) ($user["account_status"] ?? "active");

            if ($accountStatus !== "active") {
                header("Location: login_page.html?account=" . rawurlencode($accountStatus));
                exit;
            }

            // REGENERATE SESSION ID
            session_regenerate_id(true);

            // CLEAR OLD SUBSCRIPTION AND PENDING DATA
            unset(
                $_SESSION["has_subscription"],
                $_SESSION["subscription_plan"],
                $_SESSION["billing_period"],
                $_SESSION["subscription_status"],
                $_SESSION["pending_plan"],
                $_SESSION["pending_billing_period"],
                $_SESSION["pending_signup_email"],
                $_SESSION["pending_signup_username"],
                $_SESSION["display_name"],
                $_SESSION["profile_photo"],
                $_SESSION["profile_banner"],
                $_SESSION["favorite_genres"]
            );

            // SAVE LOGIN INFORMATION
            $_SESSION["logged_in"] = true;
            $_SESSION["username"] = $existingUsername;
            $_SESSION["email"] = $existingEmail;
            $_SESSION["role"] = $user["role"] ?? "user";
            $_SESSION["display_name"] = trim((string) ($user["display_name"] ?? "")) !== "" ? trim((string) $user["display_name"]) : $existingUsername;
            $_SESSION["profile_photo"] = is_string($user["profile_photo"] ?? null) && preg_match('#^\.\./03 - Data/profile_photos/[a-f0-9]{32}\.(?:jpg|png|webp)$#', $user["profile_photo"]) ? $user["profile_photo"] : "";
            $_SESSION["profile_banner"] = is_string($user["profile_banner"] ?? null) && preg_match('#^\.\./03 - Data/profile_photos/[a-f0-9]{32}\.(?:jpg|png|webp)$#', $user["profile_banner"]) ? $user["profile_banner"] : "";
            $_SESSION["favorite_genres"] = is_array($user["favorite_genres"] ?? null) ? array_values(array_filter($user["favorite_genres"], "is_string")) : [];

            $subscriptionPlan = $user["subscription_plan"] ?? null;

            // CHECK IF USER HAS SELECTED A PLAN
            if (empty($subscriptionPlan)) {

                // USER HAS AN ACCOUNT BUT NO SUBSCRIPTION
                $_SESSION["has_subscription"] = false;

                // KEEP ACCOUNT INFORMATION FOR PLAN SELECTION
                $_SESSION["pending_signup_email"] = $existingEmail;
                $_SESSION["pending_signup_username"] = $existingUsername;

                // REDIRECT TO SUBSCRIPTION SELECTION
                header("Location: subscription_page.html?status=choose_plan");
                exit;
            }

            // USER ALREADY HAS A SUBSCRIPTION
            $_SESSION["has_subscription"] = true;
            $_SESSION["subscription_plan"] = $subscriptionPlan;
            $_SESSION["billing_period"] = $user["billing_period"] ?? "forever";
            $_SESSION["subscription_status"] = $user["subscription_status"] ?? "active";

            // REDIRECT TO HOMEPAGE
            header("Location: ../04 - Homepage/homepage.php");
            exit;
        }

        // PASSWORD DOES NOT MATCH
        break;
    }
}

// INVALID LOGIN DETAILS
header("Location: login_page.html?error=invalid");
exit;

?>
