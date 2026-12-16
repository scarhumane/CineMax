const HIDDEN_API = "admin_hidden_api.php";

const hiddenTable = document.getElementById("hidden-table");
const searchForm = document.getElementById("hide-search-form");
const searchQuery = document.getElementById("hide-query");
const searchButton = document.getElementById("hide-search-button");
const searchStatus = document.getElementById("hide-status");
const searchResults = document.getElementById("hide-results");

let hiddenIds = new Set();

function renderHidden(movies) {
    hiddenIds = new Set(movies.map(movie => String(movie.id)));

    if (!movies.length) {
        hiddenTable.innerHTML = '<p class="empty empty-pad">No hidden movies. Everything from TMDB is showing.</p>';
        return;
    }

    hiddenTable.innerHTML = `
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">Movie</th>
                    <th scope="col">Hidden</th>
                    <th scope="col"><span class="th-right">Actions</span></th>
                </tr>
            </thead>
            <tbody>
                ${movies.map(movie => `
                    <tr>
                        <td>
                            <div class="person">
                                ${movie.poster
                                    ? `<img class="thumb" src="${esc(movie.poster)}" alt="" loading="lazy">`
                                    : '<span class="thumb" aria-hidden="true"></span>'}
                                <div><strong>${esc(movie.title || "Movie #" + movie.id)}</strong><span class="mono">TMDB ${esc(movie.id)}</span></div>
                            </div>
                        </td>
                        <td class="muted">${esc(new Date(movie.hidden_at).toLocaleDateString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium" }))}</td>
                        <td>
                            <div class="actions">
                                <button type="button" class="button button-small" data-unhide="${esc(movie.id)}"
                                        data-title="${esc(movie.title)}">Show again</button>
                            </div>
                        </td>
                    </tr>`).join("")}
            </tbody>
        </table>`;
}

async function loadHidden() {
    try {
        renderHidden((await adminApi(HIDDEN_API)).movies);
    } catch (error) {
        hiddenTable.innerHTML = `<p class="empty empty-pad empty-error">${esc(error.message)}</p>`;
    }
}

function markSearchResults() {
    searchResults.querySelectorAll("[data-hide]").forEach(button => {
        const already = hiddenIds.has(button.dataset.hide);
        button.disabled = already;
        button.textContent = already ? "Hidden" : "Hide on site";
    });
}

searchForm.addEventListener("submit", async event => {
    event.preventDefault();
    const query = searchQuery.value.trim();

    searchStatus.textContent = "";
    searchResults.replaceChildren();

    if (!query) {
        searchStatus.textContent = "Enter a movie title to search.";
        return;
    }

    searchButton.disabled = true;
    searchStatus.textContent = "Searching TMDB…";

    try {
        const { results } = await adminApi("tmdb_movies.php", { action: "search", query });

        searchStatus.textContent = results.length ? "" : "No matching movies found.";
        searchResults.innerHTML = results.map(movie => `
            <div class="tmdb-row">
                ${movie.poster
                    ? `<img class="thumb" src="${esc(movie.poster)}" alt="" loading="lazy">`
                    : '<span class="thumb" aria-hidden="true"></span>'}
                <div>
                    <strong>${esc(movie.title)}</strong> <span class="muted">${esc(movie.year)}</span>
                    <p>${esc(movie.overview || "No synopsis provided by TMDB.")}</p>
                </div>
                <button type="button" class="button button-small button-danger"
                        data-hide="${esc(movie.id)}" data-title="${esc(movie.title)}"
                        data-poster="${esc(movie.poster || "")}">Hide on site</button>
            </div>`).join("");
        markSearchResults();
    } catch (error) {
        searchStatus.textContent = error.message;
    } finally {
        searchButton.disabled = false;
    }
});

searchResults.addEventListener("click", async event => {
    const button = event.target.closest("[data-hide]");
    if (!button || button.disabled) return;

    const confirmed = await confirmAction({
        title: `Hide ${button.dataset.title}?`,
        body: "It will no longer appear on CineMax. It is not deleted from TMDB, and you can show it again later.",
        confirmLabel: "Hide movie",
        danger: true
    });
    if (!confirmed) return;

    button.disabled = true;

    try {
        const data = await adminApi(HIDDEN_API, {
            action: "hide",
            id: button.dataset.hide,
            title: button.dataset.title,
            poster: button.dataset.poster
        });
        renderHidden(data.movies);
        markSearchResults();
        toast(`${button.dataset.title} is now hidden.`);
    } catch (error) {
        button.disabled = false;
        toast(error.message, true);
    }
});

hiddenTable.addEventListener("click", async event => {
    const button = event.target.closest("[data-unhide]");
    if (!button || button.disabled) return;

    button.disabled = true;

    try {
        const data = await adminApi(HIDDEN_API, {
            action: "unhide",
            id: button.dataset.unhide,
            title: button.dataset.title
        });
        renderHidden(data.movies);
        markSearchResults();
        toast(`${button.dataset.title || "Movie"} will show on the site again.`);
    } catch (error) {
        button.disabled = false;
        toast(error.message, true);
    }
});

loadHidden();