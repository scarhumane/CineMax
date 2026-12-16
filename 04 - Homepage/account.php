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

$username = strtolower(trim((string) ($_SESSION["username"] ?? "")));
$displayName = current_user_name();
$photo = current_user_profile_photo();
$planKey = current_user_plan_key();
$planBadgeLabel = $planKey === "basic" ? "BASIC MEMBER" : strtoupper($planKey);
$favoriteGenres = $_SESSION["favorite_genres"] ?? [];
$favoriteGenres = is_array($favoriteGenres) ? array_values(array_filter($favoriteGenres, "is_string")) : [];
$mostWatchedGenres = current_user_top_genres();
$profileFlash = $_SESSION["profile_settings_flash"] ?? null;
unset($_SESSION["profile_settings_flash"]);
$profileFlashMarkup = "";
if (is_array($profileFlash)) {
    $flashType = in_array($profileFlash["type"] ?? "", ["success", "error"], true)
        ? $profileFlash["type"]
        : "info";
    $profileFlashMarkup = '<p class="profile-settings-flash ' . e($flashType) . '" role="status">'
        . e((string) ($profileFlash["message"] ?? "")) . '</p>';
}
$banner = "";
$usersPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "users.json";
$usersData = is_readable($usersPath) ? json_decode((string) file_get_contents($usersPath), true) : null;
foreach (is_array($usersData["users"] ?? null) ? $usersData["users"] : [] as $userRecord) {
    if (is_array($userRecord) && strtolower((string) ($userRecord["username"] ?? "")) === $username) {
        $candidateBanner = (string) ($userRecord["profile_banner"] ?? "");
        if (preg_match('#^\.\./03 - Data/profile_photos/[a-f0-9]{32}\.(?:jpg|png|webp)$#', $candidateBanner)) {
            $banner = $candidateBanner;
        }
        break;
    }
}
$collections = [];
$collectionsPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "collections.json";
$catalogMovies = [];
$catalogPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . "03 - Data" . DIRECTORY_SEPARATOR . "admin_movies.json";

if ($username !== "" && is_readable($collectionsPath)) {
    $collectionsData = json_decode((string) file_get_contents($collectionsPath), true);
    if (is_array($collectionsData) && is_array($collectionsData[$username] ?? null)) {
        $collections = array_values(array_filter($collectionsData[$username], "is_array"));
    }
}

if (is_readable($catalogPath)) {
    $catalogData = json_decode((string) file_get_contents($catalogPath), true);
    if (is_array($catalogData) && is_array($catalogData["movies"] ?? null)) {
        $catalogMovies = $catalogData["movies"];
    }
}

$avatar = $photo !== ""
    ? '<img src="' . e($photo) . '" alt="' . e($displayName) . ' profile photo">'
    : '<span>' . e(first_letter($displayName)) . '</span>';
$favoriteGenreMarkup = $favoriteGenres
    ? implode("", array_map(static fn(string $genre): string => '<span class="account-genre-chip">' . e($genre) . '</span>', $favoriteGenres))
    : '<p class="account-muted">Choose favorite genres in Profile Settings.</p>';
$mostWatchedGenreMarkup = $mostWatchedGenres
    ? implode("", array_map(static fn(string $genre): string => '<span class="account-genre-chip">' . e($genre) . '</span>', $mostWatchedGenres))
    : '<p class="account-muted">Watch trailers to build your most watched genres.</p>';
