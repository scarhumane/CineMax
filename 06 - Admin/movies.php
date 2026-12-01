<?php

require_once __DIR__ . "/admin_layout.php";

admin_page_start("Movies", "movies");
?>

<header class="page-head">
    <div>
        <h1>Movies</h1>
        <p class="lede">The movies you've added to CineMax. Remove one here and it's removed from this website only, not from TMDB.</p>
    </div>
    <div class="head-actions">
        <a href="hidden_movies.php" class="button">
            <i data-lucide="eye-off"></i> Hidden movies
        </a>
        <button type="button" class="button button-primary" id="open-add">
            <i data-lucide="plus"></i> Add movie
        </button>
    </div>
</header>

<section class="panel panel-flush" aria-label="Movie catalog">
    <div class="table-wrap" id="movie-table" aria-live="polite">
        <p class="empty empty-pad">Loading movies…</p>
    </div>
</section>

<dialog class="dialog dialog-wide" id="add-dialog" aria-labelledby="add-title">
    <h2 id="add-title">Add a movie</h2>
    <p>Search TMDB to fill in the details, or type them in yourself.</p>

    <form id="tmdb-form" class="toolbar toolbar-bare">
        <div class="search-field">
            <i data-lucide="search"></i>
            <input type="search" id="tmdb-query" maxlength="160" placeholder="Search TMDB by movie title" aria-label="Movie title">
        </div>
        <button type="submit" class="button" id="tmdb-button">Search TMDB</button>
    </form>
    <p class="muted status-line" id="tmdb-status" role="status"></p>
    <div class="tmdb-results" id="tmdb-results"></div>

    <hr class="form-divider">

    <form id="movie-form">
        <input type="hidden" name="id">
        <div class="form-grid">
            <label class="wide">Title
                <input type="text" name="title" maxlength="160" required>
            </label>
            <label>Release year
                <input type="number" name="year" min="1888" max="2100" step="1">
            </label>
            <label>Genres (comma-separated)
                <input type="text" name="genres" maxlength="300" placeholder="Drama, Science Fiction">
            </label>
            <label class="wide">YouTube trailer link
                <input type="url" name="youtube_url" maxlength="500" placeholder="https://www.youtube.com/watch?v=…">
            </label>
            <label>Director
                <input type="text" name="director" maxlength="120">
            </label>
            <label>Director photo URL
                <input type="text" name="director_photo">
            </label>
            <label>Poster image URL
                <input type="text" name="poster">
            </label>
            <label>Backdrop image URL
                <input type="text" name="backdrop">
            </label>
            <label class="wide">Cast (one person per line: Name | Photo URL)
                <textarea name="cast" rows="4" maxlength="2000" placeholder="Actor Name | https://example.com/actor.jpg"></textarea>
            </label>
            <label class="wide">Synopsis
                <textarea name="description" rows="4" maxlength="2000"></textarea>
            </label>
        </div>

        <div class="dialog-actions">
            <button type="button" class="button" id="add-cancel">Cancel</button>
            <button type="submit" class="button button-primary" id="add-save">Add to catalog</button>
        </div>
    </form>
</dialog>

<?php admin_page_end(["movies.js"]); ?>