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
    ? '<p class="collection-upgrade-notice">Only CineMax Plus and Ultimate members can create personal movie collections.</p>'
    : '<form id="collection-create-form" class="collection-create-form"><label for="new-collection-name">New collection</label><input id="new-collection-name" name="name" maxlength="40" placeholder="Collection name" required><button type="submit">Create collection</button></form><p id="collections-status" class="modal-muted" role="status"></p><div id="collections-list" class="collections-list"></div>';

render_page("watchlist.html", ["collections_controls" => $collectionsControls]);
