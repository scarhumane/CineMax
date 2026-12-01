<?php

// Creates a CineMax admin account.
// Run it from the terminal only:  php "06 - Admin/create_admin.php"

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

$username = ask("Admin username: ");
$email = ask("Admin email: ");
echo "Note: the password will be visible while you type." . PHP_EOL;
echo "Admin password (at least 8 characters): ";
$password = rtrim((string) fgets(STDIN), "\r\n");
echo "Type the password again: ";
$confirm = rtrim((string) fgets(STDIN), "\r\n");

if ($username === "" || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    stop("Enter a username and a valid email address.");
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

// The login matches usernames and emails, so neither may be reused
$taken = [strtolower($username), strtolower($email)];

foreach ($data->users as $user) {
    if (
        in_array(strtolower((string) ($user->username ?? "")), $taken, true) ||
        in_array(strtolower((string) ($user->email ?? "")), $taken, true)
    ) {
        stop("That username or email is already used. Nothing was changed.");
    }
}

$data->users[] = [
    "username" => $username,
    "email" => $email,
    "password" => password_hash($password, PASSWORD_DEFAULT),
    "role" => "admin"
];

$json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

if ($json === false) {
    stop("Unable to prepare the data. Nothing was changed.");
}

rewind($handle);

if (!ftruncate($handle, 0) || fwrite($handle, $json) !== strlen($json)) {
    stop("Saving failed. Check users.json before continuing.");
}

fclose($handle);

echo "Admin account created. You can now log in on the Admin Login page." . PHP_EOL;