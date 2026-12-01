<?php

require_once __DIR__ . "/functions.php";

start_session();

if (($_SESSION["logged_in"] ?? false) !== true) {
    header("Location: ../02 - Login Page/login_page.html");
    exit;
}

if (current_user_is_admin()) {
    header("Location: ../06 - Admin/admin_movies.php");
    exit;
}

const PROFILE_GENRES = [
    "Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary",
    "Drama", "Family", "Fantasy", "History", "Horror", "Music", "Mystery",
    "Romance", "Science Fiction", "TV Movie", "Thriller", "War", "Western"
];

$usersFile = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "users.json";
$username = (string) ($_SESSION["username"] ?? "");
$canCustomize = current_user_can_rate_movies();
$canCustomizeBanner = current_user_plan_key() === "ultimate";

function profile_settings_redirect(
    string $type,
    string $message,
    string $destination = "profile_settings.php"
): never
{
    $_SESSION["profile_settings_flash"] = ["type" => $type, "message" => $message];
    header("Location: " . $destination);
    exit;
}

function profile_settings_read_user(string $path, string $username): ?array
{
    if (!is_readable($path)) {
        return null;
    }

    $data = json_decode((string) file_get_contents($path), true);
    if (!is_array($data) || !is_array($data["users"] ?? null)) {
        return null;
    }

    foreach ($data["users"] as $user) {
        if (
            is_array($user)
            && strtolower((string) ($user["username"] ?? "")) === strtolower($username)
        ) {
            return $user;
        }
    }

    return null;
}

