<?php

require_once __DIR__ . "/admin_layout.php";

admin_page_start("Analytics", "analytics");
?>

<header class="page-head">
    <div>
        <h1>Analytics</h1>
        <p class="lede">What members are watching and doing. User and subscription totals are on the Overview and Subscriptions pages.</p>
    </div>
</header>

<div class="grid-2 section-gap">
    <section class="panel" aria-labelledby="activity-title">
        <h2 id="activity-title">Member activity, last 14 days</h2>
        <div id="activity-chart" aria-live="polite"><p class="empty">Loading…</p></div>
        <div id="type-list" class="stack-gap"></div>
    </section>

    <section class="panel" aria-labelledby="recent-title">
        <h2 id="recent-title">Latest member actions</h2>
        <div id="recent-feed" aria-live="polite"><p class="empty">Loading…</p></div>
    </section>
</div>

<section class="panel panel-flush section-gap" aria-label="Popular movies">
    <div class="toolbar"><strong>Popular movies</strong><span class="muted">Reviews plus watchlist saves</span></div>
    <div class="table-wrap" id="popular-table"><p class="empty empty-pad">Loading…</p></div>
</section>

<section class="panel" aria-labelledby="report-title">
    <h2 id="report-title">Download a report</h2>
    <p class="muted flush-top">A CSV file for the dates you choose. It opens in Excel or Google Sheets.</p>

    <div class="toolbar toolbar-bare">
        <label>From <input type="date" id="report-from"></label>
        <label>To <input type="date" id="report-to"></label>
        <a class="button button-primary" id="report-link" href="#">
            <i data-lucide="download"></i> Download CSV
        </a>
    </div>
</section>

<?php admin_page_end(["analytics.js"]); ?>