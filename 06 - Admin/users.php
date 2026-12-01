<?php

require_once __DIR__ . "/admin_layout.php";

admin_page_start("Users", "users");
?>

<header class="page-head">
    <div>
        <h1>Users</h1>
        <p class="lede">Everyone who has registered on CineMax. Edit their details, change their plan, or suspend an account.</p>
    </div>
</header>

<section class="panel panel-flush" aria-label="Registered users">
    <div class="toolbar">
        <div class="search-field">
            <i data-lucide="search"></i>
            <input type="search" id="user-search" placeholder="Search by username or email"
                   aria-label="Search users" autocomplete="off">
        </div>

        <select id="filter-plan" aria-label="Filter by plan">
            <option value="">All plans</option>
            <option value="CineMax Basic">Basic</option>
            <option value="CineMax Plus">Plus</option>
            <option value="CineMax Ultimate">Ultimate</option>
            <option value="none">No plan</option>
        </select>

        <select id="filter-status" aria-label="Filter by account status">
            <option value="">All accounts</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="deactivated">Deactivated</option>
        </select>

        <span class="muted" id="user-count" aria-live="polite"></span>
    </div>

    <div class="table-wrap" id="user-table" aria-live="polite">
        <p class="empty empty-pad">Loading users…</p>
    </div>
</section>

<dialog class="dialog" id="edit-dialog" aria-labelledby="edit-title">
    <h2 id="edit-title">Edit user</h2>
    <p id="edit-subtitle"></p>

    <form id="edit-form">
        <div class="form-grid">
            <label>
                Username
                <input type="text" id="edit-username" readonly>
            </label>
            <label>
                Email
                <input type="email" id="edit-email" maxlength="120" required>
            </label>
            <label>
                Plan
                <select id="edit-plan">
                    <option value="">No plan</option>
                    <option value="CineMax Basic">CineMax Basic</option>
                    <option value="CineMax Plus">CineMax Plus</option>
                    <option value="CineMax Ultimate">CineMax Ultimate</option>
                </select>
            </label>
            <label>
                Billing period
                <select id="edit-period">
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                    <option value="forever">Free (no billing)</option>
                </select>
            </label>
            <label class="wide">
                Plan status
                <select id="edit-substatus">
                    <option value="active">Active</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="expired">Expired</option>
                </select>
                <small class="muted note-small">About their plan only. To stop someone from signing in, use Suspend or Deactivate in the list.</small>
            </label>
        </div>

        <p class="muted note-small">
            Usernames can't be changed because reviews and watchlists are saved under them.
            A cancelled or expired plan sends the member back to the plan page next time they open the site. They can still sign in.
        </p>

        <div class="dialog-actions">
            <button type="button" class="button" id="edit-cancel">Cancel</button>
            <button type="submit" class="button button-primary" id="edit-save">Save changes</button>
        </div>
    </form>
</dialog>

<?php admin_page_end(["users.js?v=member-profile-photos-20261201"]); ?>
