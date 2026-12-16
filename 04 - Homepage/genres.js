const $ = id => document.getElementById(id);

const reducedMotion = window.matchMedia(

    "(prefers-reduced-motion: reduce)"

).matches;

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/";

/* HELPERS */

function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, character => ({

        "&": "&amp;",

        "<": "&lt;",

        ">": "&gt;",

        '"': "&quot;",

        "'": "&#39;"

    })[character]);

}

function formatRating(rating) {

    const value = Number(rating || 0);

    return Number.isFinite(value)

        ? value.toFixed(1)

        : "N/A";

}

function loadingHTML(message) {

    return `<p class="no-results">${escapeHTML(message)}</p>`;

}

function refreshIcons() {

    if (typeof lucide !== "undefined") {

        lucide.createIcons();

    }

}

/* GENRE LOOKUP */

const GENRE_NAMES = {};

let genres = [];

let selectedGenre = null;

const movieIndex = new Map();

function register(movies) {

    movies.forEach(movie => {

        if (movie && movie.id) {

            movieIndex.set(String(movie.id), movie);

        }

    });

    return movies;

}

function getMovie(id) {

    return movieIndex.get(String(id));

}

/* TMDB */

async function fetchTMDB(type, {

    query = "",

    page = 1,

    genre = null,

    id = null

} = {}) {

    const parameters = new URLSearchParams({

        type,

        page: String(page)

    });

    if (query) {

        parameters.set("query", query);

    }

    if (genre !== null) {

        parameters.set("genre", String(genre));

    }

    if (id !== null) {

        parameters.set("id", String(id));

    }

    const response = await fetch(

        `tmdb_movies.php?${parameters.toString()}`

    );

    let data;

    try {

        data = await response.json();

    } catch {

        throw new Error(

            "The movie service returned an invalid response."

        );

    }

    if (!response.ok || !data || data.error) {

        throw new Error(

            data?.error || "Unable to fetch movie data."

        );

    }

    // Support both cached and direct TMDB response structures.
    const result = data.data ?? data;

    if (result.error) {

        throw new Error(result.error);

    }

    return result;

}

/* MOVIE NORMALIZATION */

function normalizeTMDBMovie(movie) {

    if (!movie || !movie.id) {

        return null;

    }

    const movieGenres = movie.genre_ids

        ? movie.genre_ids

            .map(id => GENRE_NAMES[id])

            .filter(Boolean)

        : (movie.genres || [])

            .map(genre => genre.name)

            .filter(Boolean);

    return {

        id: String(movie.id),

        title: movie.title ||

            movie.original_title ||

            "Untitled",

        year: movie.release_date

            ? Number(movie.release_date.slice(0, 4))

            : "N/A",

        rating: Number(movie.vote_average || 0),

        genres: movieGenres,

        director: "",

        cast: [],

        poster: movie.poster_path

            ? `${TMDB_IMAGE_BASE}w500${movie.poster_path}`

            : "",

        backdrop: movie.backdrop_path

            ? `${TMDB_IMAGE_BASE}original${movie.backdrop_path}`

            : "",

        backdropSmall: movie.backdrop_path

            ? `${TMDB_IMAGE_BASE}w780${movie.backdrop_path}`

            : "",

        description: movie.overview ||

            "No description available."

    };

}

/* MOVIE POSTERS */

function createPoster(movie) {

    const content = movie.poster

        ? `

            <img

                src="${escapeHTML(movie.poster)}"

                alt="${escapeHTML(movie.title)} poster"

                loading="lazy"

            >

        `

        : `

            <div class="poster-placeholder">

                ${escapeHTML(movie.title)}

            </div>

        `;

    return `<div class="movie-poster">${content}</div>`;

}

/* MOVIE CARDS */

function createMovieCard(movie) {
    const image = movie.backdropSmall || movie.backdrop || movie.poster || "";
    const releaseYear = movie.year && movie.year !== "N/A"
        ? String(movie.year)
        : "Release date unavailable";
    const genreText = (movie.genres || []).slice(0, 2).join(", ") || "Genre unavailable";
    const ratingText = Number(movie.rating) > 0
        ? `★ ${formatRating(movie.rating)}`
        : "Not rated";

    return `
        <article class="genre-search-card">
            <a
                href="#"
                class="genre-search-open"
                data-open-movie="${escapeHTML(movie.id)}"
                aria-label="View details for ${escapeHTML(movie.title)}"
            >
                <div class="genre-search-image">
                    ${image
                        ? `<img
                                src="${escapeHTML(image)}"
                                alt="${escapeHTML(movie.title)}"
                                loading="lazy"
                           >`
                        : `<div class="genre-search-placeholder">${escapeHTML(movie.title)}</div>`
                    }
                </div>

                <div class="genre-search-info">
                    <h3 class="genre-search-title">${escapeHTML(movie.title)}</h3>
                    <p class="genre-search-meta">
                        <span>${escapeHTML(releaseYear)}</span>
                        <span class="genre-search-separator">•</span>
                        <span>${escapeHTML(genreText)}</span>
                        <span class="genre-search-separator">•</span>
                        <span class="genre-search-rating">${escapeHTML(ratingText)}</span>
                    </p>
                </div>
            </a>
        </article>
    `;
}
/* RESULTS DISPLAY */