$catalogMoviesById = [];
foreach ($catalogMovies as $movie) {
    if (!is_array($movie) || !isset($movie["id"])) continue;
    $movieId = (string) preg_replace('/^tmdb-(\d+)$/i', '$1', (string) $movie["id"]);
    $catalogMoviesById[$movieId] = $movie;
}
$collectionMarkup = $collections
    ? implode("", array_map(static function (array $collection) use ($catalogMoviesById): string {
        $name = trim((string) ($collection["name"] ?? "Untitled collection"));
        $movieIds = is_array($collection["movie_ids"] ?? null) ? $collection["movie_ids"] : [];
        $count = count($movieIds);
        $knownMovies = [];
        foreach ($movieIds as $movieId) {
            $normalizedId = (string) preg_replace('/^tmdb-(\d+)$/i', '$1', (string) $movieId);
            if (isset($catalogMoviesById[$normalizedId])) $knownMovies[] = $catalogMoviesById[$normalizedId];
        }

        $collectionMovieIdsJson = json_encode(array_values(array_map("strval", $movieIds)), JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        $localMovieData = array_map(static function (array $movie): array {
            return [
                "id" => (string) preg_replace('/^tmdb-(\d+)$/i', '$1', (string) ($movie["id"] ?? "")),
                "title" => trim((string) ($movie["title"] ?? $movie["name"] ?? "Untitled")),
                "poster" => (string) ($movie["poster"] ?? ""),
                "backdrop" => (string) ($movie["backdrop"] ?? "")
            ];
        }, $knownMovies);
        $localMovieDataJson = json_encode($localMovieData, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        $coverFilename = (string) ($collection["cover_image"] ?? "");
        $hasCustomCover = preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $coverFilename) === 1;
        if (preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $coverFilename)) {
            $coverMarkup = '<div class="personal-collection-cover personal-collection-cover-custom"><img src="../03 - Data/collection_covers/' . e($coverFilename) . '" alt="' . e($name) . ' collection cover" loading="lazy"></div>';
        } elseif (!$movieIds || !$knownMovies) {
            $coverMarkup = '<div class="personal-collection-cover personal-collection-cover-empty"><i data-lucide="film" aria-hidden="true"></i><span>No cover yet</span></div>';
        } else {
            $coverMovies = count($knownMovies) >= 4 ? array_slice($knownMovies, 0, 4) : array_slice($knownMovies, 0, 1);
            $coverClass = count($knownMovies) >= 4 ? "personal-collection-cover-grid" : "personal-collection-cover-single";
            $coverItems = [];
            foreach ($coverMovies as $movie) {
                $artwork = trim((string) ($movie["backdrop"] ?? ""));
                if ($artwork === "") $artwork = trim((string) ($movie["poster"] ?? ""));
                $coverItems[] = $artwork !== ""
                    ? '<img src="' . e($artwork) . '" alt="" loading="lazy">'
                    : '<span class="personal-collection-cover-placeholder" aria-hidden="true"></span>';
            }
            $coverMarkup = '<div class="personal-collection-cover ' . $coverClass . '" role="img" aria-label="' . e($name) . ' movie collage">' . implode("", $coverItems) . '</div>';
        }

        $description = trim((string) ($collection["description"] ?? ""));
        return '<article class="personal-collection-card account-profile-collection" role="group" tabindex="0" aria-expanded="false" data-collection-movie-ids="' . e($collectionMovieIdsJson === false ? "[]" : $collectionMovieIdsJson) . '" data-collection-local-movies="' . e($localMovieDataJson === false ? "[]" : $localMovieDataJson) . '" data-has-custom-cover="' . ($hasCustomCover ? "true" : "false") . '">' . $coverMarkup
            . '<div class="personal-collection-heading"><div><h3>' . e($name) . '</h3><p>' . $count . ' ' . ($count === 1 ? 'movie' : 'movies') . '</p>'
            . ($description !== "" ? '<p class="personal-collection-description">' . e($description) . '</p>' : '')
            . '</div></div></article>';
    }, $collections))
    : '<div class="account-empty"><i data-lucide="clapperboard" aria-hidden="true"></i><p>You haven’t created any collections yet.</p><span>Group your favourite movies into themed lists.</span></div>';
$content = '<main class="account-page">'
    . $profileFlashMarkup
    . '<section class="account-profile-card"><div class="account-profile-banner"' . ($banner !== "" ? ' style="background-image:url(&quot;' . e($banner) . '&quot;)"' : '') . '></div>'
    . '<div class="account-profile-body"><div class="account-profile-avatar">' . $avatar . '</div>'
    . '<div class="account-profile-info"><h1>' . e($displayName) . '</h1>'
    . '<p class="account-plan-label"><span class="account-plan-badge account-plan-badge--' . e($planKey) . '">' . e($planBadgeLabel) . '</span></p></div>'
    . '<a class="account-edit-link" href="profile_settings.php"><i data-lucide="pencil" aria-hidden="true"></i>Edit profile</a></div></section>'
    . (($planKey === "plus" || $planKey === "ultimate")
        ? '<section class="account-section account-panel"><div class="section-header"><h2>Favorite Genres</h2></div><div class="account-genre-list">' . $favoriteGenreMarkup . '</div></section>'
        : '')
    . '<section class="account-section account-panel' . (($planKey === "plus" || $planKey === "ultimate") ? '' : ' account-panel--wide') . '"><div class="section-header"><h2>Most Watched Genres</h2></div><div class="account-genre-list">' . $mostWatchedGenreMarkup . '</div></section>'
    . '<section class="account-section"><div class="section-header"><div><h2>My Collections</h2><p>Your personal movie collections.</p></div><a class="account-edit-link" href="watchlist.php#my-collections">Manage collections</a></div>'
    . '<div class="account-collections-list">' . $collectionMarkup . '</div></section>'
    . '<section class="account-section account-danger-zone" id="delete-account"><div><h2>Delete Account</h2><p>This permanently deletes your account, profile photo and banner, reviews, ratings, watchlist, and personal collections.</p></div>'
    . '<form method="post" action="delete_account.php" class="account-delete-form" onsubmit="return confirm(\'Delete your CineMax account permanently? This cannot be undone.\');">'
    . '<input type="hidden" name="csrf_token" value="' . e(admin_csrf_token()) . '">'
    . '<label><input type="checkbox" name="confirm_delete" value="1" required> I understand this action cannot be undone.</label>'
    . '<button type="submit">Delete account</button></form></section></main>';

render_page("account.html", ["account_content" => $content]);