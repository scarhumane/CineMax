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
$plan = current_user_plan();
$planKey = current_user_plan_key();
$favoriteGenres = $_SESSION["favorite_genres"] ?? [];
$favoriteGenres = is_array($favoriteGenres) ? array_values(array_filter($favoriteGenres, "is_string")) : [];
$mostWatchedGenres = current_user_top_genres();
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
$collectionMarkup = $collections
    ? implode("", array_map(static function (array $collection) use ($catalogMovies): string {
        $name = trim((string) ($collection["name"] ?? "Untitled collection"));
        $movieIds = is_array($collection["movie_ids"] ?? null) ? $collection["movie_ids"] : [];
        $count = count($movieIds);
        $moviesById = [];
        foreach ($catalogMovies as $movie) {
            if (is_array($movie) && isset($movie["id"])) {
                $moviesById[(string) $movie["id"]] = $movie;
            }
        }
        $coverMovie = $moviesById[(string) ($collection["poster_movie_id"] ?? "")] ?? null;
        $coverMarkup = is_array($coverMovie) && !empty($coverMovie["poster"])
            ? '<img class="account-collection-cover" src="' . e((string) $coverMovie["poster"]) . '" alt="' . e($name) . ' poster" loading="lazy">'
            : '';
        $posters = "";
        $visiblePosterCount = 0;
        $remainingPosterCount = 0;
        foreach ($movieIds as $movieId) {
            $movie = $moviesById[(string) $movieId] ?? null;
            if (!is_array($movie)) {
                continue;
            }
            $hasMoreMovies = $count > 6;
            $posterLimit = $hasMoreMovies ? 5 : 6;
            if ($visiblePosterCount >= $posterLimit) {
                $remainingPosterCount++;
                continue;
            }
            $title = trim((string) ($movie["title"] ?? "Untitled"));
            $poster = trim((string) ($movie["poster"] ?? ""));
            $posters .= '<div class="account-collection-movie">'
                . ($poster !== ""
                    ? '<img src="' . e($poster) . '" alt="' . e($title) . ' poster" loading="lazy">'
                    : '<div class="account-collection-poster-placeholder" aria-label="No poster for ' . e($title) . '"></div>')
                . '<span>' . e($title) . '</span></div>';
            $visiblePosterCount++;
        }
        if ($remainingPosterCount > 0) {
            $posters .= '<a class="account-collection-more" href="watchlist.php#my-collections" aria-label="View ' . $remainingPosterCount . ' more movies in ' . e($name) . '">+' . $remainingPosterCount . ' more</a>';
        }
        if ($posters === "") {
            $posters = '<p class="account-muted">No catalog posters to show yet.</p>';
        }
        return '<article class="account-collection-card">' . $coverMarkup . '<div class="account-collection-heading"><div><h3>' . e($name) . '</h3><p>' . $count . ' ' . ($count === 1 ? 'movie' : 'movies') . '</p>' . (!empty($collection["description"]) ? '<p>' . e((string) $collection["description"]) . '</p>' : '') . '</div></div><div class="account-collection-posters">' . $posters . '</div></article>';
    }, $collections))
    : '<p class="account-muted">You haven’t created any personal collections yet.</p>';

$content = '<main class="account-page">'
    . '<section class="account-profile-card">' . ($banner !== "" ? '<div class="account-profile-banner" style="background-image:url(&quot;' . e($banner) . '&quot;)"></div>' : '') . '<div class="account-profile-avatar">' . $avatar . '</div>'
    . '<div class="account-profile-info"><p class="account-eyebrow">YOUR ACCOUNT</p><h1>' . e($displayName) . '</h1>'
    . '<p class="account-plan-label">' . e($plan) . '</p>'
    . '<a class="account-edit-link" href="profile_settings.php">Edit profile settings</a></div></section>'
    . (($planKey === "plus" || $planKey === "ultimate")
        ? '<section class="account-section"><div class="section-header"><h2>Favorite Genres</h2></div><div class="account-genre-list">' . $favoriteGenreMarkup . '</div></section>'
        : '')
    . '<section class="account-section"><div class="section-header"><h2>Most Watched Genres</h2></div><div class="account-genre-list">' . $mostWatchedGenreMarkup . '</div></section>'
    . '<section class="account-section"><div class="section-header"><div><h2>My Collections</h2><p>Your personal movie collections.</p></div><a class="account-edit-link" href="watchlist.php#my-collections">Manage collections</a></div>'
    . '<div class="account-collections-list">' . $collectionMarkup . '</div></section>'
    . '<section class="account-section account-danger-zone" id="delete-account"><div><h2>Delete Account</h2><p>This permanently deletes your account, profile photo and banner, reviews, ratings, watchlist, and personal collections.</p></div>'
    . '<form method="post" action="delete_account.php" class="account-delete-form" onsubmit="return confirm(\'Delete your CineMax account permanently? This cannot be undone.\');">'
    . '<input type="hidden" name="csrf_token" value="' . e(admin_csrf_token()) . '">'
    . '<label><input type="checkbox" name="confirm_delete" value="1" required> I understand this action cannot be undone.</label>'
    . '<button type="submit">Delete account</button></form></section></main>';

render_page("account.html", ["account_content" => $content]);