function renderMovieResults(movies, description) {

    if (!resultsContainer) return;

    if (!movies.length) {

        resultsContainer.innerHTML = loadingHTML(

            description.noResults

        );

        return;

    }

    resultsContainer.innerHTML = `

        <p class="search-results-count">

            ${movies.length} movies found ${description.countText}

        </p>

        ${movies.map(createMovieCard).join("")}

    `;

}

/* IMAGE FALLBACKS */

document.addEventListener("error", event => {

    const image = event.target;

    if (
        image.tagName !== "IMG" ||
        !image.closest(".genre-search-image, .movie-poster")
    ) {
        return;
    }

    const placeholder = document.createElement("div");
    const isGenreSearchImage = Boolean(image.closest(".genre-search-image"));

    placeholder.className = isGenreSearchImage
        ? "genre-search-placeholder"
        : "poster-placeholder";
    placeholder.textContent = image.alt.replace(/ poster$/, "");

    image.replaceWith(placeholder);

}, true);

/* PAGE ELEMENTS */

const genreList = $("genres-list");

const genreSearch = $("genre-search");

const resultsSection = $("genre-results-section");

const resultsContainer = $("genre-movies");

const resultsTitle = $("genre-results-title");

const backButton = $("back-to-genres");

function showGenreBrowser() {

    if (genreList) {

        genreList.hidden = false;

        if ($("genres-toolbar")) $("genres-toolbar").hidden = false;

    }

    if (resultsSection) {

        resultsSection.hidden = true;

    }

}

function showMovieResults() {

    if (genreList) {

        genreList.hidden = true;

        if ($("genres-toolbar")) $("genres-toolbar").hidden = true;

    }

    if (resultsSection) {

        resultsSection.hidden = false;

    }

}

/* GENRE CARDS */

const GENRE_ICONS = {
    "Action": "swords",
    "Adventure": "compass",
    "Animation": "palette",
    "Comedy": "laugh",
    "Crime": "siren",
    "Documentary": "video",
    "Drama": "drama",
    "Family": "users",
    "Fantasy": "wand-sparkles",
    "History": "landmark",
    "Horror": "ghost",
    "Music": "music",
    "Mystery": "fingerprint",
    "Romance": "heart",
    "Science Fiction": "rocket",
    "TV Movie": "tv",
    "Thriller": "zap",
    "War": "shield",
    "Western": "mountain"
};

function renderGenres() {
    const container = genreList;
    if (!container) return;

    const count = $("genres-count");

    if (!genres.length) {
        if (count) count.textContent = "";
        container.innerHTML = loadingHTML(
            "No genres are available right now."
        );
        return;
    }

    if (count) {
        count.textContent = `${genres.length} genres`;
    }

    container.innerHTML = genres.map(genre => `
        <button
            type="button"
            class="genre-card"
            data-genre="${Number(genre.id)}"
            aria-label="Browse ${escapeHTML(genre.name)} movies"
        >
            <span class="genre-card-media" aria-hidden="true"></span>
            <span class="genre-card-icon" aria-hidden="true">
                <i data-lucide="${GENRE_ICONS[genre.name] || "film"}"></i>
            </span>
            <i class="genre-card-arrow" data-lucide="arrow-up-right" aria-hidden="true"></i>
            <span class="genre-card-body">
                <span class="genre-card-name">${escapeHTML(genre.name)}</span>
                <span class="genre-card-label">Browse movies</span>
                <span class="genre-card-featured"></span>
            </span>
        </button>
    `).join("");

    refreshIcons();
    loadGenreCovers();
}

/* GENRE COVERS
   Each card borrows the poster of the most popular movie in that genre.
   Results are cached, so opening a genre afterwards needs no extra request. */

const genreCache = new Map();

function fetchGenreMovies(genre) {
    const key = Number(genre.id);

    if (!genreCache.has(key)) {
        const request = fetchTMDB("discover", { genre: genre.id })
            .then(data => (data.results || [])
                .map(normalizeTMDBMovie)
                .filter(Boolean))
            .catch(error => {
                genreCache.delete(key);
                throw error;
            });

        genreCache.set(key, request);
    }

    return genreCache.get(key);
}

const COVER_STORE_KEY = "cinemax_genre_covers_v1";
const COVER_TTL = 24 * 60 * 60 * 1000;
const COVER_SIZE = "w342"; // smaller poster = faster download, still sharp on cards

