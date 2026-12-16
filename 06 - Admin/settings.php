<?php

require_once __DIR__ . "/admin_layout.php";

admin_page_start("Settings", "settings");
?>

<header class="page-head">
    <div>
        <h1>Settings</h1>
        <p class="lede">Control how CineMax runs: the platform switches, the homepage announcement, system errors, and who has admin access.</p>
    </div>
</header>

<div class="tab-row" role="tablist" aria-label="Settings sections">
    <button type="button" class="button button-primary" data-tab="platform" role="tab">Platform</button>
    <button type="button" class="button" data-tab="homepage" role="tab">Homepage</button>
    <button type="button" class="button" data-tab="errors" role="tab">System errors</button>
    <button type="button" class="button" data-tab="access" role="tab">Access</button>
</div>

<!-- PLATFORM -->
<section class="panel" data-panel="platform" role="tabpanel">
    <h2>Platform</h2>

    <form id="platform-form">
        <div class="form-grid">
            <label>
                Maintenance mode
                <select id="maint-enabled">
                    <option value="off">Off: the site is open</option>
                    <option value="on">On: visitors see the message</option>
                </select>
            </label>
            <label>
                New signups
                <select id="signups">
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                </select>
            </label>
            <label class="wide">
                Maintenance message
                <input type="text" id="maint-message" maxlength="200">
            </label>
            <label class="wide">
                Grace period after a missed payment (days)
                <input type="number" id="grace-days" min="0" max="30" step="1" required>
            </label>
            <label>
                Plus: monthly (₱)
                <input type="number" id="price-plus-monthly" min="1" max="99999" step="1" required>
            </label>
            <label>
                Plus: yearly (₱)
                <input type="number" id="price-plus-yearly" min="1" max="99999" step="1" required>
            </label>
            <label>
                Ultimate: monthly (₱)
                <input type="number" id="price-ultimate-monthly" min="1" max="99999" step="1" required>
            </label>
            <label>
                Ultimate: yearly (₱)
                <input type="number" id="price-ultimate-yearly" min="1" max="99999" step="1" required>
            </label>
        </div>

        <p class="muted note-small">
            Basic is always free. Admins can still use the site during maintenance. New prices apply to payments made from now on. After a due date, members keep watching during the grace period and see a reminder; after that their subscription expires until they pay again.
        </p>

        <div class="dialog-actions">
            <button type="submit" class="button button-primary" id="platform-save">Save platform settings</button>
        </div>
    </form>
</section>

<!-- HOMEPAGE -->
<section class="panel" data-panel="homepage" role="tabpanel" hidden>
    <h2>Homepage announcement</h2>

    <form id="banner-form">
        <div class="form-grid">
            <label>
                Announcement
                <select id="banner-enabled">
                    <option value="off">Hidden</option>
                    <option value="on">Shown at the top of the homepage</option>
                </select>
            </label>
            <label class="wide">
                Text
                <input type="text" id="banner-text" maxlength="200" placeholder="New movies added this week!">
            </label>
        </div>

        <div class="dialog-actions">
            <button type="submit" class="button button-primary" id="banner-save">Save announcement</button>
        </div>
    </form>
</section>

<!-- ERRORS -->
<section class="panel panel-flush" data-panel="errors" role="tabpanel" hidden>
    <div class="toolbar">
        <strong>Latest system errors</strong>
        <span class="muted" id="error-count"></span>
        <button type="button" class="button button-small" id="errors-refresh">Refresh</button>
        <button type="button" class="button button-small button-danger" id="errors-clear">Clear log</button>
    </div>
    <div class="table-wrap" id="error-table"></div>
</section>

<!-- ACCESS -->
<section class="panel panel-flush" data-panel="access" role="tabpanel" hidden>
    <div class="toolbar">
        <strong>Who can open this dashboard</strong>
        <span class="muted" id="people-count"></span>
    </div>
    <div class="table-wrap" id="people-table"></div>
</section>

<?php admin_page_end(["settings.js"]); ?>