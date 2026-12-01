<?php

function render_profile_menu(): string
{
    $name = current_user_name();
    $initial = first_letter($name);
    $plan = current_user_plan();
    $planKey = current_user_plan_key();
    $photo = current_user_profile_photo();
    $favoriteGenres = $_SESSION["favorite_genres"] ?? [];
    $favoriteGenresJson = json_encode(is_array($favoriteGenres) ? array_values($favoriteGenres) : []);
    $mostWatchedGenresJson = json_encode(current_user_top_genres());

    ob_start();
    ?>

    <div
        class="profile-menu"
        data-profile-username="<?= e($name) ?>"
        data-account-key="<?= e(strtolower((string) ($_SESSION["username"] ?? ""))) ?>"
        data-account-plan="<?= e(current_user_plan_key()) ?>"
        data-favorite-genres="<?= e($favoriteGenresJson === false ? "[]" : $favoriteGenresJson) ?>"
        data-most-watched-genres="<?= e($mostWatchedGenresJson === false ? "[]" : $mostWatchedGenresJson) ?>"
        data-csrf-token="<?= e(admin_csrf_token()) ?>">

        <button
            class="profile-trigger"
            id="profile-trigger"
            type="button"
            aria-expanded="false"
            aria-controls="profile-dropdown"
        >

            <span class="profile-avatar">
                <?php if ($photo !== ""): ?>
                    <img src="<?= e($photo) ?>" alt="" class="profile-avatar-image">
                <?php else: ?>
                    <?= e($initial) ?>
                <?php endif; ?>
            </span>

            <span class="profile-name">
                <?= e($name) ?>
            </span>

            <i data-lucide="chevron-down"></i>

        </button>

        <div
            class="profile-dropdown"
            id="profile-dropdown"
            hidden
        >

            <div class="profile-dropdown-header">

                <span class="profile-avatar">
                    <?php if ($photo !== ""): ?>
                        <img src="<?= e($photo) ?>" alt="" class="profile-avatar-image">
                    <?php else: ?>
                        <?= e($initial) ?>
                    <?php endif; ?>
                </span>

                <div>
                    <strong><?= e($name) ?></strong>
                    <?php if (current_user_is_admin()): ?>
                        <span>Admin account</span>
                    <?php elseif ($planKey === "plus"): ?>
                        <span class="profile-plus-badge">PLUS</span>
                    <?php elseif ($planKey === "ultimate"): ?>
                        <span class="profile-ultimate-badge">ULTIMATE</span>
                    <?php elseif ($planKey === "basic"): ?>
                        <span class="profile-basic-badge">BASIC MEMBER</span>
                    <?php else: ?>
                        <span><?= e($plan) ?></span>
                    <?php endif; ?>
                </div>

            </div>

            <?php if (!current_user_is_admin()): ?>
                <div class="profile-dropdown-divider"></div>

                <a href="account.php" class="profile-dropdown-item">
                    <i data-lucide="user-round"></i>
                    <span>Account</span>
                </a>

                <a href="profile_settings.php" class="profile-dropdown-item">
                    <i data-lucide="settings"></i>
                    <span>Profile Settings</span>
                </a>

                <a href="account.php#delete-account" class="profile-dropdown-item delete-account-menu-item">
                    <i data-lucide="trash-2"></i>
                    <span>Delete Account</span>
                </a>
            <?php endif; ?>

            <?php if (current_user_is_admin()): ?>
                <div class="profile-dropdown-divider"></div>
                <a href="../06 - Admin/dashboard.php" class="profile-dropdown-item">
                    <i data-lucide="shield-check"></i>
                    <span>Admin Dashboard</span>
                </a>
            <?php endif; ?>

            <div class="profile-dropdown-divider"></div>

            <a
                href="../05 - Logout Page/logout.php"
                class="profile-dropdown-item logout-item"
            >
                <i data-lucide="log-out"></i>
                <span>Log Out</span>
            </a>

        </div>

    </div>

    <?php

    return (string) ob_get_clean();
}