function profile_settings_store_photo(array $upload): string
{
    if (($upload["error"] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return "";
    }

    if (($upload["error"] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        throw new RuntimeException("The photo upload failed. Choose the image again.");
    }

    $temporaryFile = $upload["tmp_name"] ?? "";
    $size = (int) ($upload["size"] ?? 0);
    if (!is_string($temporaryFile) || !is_uploaded_file($temporaryFile) || $size < 1 || $size > 2 * 1024 * 1024) {
        throw new RuntimeException("Choose an image that is 2 MB or smaller.");
    }

    $imageInfo = @getimagesize($temporaryFile);
    $mime = is_array($imageInfo) ? ($imageInfo["mime"] ?? "") : "";
    $extensions = [
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp"
    ];

    if (!isset($extensions[$mime])) {
        throw new RuntimeException("Use a JPG, PNG, or WebP image.");
    }

    if (($imageInfo[0] ?? 0) > 4096 || ($imageInfo[1] ?? 0) > 4096) {
        throw new RuntimeException("The image dimensions must be 4096 pixels or smaller.");
    }

    $photoDirectory = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "profile_photos";
    if (!is_dir($photoDirectory) && !@mkdir($photoDirectory, 0755, true) && !is_dir($photoDirectory)) {
        throw new RuntimeException("The profile photo folder could not be created.");
    }

    $filename = bin2hex(random_bytes(16)) . "." . $extensions[$mime];
    if (!move_uploaded_file($temporaryFile, $photoDirectory . DIRECTORY_SEPARATOR . $filename)) {
        throw new RuntimeException("The profile photo could not be saved.");
    }

    return "../03 - Data/profile_photos/" . $filename;
}

function profile_settings_delete_photo_file(string $relativePath): void
{
    if (!str_starts_with($relativePath, "../03 - Data/profile_photos/")) {
        return;
    }

    $filename = basename($relativePath);
    if (preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $filename)) {
        @unlink(dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "profile_photos" . DIRECTORY_SEPARATOR . $filename);
    }
}

if (($_SERVER["REQUEST_METHOD"] ?? "GET") === "POST") {
    $providedToken = $_POST["csrf_token"] ?? "";
    $expectedToken = admin_csrf_token();
    if (!is_string($providedToken) || !hash_equals($expectedToken, $providedToken)) {
        http_response_code(403);
        exit("Your session expired. Reload Profile Settings and try again.");
    }

    if (!$canCustomize) {
        profile_settings_redirect("error", "Profile photo, display name, and genre preferences are Plus features.");
    }

    $displayNameInput = (string) ($_POST["display_name"] ?? "");
    $displayName = trim(preg_replace('/[\x00-\x1F\x7F]/u', "", $displayNameInput) ?? "");
    if ($displayName === "" || cinemax_utf8_length($displayName) > 32) {
        profile_settings_redirect("error", "Display names must be from 1 to 32 characters.");
    }

    $submittedGenres = $_POST["favorite_genres"] ?? [];
    if (!is_array($submittedGenres)) {
        profile_settings_redirect("error", "Choose valid favorite genres.");
    }
    $favoriteGenres = array_values(array_unique(array_filter(
        $submittedGenres,
        static fn($genre) => is_string($genre) && in_array($genre, PROFILE_GENRES, true)
    )));

    $removePhoto = ($_POST["remove_photo"] ?? "") === "1";
    if ($removePhoto && (($_FILES["profile_photo"]["error"] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE)) {
        profile_settings_redirect("error", "Choose either a new photo or the default avatar.");
    }

    $newPhotoPath = "";
    $removeBanner = ($_POST["remove_banner"] ?? "") === "1";
    if (!$canCustomizeBanner && ($removeBanner || (($_FILES["profile_banner"]["error"] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE))) {
        profile_settings_redirect("error", "Custom profile banners are an Ultimate feature.");
    }
    if ($removeBanner && (($_FILES["profile_banner"]["error"] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE)) {
        profile_settings_redirect("error", "Choose either a new banner or the default profile background.");
    }
    $newBannerPath = "";
    try {
        $newPhotoPath = profile_settings_store_photo($_FILES["profile_photo"] ?? []);
        if ($canCustomizeBanner) {
            $newBannerPath = profile_settings_store_photo($_FILES["profile_banner"] ?? []);
        }
    } catch (RuntimeException $error) {
        profile_settings_delete_photo_file($newPhotoPath);
        profile_settings_redirect("error", $error->getMessage());
    }

    $handle = @fopen($usersFile, "c+");
    if ($handle === false || !flock($handle, LOCK_EX)) {
        if (is_resource($handle)) fclose($handle);
        if ($newPhotoPath !== "") {
            profile_settings_delete_photo_file($newPhotoPath);
        }
        profile_settings_delete_photo_file($newBannerPath);
        profile_settings_redirect("error", "Unable to update your account right now.");
    }

    $contents = stream_get_contents($handle);
    $data = json_decode($contents ?: "", true);
    if (!is_array($data) || !is_array($data["users"] ?? null)) {
        flock($handle, LOCK_UN);
        fclose($handle);
        profile_settings_delete_photo_file($newPhotoPath);
        profile_settings_delete_photo_file($newBannerPath);
        profile_settings_redirect("error", "The account data file is invalid.");
    }

    $userIndex = null;
    foreach ($data["users"] as $index => $user) {
        if (
            is_array($user)
            && strtolower((string) ($user["username"] ?? "")) === strtolower($username)
        ) {
            $userIndex = $index;
            break;
        }
    }

    if ($userIndex === null) {
        flock($handle, LOCK_UN);
        fclose($handle);
        profile_settings_delete_photo_file($newPhotoPath);
        profile_settings_delete_photo_file($newBannerPath);
        profile_settings_redirect("error", "Your account could not be found.");
    }

    $oldPhotoPath = (string) ($data["users"][$userIndex]["profile_photo"] ?? "");
    $oldBannerPath = (string) ($data["users"][$userIndex]["profile_banner"] ?? "");
    $data["users"][$userIndex]["display_name"] = $displayName;
    $data["users"][$userIndex]["favorite_genres"] = $favoriteGenres;
    if ($newPhotoPath !== "") {
        $data["users"][$userIndex]["profile_photo"] = $newPhotoPath;
    } elseif ($removePhoto) {
        unset($data["users"][$userIndex]["profile_photo"]);
    }
    if ($newBannerPath !== "") {
        $data["users"][$userIndex]["profile_banner"] = $newBannerPath;
    } elseif ($removeBanner) {
        unset($data["users"][$userIndex]["profile_banner"]);
    }

    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    rewind($handle);
    if ($json === false || !ftruncate($handle, 0) || fwrite($handle, $json) !== strlen($json) || !fflush($handle)) {
        flock($handle, LOCK_UN);
        fclose($handle);
        if ($newPhotoPath !== "") {
            profile_settings_delete_photo_file($newPhotoPath);
        }
        profile_settings_delete_photo_file($newBannerPath);
        profile_settings_redirect("error", "Unable to save your profile changes.");
    }
    flock($handle, LOCK_UN);
    fclose($handle);

    $_SESSION["display_name"] = $displayName;
    $_SESSION["profile_photo"] = $removePhoto ? "" : ($newPhotoPath !== "" ? $newPhotoPath : $oldPhotoPath);
    $_SESSION["favorite_genres"] = $favoriteGenres;

    if (($newPhotoPath !== "" || $removePhoto) && $oldPhotoPath !== $newPhotoPath) {
        profile_settings_delete_photo_file($oldPhotoPath);
    }
    if (($newBannerPath !== "" || $removeBanner) && $oldBannerPath !== $newBannerPath) {
        profile_settings_delete_photo_file($oldBannerPath);
    }

    profile_settings_redirect("success", "Profile settings saved.", "account.php");
}

$user = profile_settings_read_user($usersFile, $username) ?? [];
$photoPath = $canCustomize ? (string) ($user["profile_photo"] ?? "") : "";
$bannerPath = $canCustomizeBanner ? (string) ($user["profile_banner"] ?? "") : "";
if (!preg_match('#^\.\./03 - Data/profile_photos/[a-f0-9]{32}\.(?:jpg|png|webp)$#', $bannerPath)) {
    $bannerPath = "";
}
$displayName = $canCustomize ? (string) ($user["display_name"] ?? $username) : $username;
$favoriteGenres = $canCustomize && is_array($user["favorite_genres"] ?? null)
    ? $user["favorite_genres"]
    : [];
$genreOptions = "";
foreach (PROFILE_GENRES as $genre) {
    $checked = in_array($genre, $favoriteGenres, true) ? " checked" : "";
    $genreOptions .= '<label class="profile-genre-option"><input type="checkbox" name="favorite_genres[]" value="'
        . e($genre) . '"' . $checked . '><span>' . e($genre) . '</span></label>';
}
$favoriteGenreSection = $canCustomize
    ? '<section class="profile-genre-settings"><div><h2>Favorite Genres</h2><p>Choose genres you like. They help tailor your recommendations.</p></div><div class="profile-genre-options">' . $genreOptions . '</div></section>'
    : "";
$topGenres = current_user_top_genres();
$topGenreMarkup = $topGenres
    ? implode("", array_map(static fn(string $genre): string => '<span class="account-genre-chip">' . e($genre) . '</span>', $topGenres))
    : '<p class="account-muted">Watch trailers to build your most watched genres.</p>';
$topGenreSection = '<section class="profile-genre-settings"><div><h2>Most Watched Genres</h2><p>These update automatically based on the trailers you play.</p></div><div class="profile-genre-options profile-top-genres">' . $topGenreMarkup . '</div></section>';

$flash = $_SESSION["profile_settings_flash"] ?? null;
unset($_SESSION["profile_settings_flash"]);
$flashMarkup = is_array($flash)
    ? '<p class="profile-settings-flash ' . e((string) ($flash["type"] ?? "info")) . '" role="status">'
        . e((string) ($flash["message"] ?? "")) . '</p>'
    : "";

$initial = first_letter($displayName);
$avatarMarkup = $photoPath !== ""
    ? '<img src="' . e($photoPath) . '" alt="Current profile photo">'
    : '<span>' . e($initial) . '</span>';
$bannerStyle = $bannerPath !== ""
    ? ' style="background-image:url(&quot;' . e($bannerPath) . '&quot;)"'
    : "";
$bannerAction = $canCustomizeBanner
    ? '<label class="profile-overlay-btn profile-banner-change"><i data-lucide="image-plus" aria-hidden="true"></i><span>Change banner</span>'
        . '<input type="file" name="profile_banner" id="profile-banner-input" accept="image/jpeg,image/png,image/webp"></label>'
    : '<a class="profile-overlay-btn profile-banner-locked" href="../02 - Login Page/subscription_page.html"><i data-lucide="lock" aria-hidden="true"></i><span>Custom banners are an Ultimate feature</span></a>';
$removeBannerOption = $canCustomizeBanner
    ? '<label class="profile-photo-remove"><input type="checkbox" name="remove_banner" value="1">Use the default background</label>'
    : "";
$identityMarkup = '<section class="profile-identity-card">'
    . '<div class="profile-identity-banner" id="profile-banner-preview"' . $bannerStyle . '>' . $bannerAction . '</div>'
    . '<div class="profile-identity-body">'
    . '<div class="profile-identity-avatar-wrap">'
    . '<div class="profile-settings-avatar" id="profile-photo-preview" data-initial="' . e($initial) . '">' . $avatarMarkup . '</div>'
    . '<label class="profile-avatar-change" aria-label="Change profile photo" title="Change profile photo"><i data-lucide="camera" aria-hidden="true"></i>'
    . '<input type="file" name="profile_photo" id="profile-photo-input" accept="image/jpeg,image/png,image/webp"></label>'
    . '</div>'
    . '<div class="profile-identity-text"><h2>Photo &amp; banner</h2><p>JPG, PNG, or WebP up to 2 MB. Wide images work best for banners.</p>'
    . '<p class="profile-identity-message" id="profile-image-message" role="status" hidden></p></div>'
    . '<div class="profile-identity-options">'
    . '<label class="profile-photo-remove"><input type="checkbox" name="remove_photo" value="1">Use the default avatar</label>'
    . $removeBannerOption
    . '</div></div></section>';
$disabled = $canCustomize ? "" : " disabled";
$settingsNotice = $canCustomize
    ? ""
    : '<div class="profile-settings-locked" role="note"><i data-lucide="lock" aria-hidden="true"></i><div><strong>Some settings are locked on your plan</strong><span>Profile photos, custom display names, and Favorite Genres come with CineMax Plus. Most Watched Genres update automatically on every plan.</span></div><a href="../02 - Login Page/subscription_page.html">Upgrade to Plus</a></div>';

render_page("profile_settings.html", [
    "profile_settings_csrf" => e(admin_csrf_token()),
    "profile_settings_identity" => $identityMarkup,
    "profile_settings_name" => e($displayName),
    "profile_settings_genres" => $favoriteGenreSection,
    "profile_settings_top_genres" => $topGenreSection,
    "profile_settings_flash" => $flashMarkup,
    "profile_settings_disabled" => $disabled,
    "profile_settings_notice" => $settingsNotice,
]);