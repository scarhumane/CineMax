<?php

// Resets the password of an existing CineMax admin account.
// Run it from the terminal only:  php "06 - Admin/reset_admin_password.php"

if (PHP_SAPI !== "cli") {
    http_response_code(404);
    exit;
}

function ask(string $question): string
{
    echo $question;
    return trim((string) fgets(STDIN));
}

function stop(string $message): void
{
    echo $message . PHP_EOL;
    exit(1);
}

$usersFile = __DIR__ . "/../03 - Data/users.json";

if (!is_file($usersFile)) {
    stop("Could not find 03 - Data/users.json");
}

$login = ask("Admin username or email: ");
echo "Note: the password will be visible while you type." . PHP_EOL;
$password = ask("New password (at least 8 characters): ");
$confirm = ask("Type the new password again: ");

if ($login === "") {
    stop("Enter the admin username or email.");
}

if (strlen($password) < 8) {
    stop("The password must be at least 8 characters.");
}

if ($password !== $confirm) {
    stop("The passwords do not match.");
}

$handle = fopen($usersFile, "r+");

if ($handle === false || !flock($handle, LOCK_EX)) {
    stop("Unable to open users.json.");
}

// Decoded as objects so empty {} values stay the same when saved
$data = json_decode((string) stream_get_contents($handle));

if (!is_object($data) || !isset($data->users) || !is_array($data->users)) {
    stop("users.json has an unexpected format. Nothing was changed.");
}

$target = null;

foreach ($data->users as $user) {
    if (
        strcasecmp((string) ($user->username ?? ""), $login) === 0 ||
        strcasecmp((string) ($user->email ?? ""), $login) === 0
    ) {
        $target = $user;
        break;
    }
}

// Same message for "not found" and "not an admin"
if ($target === null || strtolower(trim((string) ($target->role ?? ""))) !== "admin") {
    stop("No admin account matches that username or email. Nothing was changed.");
}

$target->password = password_hash($password, PASSWORD_DEFAULT);

// Remove any leftover reset token on this account
unset($target->reset_token, $target->reset_expires);

$json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

if ($json === false) {
    stop("Unable to prepare the data. Nothing was changed.");
}

rewind($handle);

if (!ftruncate($handle, 0) || fwrite($handle, $json) !== strlen($json)) {
    stop("Saving failed. Check users.json before continuing.");
}

fflush($handle);
flock($handle, LOCK_UN);
fclose($handle);

echo "Admin password updated. You can now log in on the Admin Login page." . PHP_EOL;