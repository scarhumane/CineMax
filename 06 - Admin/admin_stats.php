<?php

require_once __DIR__ . "/admin_lib.php";

/* Review-bomb rules. Change these numbers to make detection stricter or looser. */
const BOMB_WINDOW_HOURS = 24;   // "recent" means this many hours
const BOMB_MIN_RECENT = 5;      // a user posting this many reviews in the window is flagged
const BOMB_MIN_ALL_LOW = 3;     // a user with at least this many reviews, all 1 star, is flagged
const BOMB_MOVIE_SPIKE = 5;     // a title getting this many 1-star reviews in the window is flagged

/* ---------- Log files ---------- */

function admin_read_jsonl(string $path, int $limit = 0): array
{
    $lines = is_file($path) ? @file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) : false;

    if ($lines === false) {
        return [];
    }

    if ($limit > 0) {
        $lines = array_slice($lines, -$limit);
    }

    $rows = [];
    foreach ($lines as $line) {
        $row = json_decode($line, true);
        if (is_array($row)) {
            $rows[] = $row;
        }
    }

    return $rows;
}

// Newest first.
function admin_payments(): array
{
    return array_reverse(admin_read_jsonl(admin_data_path("payments.jsonl")));
}

// Oldest first.
function admin_user_events(int $limit = 0): array
{
    return admin_read_jsonl(admin_data_path("user_events.jsonl"), $limit);
}

/* ---------- Titles and users ---------- */

function admin_normalize_movie_id(string $id): string
{
    if (preg_match('/^(?:tmdb[-_:])?([0-9]+)$/i', trim($id), $match)) {
        return $match[1];
    }

    return trim($id);
}

// "movie:603" => "The Matrix", from the catalog and from saved watchlists.
function admin_movie_titles(): array
{
    $titles = [];

    foreach (admin_read_json(admin_data_path("watchlists.json")) as $list) {
        foreach (is_array($list) ? $list : [] as $movie) {
            if (is_array($movie) && isset($movie["id"], $movie["title"])) {
                $id = admin_normalize_movie_id((string) $movie["id"]);
                $titles["movie:" . $id] = (string) $movie["title"];
            }
        }
    }

    $catalog = admin_read_json(admin_data_path("admin_movies.json"), ["movies" => []]);
    foreach (is_array($catalog["movies"] ?? null) ? $catalog["movies"] : [] as $movie) {
        if (is_array($movie) && isset($movie["id"], $movie["title"])) {
            $id = admin_normalize_movie_id((string) $movie["id"]);
            $titles["movie:" . $id] = (string) $movie["title"];
        }
    }

    return $titles;
}

// reviews.php saves reviews under sha256(lowercase username). This maps the hash back.
function admin_user_key_map(): array
{
    $map = [];
    $data = admin_read_json(admin_users_file(), ["users" => []]);

    foreach ($data["users"] ?? [] as $user) {
        $username = is_array($user) ? (string) ($user["username"] ?? "") : "";
        if ($username !== "") {
            $map[hash("sha256", strtolower(trim($username)))] = $username;
        }
    }

    return $map;
}

function admin_user_photo_map(): array
{
    $map = [];
    $data = admin_read_json(admin_users_file(), ["users" => []]);

    foreach ($data["users"] ?? [] as $user) {
        if (!is_array($user)) {
            continue;
        }

        $username = trim((string) ($user["username"] ?? ""));
        $photo = (string) ($user["profile_photo"] ?? "");
        if (
            $username === ""
            || !preg_match('#^\.\./03 - Data/profile_photos/[a-f0-9]{32}\.(?:jpg|png|webp)$#', $photo)
        ) {
            continue;
        }

        $photoPath = dirname(__DIR__)
            . DIRECTORY_SEPARATOR . "03 - Data"
            . DIRECTORY_SEPARATOR . "profile_photos"
            . DIRECTORY_SEPARATOR . basename($photo);
        if (is_file($photoPath)) {
            $map[hash("sha256", strtolower($username))] = $photo;
        }
    }

    return $map;
}

/* ---------- Reviews ---------- */

function admin_reviews_directory(): string
{
    return __DIR__ . "/../04 - Homepage/reviews.json";
}

