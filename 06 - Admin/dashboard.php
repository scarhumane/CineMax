<?php

require_once __DIR__ . "/admin_layout.php";

require_admin();

$loadError = "";

try {
    $members = admin_load_members();
    $movieCount = admin_movie_count();
    $reviews = admin_review_totals();
} catch (RuntimeException $error) {
    error_log("Admin overview: " . $error->getMessage());
    $loadError = "Some CineMax data could not be read. Check the files in 03 - Data.";
    $members = [];
    $movieCount = 0;
    $reviews = ["count" => 0, "average" => 0];
}

$activity = admin_recent_activity(6);

// Edit the file names here if your pages are named differently.
$quickLinks = [
    ["Manage users",   "Suspend, reactivate or change plans", "users.php"],
    ["Add a movie",    "Grow the CineMax catalog",            "movies.php"],
    ["Subscriptions",  "See who is on which plan",            "subscriptions.php"],
    ["Reviews",        "Check reviews and reports",           "reviews.php"],
];

$planCounts = array_fill_keys(array_keys(cinemax_plans()), 0);
$planRevenue = array_fill_keys(array_keys($planCounts), 0.0);
$statusCounts = ["active" => 0, "suspended" => 0, "deactivated" => 0];
$activeSubscribers = 0;
$paying = 0;
$restricted = 0;
$revenue = 0.0;

foreach ($members as $member) {
    $status = (string) $member["account_status"];
    $statusCounts[$status] = ($statusCounts[$status] ?? 0) + 1;

    if ($status !== "active") {
        $restricted++;
    }

    if ($member["plan"] !== "" && $member["subscription_status"] === "active") {
        $activeSubscribers++;

        $value = admin_member_monthly_value($member);

        if (isset($planCounts[$member["plan"]])) {
            $planCounts[$member["plan"]]++;
            $planRevenue[$member["plan"]] += $value;
        }

        if ($value > 0) {
            $paying++;
            $revenue += $value;
        }
    }
}

$totalMembers = count($members);

$newest = $members;
usort($newest, static fn($a, $b) => (int) strtotime($b["created_at"]) <=> (int) strtotime($a["created_at"]));
$newest = array_slice($newest, 0, 4);
$largest = max(1, ...array_values($planCounts));

// type => [text shown, tone of the dot]
$activityText = [
    "user_updated"         => ["updated the account of", "info"],
    "user_suspended"       => ["suspended", "warn"],
    "user_deactivated"     => ["deactivated", "bad"],
    "user_reactivated"     => ["reactivated", "good"],
    "subscription_updated" => ["changed the plan of", "info"],
    "movie_added"          => ["added the movie", "good"],
    "movie_removed"        => ["removed the movie", "bad"],
    "movie_hidden"         => ["hid the movie", "warn"],
    "movie_unhidden"       => ["made this movie visible again:", "good"],
];

admin_page_start("Overview", "overview");
?>

<header class="page-head">
    <div>
        <h1>Overview</h1>
        <p class="lede">Where CineMax stands right now: members, subscriptions, and what the team has been doing.</p>
    </div>
</header>

<?php if ($loadError !== ""): ?>
    <p class="panel" role="alert"><?= admin_e($loadError) ?></p>
<?php endif; ?>

<section class="ticket-strip" aria-label="Platform totals">
    <div class="ticket-cell">
        <span class="ticket-value"><?= $totalMembers ?></span>
        <span class="ticket-label">Registered users</span>
        <span class="ticket-note"><?= $restricted ?> suspended or deactivated</span>
    </div>
    <div class="ticket-cell">
        <span class="ticket-value"><?= $activeSubscribers ?></span>
        <span class="ticket-label">Active subscriptions</span>
        <span class="ticket-note"><?= $paying ?> paying</span>
    </div>
    <div class="ticket-cell">
        <span class="ticket-value"><?= admin_e(admin_peso($revenue)) ?></span>
        <span class="ticket-label">Monthly revenue</span>
        <span class="ticket-note">Estimate. Yearly plans count as 1/12.</span>
    </div>
    <div class="ticket-cell">
        <span class="ticket-value"><?= $movieCount ?></span>
        <span class="ticket-label">Catalog movies</span>
        <span class="ticket-note">Added by admins</span>
    </div>
    <div class="ticket-cell">
        <span class="ticket-value"><?= $reviews["count"] ?></span>
        <span class="ticket-label">Reviews</span>
        <span class="ticket-note"><?= $reviews["count"] ? "Average " . $reviews["average"] . " of 5" : "None yet" ?></span>
    </div>
</section>

<nav class="ov-actions" aria-label="Quick actions">
    <?php foreach ($quickLinks as [$title, $text, $href]): ?>
        <a class="ov-action" href="<?= admin_e($href) ?>">
            <span class="ov-action-title"><?= admin_e($title) ?> <span aria-hidden="true">→</span></span>
            <span class="ov-action-text"><?= admin_e($text) ?></span>
        </a>
    <?php endforeach; ?>
</nav>