function readCoverStore() {
    try {
        const data = JSON.parse(localStorage.getItem(COVER_STORE_KEY) || "null");

        if (data && data.covers && Date.now() - data.time < COVER_TTL) {
            return data;
        }
    } catch {
        // storage unavailable: fall through to an empty store
    }

    return { time: Date.now(), covers: {} };
}

function saveCoverStore(store) {
    try {
        localStorage.setItem(COVER_STORE_KEY, JSON.stringify(store));
    } catch {
        // ignore quota / private-mode errors
    }
}

let coverRun = 0;

function loadGenreCovers() {
    const run = ++coverRun;
    const store = readCoverStore();
    const used = new Set();
    const pending = new Map();

    // Covers seen recently show instantly, with no requests at all.
    genres.forEach(genre => {
        const saved = store.covers[genre.id];

        if (saved) {
            used.add(saved.id);
            applyGenreCover(genre.id, saved);
        } else {
            pending.set(Number(genre.id), genre);
        }
    });

    if (!pending.size) return;

    // Only fetch what is on screen (plus a little ahead), six at a time.
    const queue = [];
    let active = 0;

    const pump = () => {
        while (active < 6 && queue.length) {
            const genre = queue.shift();
            active++;

            fetchGenreMovies(genre)
                .then(movies => {
                    if (run !== coverRun) return;

                    const pick = movies.find(
                        movie => movie.poster && !used.has(movie.id)
                    ) || movies.find(movie => movie.poster);

                    if (!pick) return;

                    const cover = {
                        id: pick.id,
                        title: pick.title,
                        poster: pick.poster
                    };

                    used.add(pick.id);
                    store.covers[genre.id] = cover;
                    saveCoverStore(store);
                    applyGenreCover(genre.id, cover);
                })
                .catch(() => {})
                .finally(() => {
                    active--;
                    pump();
                });
        }
    };

    const cards = [...genreList.querySelectorAll("[data-genre]")]
        .filter(card => pending.has(Number(card.dataset.genre)));

    if (!("IntersectionObserver" in window)) {
        cards.forEach(card => queue.push(pending.get(Number(card.dataset.genre))));
        pump();
        return;
    }

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;

            observer.unobserve(entry.target);
            queue.push(pending.get(Number(entry.target.dataset.genre)));
        });

        pump();
    }, { rootMargin: "300px" });

    cards.forEach(card => observer.observe(card));
}

function applyGenreCover(genreId, cover) {
    const card = genreList?.querySelector(`[data-genre="${Number(genreId)}"]`);
    if (!card) return;

    const media = card.querySelector(".genre-card-media");
    const featured = card.querySelector(".genre-card-featured");

    if (featured) {
        featured.textContent = `Popular: ${cover.title}`;
    }

    if (!media || !cover.poster) return;

    const image = new Image();
    image.alt = "";
    image.decoding = "async";

    image.onload = () => {
        media.appendChild(image);

        // Wait one frame so the fade-in actually plays.
        requestAnimationFrame(() => card.classList.add("has-cover"));
    };

    image.src = cover.poster.replace("/w500/", `/${COVER_SIZE}/`);
}

/* LOAD GENRES */

async function loadGenres() {

    if (!genreList) return;

    genreList.innerHTML = loadingHTML(

        "Loading movie genres..."

    );

    try {

        let list = null;

        try {
            const saved = JSON.parse(localStorage.getItem("cinemax_genres_v1") || "null");

            if (saved && Date.now() - saved.time < COVER_TTL && saved.genres?.length) {
                list = saved.genres;
            }
        } catch {
            // ignore unreadable storage
        }

        if (!list) {
            const data = await fetchTMDB("genres");
            list = data.genres || [];

            try {
                localStorage.setItem("cinemax_genres_v1", JSON.stringify({ time: Date.now(), genres: list }));
            } catch {
                // ignore quota / private-mode errors
            }
        }

        genres = list;

        Object.keys(GENRE_NAMES).forEach(id => {

            delete GENRE_NAMES[id];

        });

        genres.forEach(genre => {

            GENRE_NAMES[genre.id] = genre.name;

        });

        renderGenres();

    } catch (error) {

        console.error("Genre loading error:", error);

        const message = error.message === "TMDB_API_KEY is not configured."

            ? "Copy tmdb_config.example.php to tmdb_config.php and add your TMDB API key to load genres."

            : "Unable to load genres. Please try again later.";

        genreList.innerHTML = loadingHTML(

            message

        );

    }

}

/* REQUEST TRACKING */

let movieRequestNumber = 0;

let searchRequestNumber = 0;

let searchTimer = null;

/* GENRE MOVIES */