// Every review on the site, newest first.
function admin_all_reviews(): array
{
    $users = admin_user_key_map();
    $photos = admin_user_photo_map();
    $titles = admin_movie_titles();
    $reviews = [];

    foreach (glob(admin_reviews_directory() . "/*.json") ?: [] as $file) {
        if (!preg_match('/^(movie|tv)_([A-Za-z0-9_-]{1,80})\.json$/', basename($file), $match)) {
            continue;
        }

        $list = json_decode((string) @file_get_contents($file), true);
        if (!is_array($list)) {
            continue;
        }

        foreach ($list as $review) {
            if (!is_array($review) || !isset($review["id"], $review["user_key"])) {
                continue;
            }

            $key = (string) $review["user_key"];
            $reviewTitle = trim((string) ($review["movie_title"] ?? ""));
            $title = $titles[$match[1] . ":" . $match[2]]
                ?? ($reviewTitle !== "" ? $reviewTitle : ucfirst($match[1]) . " #" . $match[2]);

            $reviews[] = [
                "id"       => (string) $review["id"],
                "kind"     => $match[1],
                "title_id" => $match[2],
                "title"    => $title,
                "user_key" => $key,
                "username" => $users[$key] ?? "",
                "profile_photo" => $photos[$key] ?? "",
                "name"     => (string) ($review["name"] ?? ""),
                "rating"   => (int) ($review["rating"] ?? 0),
                "text"     => (string) ($review["text"] ?? ""),
                "created"  => (string) ($review["created"] ?? ""),
            ];
        }
    }

    usort($reviews, static fn($a, $b) => strcmp($b["created"], $a["created"]));

    return $reviews;
}

// Users and titles that look like review bombing.
function admin_review_flags(array $reviews): array
{
    $since = time() - BOMB_WINDOW_HOURS * 3600;
    $users = [];
    $titles = [];

    foreach ($reviews as $review) {
        $isRecent = (int) strtotime($review["created"]) >= $since;

        $key = $review["user_key"];
        $user = $users[$key] ?? [
            "user_key" => $key, "username" => $review["username"], "name" => $review["name"],
            "total" => 0, "recent" => 0, "one_star" => 0,
        ];
        $user["total"]++;
        $user["recent"] += $isRecent ? 1 : 0;
        $user["one_star"] += $review["rating"] <= 1 ? 1 : 0;
        $users[$key] = $user;

        $titleKey = $review["kind"] . ":" . $review["title_id"];
        $title = $titles[$titleKey] ?? ["title" => $review["title"], "recent_low" => 0];
        $title["recent_low"] += ($isRecent && $review["rating"] <= 1) ? 1 : 0;
        $titles[$titleKey] = $title;
    }

    $flaggedUsers = [];
    foreach ($users as $user) {
        $reasons = [];

        if ($user["recent"] >= BOMB_MIN_RECENT) {
            $reasons[] = $user["recent"] . " reviews in the last " . BOMB_WINDOW_HOURS . " hours";
        }
        if ($user["total"] >= BOMB_MIN_ALL_LOW && $user["one_star"] === $user["total"]) {
            $reasons[] = "All " . $user["total"] . " reviews are 1 star";
        }

        if ($reasons) {
            $user["reasons"] = $reasons;
            $flaggedUsers[] = $user;
        }
    }
    usort($flaggedUsers, static fn($a, $b) => $b["recent"] <=> $a["recent"] ?: $b["total"] <=> $a["total"]);

    $flaggedTitles = [];
    foreach ($titles as $title) {
        if ($title["recent_low"] >= BOMB_MOVIE_SPIKE) {
            $flaggedTitles[] = ["title" => $title["title"], "count" => $title["recent_low"]];
        }
    }
    usort($flaggedTitles, static fn($a, $b) => $b["count"] <=> $a["count"]);

    return ["users" => $flaggedUsers, "titles" => $flaggedTitles];
}

/* ---------- Subscriptions ---------- */

function admin_month_start(): int
{
    return (new DateTime("first day of this month 00:00", new DateTimeZone("Asia/Manila")))->getTimestamp();
}

