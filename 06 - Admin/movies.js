const movieTable = document.getElementById("movie-table");
const addDialog = document.getElementById("add-dialog");
const movieForm = document.getElementById("movie-form");
const addSave = document.getElementById("add-save");
const tmdbForm = document.getElementById("tmdb-form");
const tmdbQuery = document.getElementById("tmdb-query");
const tmdbButton = document.getElementById("tmdb-button");
const tmdbStatus = document.getElementById("tmdb-status");
const tmdbResults = document.getElementById("tmdb-results");

function renderMovies(movies) {
    if (!movies.length) {
        movieTable.innerHTML = '<p class="empty empty-pad">No movies yet. Choose "Add movie" to add the first one.</p>';
        return;
    }

    movieTable.innerHTML = `
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">Movie</th>
                    <th scope="col">Year</th>
                    <th scope="col">Genres</th>
                    <th scope="col">Director</th>
                    <th scope="col">Rating</th>
                    <th scope="col"><span class="th-right">Actions</span></th>
                </tr>
            </thead>
            <tbody>
                ${movies.map(movie => {
                    const rating = Number(movie.rating);
                    const genres = Array.isArray(movie.genres) ? movie.genres.join(", ") : "";
                    return `
                    <tr>
                        <td>
                            <div class="person">
                                ${movie.poster
                                    ? `<img class="thumb" src="${esc(movie.poster)}" alt="" loading="lazy">`
                                    : '<span class="thumb" aria-hidden="true"></span>'}
                                <div>
                                    <strong>${esc(movie.title)}</strong>
                                    <span class="mono">ID ${esc(movie.id)}</span>
                                    ${movie.is_reviewed ? '<small class="movie-reviewed-badge">Reviewed</small>' : ""}
                                </div>
                            </div>
                        </td>
                        <td>${esc(movie.year || "—")}</td>
                        <td>${esc(genres || "—")}</td>
                        <td>${esc(movie.director || "—")}</td>
                        <td>${rating > 0
                            ? `${rating.toFixed(1)} <span class="muted">(${esc(movie.rating_count)})</span>`
                            : '<span class="muted">No reviews</span>'}</td>
                        <td>
                            <div class="actions">
                                <button type="button" class="button button-small button-danger"
                                        data-remove="${esc(movie.id)}" data-title="${esc(movie.title)}">Remove</button>
                            </div>
                        </td>
                    </tr>`;
                }).join("")}
            </tbody>
        </table>`;
}

async function loadMovies() {
    try {
        renderMovies((await adminApi("admin_movies_api.php")).movies);
    } catch (error) {
        movieTable.innerHTML = `<p class="empty empty-pad empty-error">${esc(error.message)}</p>`;
    }
}

/* ----- remove ----- */

movieTable.addEventListener("click", async event => {
    const button = event.target.closest("[data-remove]");
    if (!button || button.disabled) return;

    const confirmed = await confirmAction({
        title: `Remove ${button.dataset.title}?`,
        body: "It will no longer be part of the CineMax catalog. Reviews already written for it are kept.",
        confirmLabel: "Remove movie",
        danger: true
    });
    if (!confirmed) return;

    button.disabled = true;

    try {
        const data = await adminApi("admin_movies_api.php", { id: button.dataset.remove }, "DELETE");
        renderMovies(data.movies);
        toast(`${button.dataset.title} was removed.`);
    } catch (error) {
        button.disabled = false;
        toast(error.message, true);
    }
});

/* ----- add ----- */

function resetAddDialog() {
    movieForm.reset();
    tmdbForm.reset();
    tmdbStatus.textContent = "";
    tmdbResults.replaceChildren();
}

document.getElementById("open-add").addEventListener("click", () => {
    resetAddDialog();
    addDialog.showModal();
    tmdbQuery.focus();
});

document.getElementById("add-cancel").addEventListener("click", () => addDialog.close());

movieForm.addEventListener("submit", async event => {
    event.preventDefault();
    addSave.disabled = true;

    try {
        const data = await adminApi("admin_movies_api.php", Object.fromEntries(new FormData(movieForm)));
        renderMovies(data.movies);
        addDialog.close();
        toast("Movie added to the catalog.");
    } catch (error) {
        toast(error.message, true);
    } finally {
        addSave.disabled = false;
    }
});

/* ----- TMDB lookup ----- */

tmdbForm.addEventListener("submit", async event => {
    event.preventDefault();
    const query = tmdbQuery.value.trim();

    tmdbStatus.textContent = "";
    tmdbResults.replaceChildren();

    if (!query) {
        tmdbStatus.textContent = "Enter a movie title to search.";
        return;
    }

    tmdbButton.disabled = true;
    tmdbStatus.textContent = "Searching TMDB…";

    try {
        const { results } = await adminApi("tmdb_movies.php", { action: "search", query });

        tmdbStatus.textContent = results.length ? "" : "No matching movies found.";
        tmdbResults.innerHTML = results.map(movie => `
            <div class="tmdb-row">
                ${movie.poster
                    ? `<img class="thumb" src="${esc(movie.poster)}" alt="" loading="lazy">`
                    : '<span class="thumb" aria-hidden="true"></span>'}
                <div>
                    <strong>${esc(movie.title)}</strong> <span class="muted">${esc(movie.year)}</span>
                    <p>${esc(movie.overview || "No synopsis provided by TMDB.")}</p>
                </div>
                <button type="button" class="button button-small" data-use="${esc(movie.id)}">Use details</button>
            </div>`).join("");
    } catch (error) {
        tmdbStatus.textContent = error.message;
    } finally {
        tmdbButton.disabled = false;
    }
});

tmdbResults.addEventListener("click", async event => {
    const button = event.target.closest("[data-use]");
    if (!button || button.disabled) return;

    button.disabled = true;
    button.textContent = "Loading…";

    try {
        const { movie } = await adminApi("tmdb_movies.php", { action: "details", tmdb_id: button.dataset.use });
        const form = movieForm.elements;

        form.id.value = movie.id;
        form.title.value = movie.title;
        form.year.value = movie.year;
        form.genres.value = movie.genres;
        form.poster.value = movie.poster;
        form.backdrop.value = movie.backdrop;
        form.director.value = movie.director;
        form.director_photo.value = movie.director_photo;
        form.cast.value = movie.cast
            .map(person => person.photo ? `${person.name} | ${person.photo}` : person.name)
            .join("\n");
        form.description.value = movie.description;

        tmdbStatus.textContent = "Details filled in below. Add a YouTube trailer link if you have one, then add the movie.";
        form.youtube_url.focus();
    } catch (error) {
        tmdbStatus.textContent = error.message;
    } finally {
        button.disabled = false;
        button.textContent = "Use details";
    }
});

loadMovies();
