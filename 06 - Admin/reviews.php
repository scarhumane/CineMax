<?php

require_once __DIR__ . "/admin_layout.php";

admin_page_start("Reviews & reports", "reviews");
?>
<div class="page-head">
    <div>
        <h1>Reviews &amp; reports</h1>
        <p class="lede">Spot review bombing and remove reviews. Deleting is permanent.</p>
    </div>
</div>

<section class="panel section-gap">
    <h2>Flagged</h2>
    <div id="flag-users"></div>
    <div id="flag-titles"></div>
</section>

<section class="panel panel-flush">
    <div class="toolbar">
        <div class="search-field">
            <i data-lucide="search"></i>
            <input type="search" id="review-search" placeholder="Search movie, user or text" aria-label="Search reviews">
        </div>
        <select id="review-filter" aria-label="Filter by rating">
            <option value="all">All ratings</option>
            <option value="low">1 star only</option>
        </select>
        <span class="muted" id="review-count"></span>
    </div>

    <div class="table-wrap">
        <table class="table">
            <thead>
                <tr>
                    <th>Movie</th>
                    <th>User</th>
                    <th>Rating</th>
                    <th>Review</th>
                    <th>Posted</th>
                    <th></th>
                </tr>
            </thead>
            <tbody id="review-rows"></tbody>
        </table>
    </div>
</section>
<?php
admin_page_end(["reviews.js"]);