function admin_subscription_stats(array $members, array $payments): array
{
    $plans = [];
    foreach (array_keys(cinemax_plans()) as $plan) {
        $plans[$plan] = ["active" => 0, "cancelled" => 0, "expired" => 0];
    }

    $monthly = 0.0;
    $newThisMonth = 0;
    $monthStart = admin_month_start();

    foreach ($members as $member) {
        if ($member["plan"] === "" || !isset($plans[$member["plan"]])) {
            continue;
        }

        $status = in_array($member["subscription_status"], ["cancelled", "expired"], true)
            ? $member["subscription_status"]
            : "active";
        $plans[$member["plan"]][$status]++;
        $monthly += admin_member_monthly_value($member);

        if ($member["subscribed_at"] !== "" && (int) strtotime($member["subscribed_at"]) >= $monthStart) {
            $newThisMonth++;
        }
    }

    $revenueTotal = 0;
    $revenueMonth = 0;
    foreach ($payments as $payment) {
        $revenueTotal += (int) ($payment["amount"] ?? 0);

        if ((int) strtotime((string) ($payment["t"] ?? "")) >= $monthStart) {
            $revenueMonth += (int) ($payment["amount"] ?? 0);
        }
    }

    return [
        "plans"          => $plans,
        "monthly_value"  => round($monthly),
        "new_this_month" => $newThisMonth,
        "revenue_total"  => $revenueTotal,
        "revenue_month"  => $revenueMonth,
        "payment_count"  => count($payments),
    ];
}

/* ---------- Analytics ---------- */

// Reviews plus watchlist saves, per movie.
function admin_popular_movies(array $reviews, int $limit = 10): array
{
    $titles = admin_movie_titles();
    $movies = [];

    foreach ($reviews as $review) {
        $key = $review["kind"] . ":" . $review["title_id"];
        $movie = $movies[$key] ?? ["title" => $review["title"], "reviews" => 0, "sum" => 0, "saved" => 0];
        $movie["reviews"]++;
        $movie["sum"] += $review["rating"];
        $movies[$key] = $movie;
    }

    foreach (admin_read_json(admin_data_path("watchlists.json")) as $list) {
        foreach (is_array($list) ? $list : [] as $saved) {
            if (!is_array($saved) || !isset($saved["id"])) {
                continue;
            }

            $key = "movie:" . $saved["id"];
            $movie = $movies[$key] ?? [
                "title" => $titles[$key] ?? "Movie #" . $saved["id"], "reviews" => 0, "sum" => 0, "saved" => 0,
            ];
            $movie["saved"]++;
            $movies[$key] = $movie;
        }
    }

    $list = [];
    foreach ($movies as $movie) {
        $list[] = $movie + [
            "average" => $movie["reviews"] ? round($movie["sum"] / $movie["reviews"], 1) : 0,
            "score"   => $movie["reviews"] + $movie["saved"],
        ];
    }

    usort($list, static fn($a, $b) => $b["score"] <=> $a["score"] ?: $b["reviews"] <=> $a["reviews"]);

    return array_slice($list, 0, $limit);
}

// Member actions per day for the last $days days (oldest first), in Manila time.
function admin_daily_activity(array $events, int $days = 14): array
{
    $zone = new DateTimeZone("Asia/Manila");
    $counts = [];

    for ($i = $days - 1; $i >= 0; $i--) {
        $counts[(new DateTime("-{$i} days", $zone))->format("Y-m-d")] = 0;
    }

    foreach ($events as $event) {
        try {
            $day = (new DateTime((string) ($event["t"] ?? ""), new DateTimeZone("UTC")))
                ->setTimezone($zone)->format("Y-m-d");
        } catch (Exception) {
            continue;
        }

        if (isset($counts[$day])) {
            $counts[$day]++;
        }
    }

    return $counts;
}

function admin_event_label(string $type): string
{
    return [
        "subscribed"       => "subscribed to a plan",
        "review_posted"    => "posted a review",
        "review_removed"   => "deleted their own review",
        "watchlist_add"    => "saved a movie to their watchlist",
        "watchlist_remove" => "removed a movie from their watchlist",
        "login"            => "logged in",
        "signup"           => "registered",
    ][$type] ?? $type;
}
