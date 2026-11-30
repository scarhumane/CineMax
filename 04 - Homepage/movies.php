<?php

require_once __DIR__ . "/functions.php";

start_session();

if (current_user_is_admin()) {
    header("Location: ../06 - Admin/admin_movies.php");
    exit;
}

if (
    !isset($_SESSION["logged_in"]) ||
    $_SESSION["logged_in"] !== true
) {
    header("Location: ../02 - Login Page/login_page.html");
    exit;
}

$advancedSearchControls = "";
if (current_user_can_rate_movies()) {
    $advancedSearchControls = <<<'HTML'
<form id="advanced-catalog-search" class="advanced-catalog-search">
    <div class="advanced-catalog-heading">
        <h2>Advanced Search</h2>
        <p>Filter the catalog by title, genre, release year, and rating.</p>
    </div>
    <div class="advanced-catalog-fields">
        <label>Title<input type="search" name="title" placeholder="Search catalog titles"></label>
        <label>Genre<select name="genre"><option value="">Any genre</option></select></label>
        {{ultimate_search_controls}}
        <label>Year from<input type="number" name="year_from" min="1888" max="2100" placeholder="Any"></label>
        <label>Year to<input type="number" name="year_to" min="1888" max="2100" placeholder="Any"></label>
        <label>Minimum rating<select name="min_rating">
            <option value="0">Any rating</option>
            <option value="1">1+</option>
            <option value="2">2+</option>
            <option value="3">3+</option>
            <option value="4">4+</option>
            <option value="5">5</option>
        </select></label>
        <label>Sort by<select name="sort">
            <option value="rating">Highest rated</option>
            <option value="year">Newest year</option>
            <option value="title">Title A–Z</option>
        </select></label>
        <button type="submit">Apply filters</button>
        <button type="reset" class="advanced-search-reset">Clear</button>
    </div>
</form>
<p id="advanced-search-count" class="search-results-count" hidden></p>
<div id="advanced-search-results" class="movie-grid" hidden></div>
HTML;

    if (current_user_plan_key() === "ultimate") {
        $advancedSearchControls = str_replace(
            "{{ultimate_search_controls}}",
            '<label>Director<input type="search" name="director" placeholder="Any director"></label>'
                . '<label>Cast member<input type="search" name="cast_member" placeholder="Any cast member"></label>',
            $advancedSearchControls
        );
    } else {
        $advancedSearchControls = str_replace("{{ultimate_search_controls}}", "", $advancedSearchControls);
    }
}

render_page("movies.html", ["advanced_search_controls" => $advancedSearchControls]);

?>