async function showGenre(genreId) {

    const genre = genres.find(

        item => Number(item.id) === Number(genreId)

    );

    if (!genre) return;

    clearTimeout(searchTimer);

    searchRequestNumber++;

    movieRequestNumber++;

    const current = movieRequestNumber;

    selectedGenre = Number(genre.id);

    if (genreSearch) {

        genreSearch.value = "";

    }

    if (resultsTitle) {

        resultsTitle.innerHTML = `${escapeHTML(genre.name)} <em>Movies</em>`;

    }

    if (resultsContainer) {

        resultsContainer.innerHTML = loadingHTML(

            `Loading ${genre.name} movies...`

        );

    }

    showMovieResults();

    if (resultsSection) {

        resultsSection.scrollIntoView({

            behavior: reducedMotion ? "auto" : "smooth",

            block: "start"

        });

    }

    try {

        const movies = register(await fetchGenreMovies(genre));

        if (current !== movieRequestNumber) return;

        renderMovieResults(movies, {

            countText: `in ${genre.name}`,

            noResults: `No ${genre.name} movies were found.`

        });

    } catch (error) {

        if (current !== movieRequestNumber) return;

        console.error("Genre movie loading error:", error);

        if (resultsContainer) {

            resultsContainer.innerHTML = loadingHTML(

                "Unable to load movies. Please try again."

            );

        }

    }

}

/* MOVIE SEARCH */

async function searchGenreMovies(query) {

    const term = query.trim();

    if (!term) {

        searchRequestNumber++;

        movieRequestNumber++;

        selectedGenre = null;

        showGenreBrowser();

        return;

    }

    selectedGenre = null;

    const current = ++searchRequestNumber;

    movieRequestNumber++;

    if (resultsTitle) {

        resultsTitle.innerHTML = "Search <em>Results</em>";

    }

    if (resultsContainer) {

        resultsContainer.innerHTML = loadingHTML(

            "Searching movies..."

        );

    }

    showMovieResults();

    try {

        const data = await fetchTMDB("search", {

            query: term

        });

        if (current !== searchRequestNumber) return;

        const movies = register(

            (data.results || [])

                .map(normalizeTMDBMovie)

                .filter(Boolean)

        );

        renderMovieResults(movies, {

            countText: `for "${escapeHTML(term)}"`,

            noResults: `No movies found for "${term}".`

        });

    } catch (error) {

        if (current !== searchRequestNumber) return;

        console.error("Genre movie search error:", error);

        if (resultsContainer) {

            resultsContainer.innerHTML = loadingHTML(

                "Unable to search movies right now."

            );

        }

    }

}

/* SEARCH INPUT */

if (genreSearch) {

    genreSearch.addEventListener("input", () => {

        clearTimeout(searchTimer);

        const query = genreSearch.value.trim();

        if (!query) {

            searchGenreMovies("");

            return;

        }

        searchTimer = setTimeout(() => {

            searchGenreMovies(query);

        }, 350);

    });

}

/* BACK TO GENRES */

if (backButton) {

    backButton.addEventListener("click", () => {

        clearTimeout(searchTimer);

        searchRequestNumber++;

        movieRequestNumber++;

        selectedGenre = null;

        if (genreSearch) {

            genreSearch.value = "";

        }

        if (resultsContainer) {

            resultsContainer.innerHTML = "";

        }

        showGenreBrowser();

        if (genreList) {

            genreList.scrollIntoView({

                behavior: reducedMotion ? "auto" : "smooth",

                block: "start"

            });

        }

    });

}

/* MOVIE DETAILS POPUP
   The popup is shared with the homepage (movie_modal.js): trailer,
   Continue Watching, watchlist, reviews, cast and person details. */

function openMovie(id) {

    if (!window.CineMaxModal) {

        console.warn("movie_modal.js is not loaded.");

        return;

    }

    // Cards on this page know a little about each movie already.
    CineMaxModal.openMovie(getMovie(id) || String(id));

}

/* CLICK EVENTS */

document.addEventListener("click", event => {

    if (!(event.target instanceof Element)) return;

    const target = event.target;

    const genreButton = target.closest("[data-genre]");

    if (genreButton) {

        showGenre(genreButton.dataset.genre);

        return;

    }

    // Buttons inside the popup ("More Like This") are handled by the popup.
    const movieButton = target.closest("[data-open-movie]");

    if (movieButton && !movieButton.closest("#movie-modal")) {

        event.preventDefault();

        openMovie(movieButton.dataset.openMovie);

    }

});

showGenreBrowser();

loadGenres();

/* WARM UP ON HOVER */

document.addEventListener("pointerover", event => {
    if (!(event.target instanceof Element)) return;

    const card = event.target.closest(".genre-card[data-genre]");
    if (!card) return;

    const genre = genres.find(item => Number(item.id) === Number(card.dataset.genre));

    if (genre) {
        fetchGenreMovies(genre).catch(() => {});
    }
});