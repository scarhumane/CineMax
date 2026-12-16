<?php

require_once __DIR__ . "/admin_lib.php";

// [key, label, icon, page]. A null page means "not built yet".
function admin_nav(): array
{
    return [
        ["overview",      "Overview",          "layout-dashboard",      "dashboard.php"],
        ["users",         "Users",             "users",                 "users.php"],
        ["movies",        "Movies",            "clapperboard",          "movies.php"],
        ["subscriptions", "Subscriptions",     "credit-card",           "subscriptions.php"],
        ["reviews",       "Reviews & reports", "message-square-warning", "reviews.php"],
        ["analytics",     "Analytics",         "activity",              "analytics.php"],
        ["settings",      "Settings",          "settings",              "settings.php"],
    ];
}

function admin_page_start(string $title, string $active): void
{
    require_admin();

    $token = admin_csrf_token();
    $name = (string) ($_SESSION["username"] ?? "Admin");
    $initial = strtoupper(substr(trim($name) ?: "A", 0, 1));
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="csrf-token" content="<?= admin_e($token) ?>">
    <title><?= admin_e($title) ?> | CineMax Admin</title>

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Hanken+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="admin.css?v=dashboard-member-photos-20261201">

    <script src="https://unpkg.com/lucide@latest" defer></script>
    <script src="admin.js" defer></script>
</head>
<body class="admin-body">

<div class="shell">

    <aside class="sidebar" id="sidebar" aria-label="Admin navigation">
        <a href="dashboard.php" class="sidebar-logo">CINEMAX</a>
        <p class="sidebar-role">Control room</p>

        <nav class="sidebar-nav">
            <?php foreach (admin_nav() as [$key, $label, $icon, $page]): ?>
                <?php if ($page === null): ?>
                    <span class="nav-item is-soon" aria-disabled="true">
                        <i data-lucide="<?= $icon ?>"></i>
                        <span><?= admin_e($label) ?></span>
                        <small>Soon</small>
                    </span>
                <?php else: ?>
                    <a href="<?= $page ?>" class="nav-item<?= $key === $active ? " is-active" : "" ?>"
                       <?= $key === $active ? 'aria-current="page"' : "" ?>>
                        <i data-lucide="<?= $icon ?>"></i>
                        <span><?= admin_e($label) ?></span>
                    </a>
                <?php endif; ?>
            <?php endforeach; ?>
        </nav>

        <div class="sidebar-foot">
            <a href="../04 - Homepage/homepage.php" target="_blank" rel="noopener" class="nav-item">
                <i data-lucide="external-link"></i>
                <span>View site</span>
            </a>

            <div class="sidebar-user">
                <span class="avatar"><?= admin_e($initial) ?></span>
                <span class="sidebar-user-name"><?= admin_e($name) ?></span>
                <form method="post" action="admin_logout.php">
                    <input type="hidden" name="token" value="<?= admin_e($token) ?>">
                    <button type="submit" class="icon-button" aria-label="Log out" title="Log out">
                        <i data-lucide="log-out"></i>
                    </button>
                </form>
            </div>
        </div>
    </aside>

    <div class="scrim" id="scrim" hidden></div>

    <div class="content">
        <header class="mobile-bar">
            <button type="button" class="icon-button" id="menu-toggle" aria-label="Open menu"
                    aria-controls="sidebar" aria-expanded="false">
                <i data-lucide="menu"></i>
            </button>
            <span class="sidebar-logo">CINEMAX</span>
        </header>

        <main class="main">
    <?php
}

function admin_page_end(array $scripts = []): void
{
    ?>
        </main>
    </div>
</div>

<dialog class="dialog dialog-small" id="confirm-dialog" aria-labelledby="confirm-title">
    <h2 id="confirm-title"></h2>
    <p id="confirm-body"></p>
    <div class="dialog-actions">
        <button type="button" class="button" id="confirm-cancel">Cancel</button>
        <button type="button" class="button button-primary" id="confirm-ok">Confirm</button>
    </div>
</dialog>

<div class="toast-area" id="toast-area" role="status" aria-live="polite"></div>

    <?php foreach ($scripts as $script): ?>
<script src="<?= admin_e($script) ?>" defer></script>
    <?php endforeach; ?>
</body>
</html>
    <?php
}
