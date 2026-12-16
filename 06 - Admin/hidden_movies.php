<?php

require_once __DIR__ . "/admin_layout.php";

admin_page_start("Hidden movies", "movies");
?>

<header class="page-head">
    <div>
        <h1>Hidden movies</h1>
        <p class="lede">Hide a TMDB movie so it no longer appears on CineMax. It stays on TMDB and you can bring it back any time.</p>
    </div>
    <a href="movies.php" class="button">Back to movies</a>
</header>

<section class="panel section-gap">
    <h2>Find a movie to hide</h2>

    <form id="hide-search-form" class="toolbar toolbar-bare">
        <div class="search-field">
            <i data-lucide="search"></i>
            <input type="search" id="hide-query" maxlength="160" placeholder="Search TMDB by movie title" aria-label="Movie title">
        </div>
        <button type="submit" class="button" id="hide-search-button">Search</button>
    </form>

    <p class="muted status-line" id="hide-status" role="status"></p>
    <div class="tmdb-results" id="hide-results"></div>
</section>

<section class="panel panel-flush" aria-label="Hidden movies">
    <div class="table-wrap" id="hidden-table" aria-live="polite">
        <p class="empty empty-pad">Loading…</p>
    </div>
</section>

<?php admin_page_end(["hidden_movies.js"]); ?>