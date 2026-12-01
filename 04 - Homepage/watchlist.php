<?php

require_once __DIR__ . "/functions.php";

start_session();

if (
    !isset($_SESSION["logged_in"]) ||
    $_SESSION["logged_in"] !== true
) {
    header("Location: ../02 - Login Page/login_page.html");
    exit;
}

$collectionsControls = current_user_collection_limit() === 0
    ? '<div class="collection-notice collection-notice-upgrade" role="note">'
        . '<i class="collection-notice-icon" data-lucide="lock" aria-hidden="true"></i>'
        . '<span>Only CineMax Plus and Ultimate members can create personal movie collections.</span>'
        . '<a href="../02 - Login Page/subscription_page.html">Upgrade to Plus</a>'
        . '</div>'
    : '<form id="collection-create-form" class="collection-create-form"><label for="new-collection-name">New collection</label><input id="new-collection-name" name="name" maxlength="40" autocomplete="off" placeholder="Collection name" required><button type="submit">Create collection</button></form><p id="collections-status" class="modal-muted" role="status"></p><div id="collections-list" class="collections-list"></div>';

render_page("watchlist.html", ["collections_controls" => $collectionsControls]);