<div class="grid-2">
    <div class="ov-stack">

        <section class="panel" aria-labelledby="plans-heading">
            <h2 id="plans-heading">Subscribers by plan</h2>

            <?php foreach ($planCounts as $plan => $count): ?>
                <div class="ov-plan">
                    <span class="ov-plan-name"><?= admin_e(str_replace("CineMax ", "", $plan)) ?></span>
                    <progress class="ov-bar ov-bar-plan" max="<?= $largest ?>" value="<?= $count ?>"></progress>
                    <span class="ov-count"><?= $count ?></span>
                    <span class="ov-money"><?= admin_e(admin_peso($planRevenue[$plan])) ?>/mo</span>
                </div>
            <?php endforeach; ?>

            <p class="muted ov-foot"><a href="users.php">Manage users and plans</a></p>
        </section>

        <section class="panel" aria-labelledby="status-heading">
            <h2 id="status-heading">Account status</h2>

            <?php if ($totalMembers === 0): ?>
                <p class="empty">No members yet.</p>
            <?php else: ?>
                <?php foreach ($statusCounts as $status => $count): ?>
                    <div class="ov-status">
                        <span class="ov-plan-name"><?= admin_e(ucfirst($status)) ?></span>
                        <progress class="ov-bar ov-bar-<?= admin_e(in_array($status, ["active", "suspended", "deactivated"], true) ? $status : "other") ?>"
                                  max="<?= max(1, $totalMembers) ?>" value="<?= $count ?>"></progress>
                        <span class="ov-count"><?= $count ?></span>
                    </div>
                <?php endforeach; ?>

                <?php if ($restricted > 0): ?>
                    <p class="muted ov-foot"><a href="users.php">Review <?= $restricted ?> restricted account<?= $restricted === 1 ? "" : "s" ?></a></p>
                <?php endif; ?>
            <?php endif; ?>
        </section>

    </div>

    <div class="ov-stack">

    <section class="panel" aria-labelledby="newest-heading">
        <h2 id="newest-heading">Newest members</h2>

        <?php if (!$newest): ?>
            <p class="empty">No members yet. New sign-ups will show up here.</p>
        <?php else: ?>
            <ul class="ov-members">
                <?php foreach ($newest as $member): ?>
                    <?php
                    $planName = str_replace("CineMax ", "", $member["plan"]);
                    $planClass = $planName === "" ? "basic" : strtolower($planName);
                    $usernameInitial = function_exists("mb_substr")
                        ? mb_substr((string) $member["username"], 0, 1, "UTF-8")
                        : substr((string) $member["username"], 0, 1);
                    $usernameInitial = function_exists("mb_strtoupper")
                        ? mb_strtoupper($usernameInitial, "UTF-8")
                        : strtoupper($usernameInitial);
                    ?>
                    <li>
                        <span class="ov-avatar" aria-hidden="true"><?php if (!empty($member["profile_photo"])): ?><img src="<?= admin_e($member["profile_photo"]) ?>" alt=""><?php else: ?><?= admin_e($usernameInitial ?: "?") ?><?php endif; ?></span>
                        <span class="ov-member-info">
                            <strong><?= admin_e($member["username"]) ?></strong>
                            <span class="muted">
                                <?= $member["created_at"] !== "" ? "Joined " . admin_e(admin_format_time($member["created_at"])) : "Join date unknown" ?>
                            </span>
                        </span>
                        <span class="ov-member-badges">
                            <?php if ($member["account_status"] !== "active"): ?>
                                <span class="badge <?= $member["account_status"] === "suspended" ? "badge-warn" : "badge-bad" ?>"><?= admin_e(ucfirst($member["account_status"])) ?></span>
                            <?php endif; ?>
                            <span class="badge badge-<?= admin_e($planClass) ?>"><?= admin_e($planName === "" ? "No plan" : $planName) ?></span>
                        </span>
                    </li>
                <?php endforeach; ?>
            </ul>

            <p class="muted ov-foot"><a href="users.php">See all <?= $totalMembers ?> users</a></p>
        <?php endif; ?>
    </section>

    <section class="panel" aria-labelledby="activity-heading">
        <h2 id="activity-heading">Recent admin activity</h2>

        <?php if (!$activity): ?>
            <p class="empty">Nothing yet. Suspending a user, changing a plan, or adding a movie will show up here.</p>
        <?php else: ?>
            <ul class="feed ov-feed">
                <?php foreach ($activity as $event): ?>
                    <?php
                    $type = (string) ($event["type"] ?? "");
                    [$verb, $tone] = $activityText[$type]
                        ?? [str_replace("_", " ", $type) ?: "did something to", "info"];
                    ?>
                    <li class="ov-feed-<?= admin_e($tone) ?>">
                        <strong><?= admin_e((string) ($event["actor"] ?? "")) ?></strong>
                        <?= admin_e($verb) ?>
                        <strong><?= admin_e((string) ($event["target"] ?? "")) ?></strong>
                        <time datetime="<?= admin_e((string) ($event["t"] ?? "")) ?>">
                            <?= admin_e(admin_format_time((string) ($event["t"] ?? ""))) ?>
                        </time>
                    </li>
                <?php endforeach; ?>
            </ul>
        <?php endif; ?>
    </section>

    </div>
</div>

<?php admin_page_end(); ?>
