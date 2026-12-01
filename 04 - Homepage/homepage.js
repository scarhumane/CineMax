const $ = id => document.getElementById(id);

const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
).matches;

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/";

function refreshIcons() {
    if (typeof lucide !== "undefined") {
        lucide.createIcons();
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

const formatRating = rating => {
    const value = Number(rating || 0);
    return Number.isFinite(value) ? value.toFixed(1) : "N/A";
};


/* ACCOUNT WATCHLIST - PHP JSON STORAGE */

let watchlistCache = [];
let watchlistLoaded = false;

function getWatchlist() {
    return watchlistCache;
}

function isSaved(id) {
    return watchlistCache.some(movie => String(movie.id) === String(id));
}

function notifyWatchlistChange() {
    document.dispatchEvent(new CustomEvent("watchlist:change"));
}

async function loadWatchlist() {
    const response = await fetch("watchlist_api.php?action=list", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store"
    });

    const data = await response.json();

    if (!response.ok || data.error) {
        throw new Error(data.error || "Unable to load your watchlist.");
    }

    watchlistCache = Array.isArray(data.watchlist) ? data.watchlist : [];
    watchlistLoaded = true;
    notifyWatchlistChange();

    return watchlistCache;
}

async function sendWatchlistAction(action, payload = {}) {
    const response = await fetch("watchlist_api.php", {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ action, ...payload })
    });

    const data = await response.json();

    if (!response.ok || data.error) {
        throw new Error(data.error || "Unable to update your watchlist.");
    }

    watchlistCache = Array.isArray(data.watchlist) ? data.watchlist : [];
    watchlistLoaded = true;
    notifyWatchlistChange();

    return data;
}

async function addToWatchlist(movie) {
    if (!movie || !movie.id || isSaved(movie.id)) return false;

    await sendWatchlistAction("add", { movie });
    return true;
}

async function removeFromWatchlist(id) {
    if (!id) return false;

    await sendWatchlistAction("remove", { id: String(id) });
    return true;
}

async function toggleWatchlist(movie) {
    if (!movie || !movie.id) return false;

    if (isSaved(movie.id)) {
        await removeFromWatchlist(movie.id);
        return false;
    }

    await addToWatchlist(movie);
    return true;
}

const GENRE_NAMES = {
    28: "Action",
    12: "Adventure",
    16: "Animation",
    35: "Comedy",
    80: "Crime",
    99: "Documentary",
    18: "Drama",
    10751: "Family",
    14: "Fantasy",
    36: "History",
    27: "Horror",
    10402: "Music",
    9648: "Mystery",
    10749: "Romance",
    878: "Sci-Fi",
    10770: "TV Movie",
    53: "Thriller",
    10752: "War",
    37: "Western"
};

/* MOVIE DATA */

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

/* SAMPLE MOVIES (only used as a fallback if the API fails) */

const SAMPLE_MOVIES = register([
    {
        id: "dark-knight",
        title: "The Dark Knight",
        year: 2008,
        rating: 9.0,
        genres: ["Action", "Crime", "Drama"],
        director: "Christopher Nolan",
        cast: ["Christian Bale", "Heath Ledger"],
        poster: "https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg",
        backdrop: "",
        backdropSmall: "",
        description: "When the Joker threatens Gotham, Batman faces one of his greatest challenges.",
        trending: true,
        topRated: true
    },
    {
        id: "truman-show",
        title: "The Truman Show",
        year: 1998,
        rating: 8.2,
        genres: ["Drama", "Comedy", "Sci-Fi"],
        director: "Peter Weir",
        cast: ["Jim Carrey", "Laura Linney"],
        poster: "https://image.tmdb.org/t/p/w500/vuza0Wq239yBXOadKlGwJsZJFE.jpg",
        backdrop: "",
        backdropSmall: "",
        description: "A man slowly discovers that his entire life may be one big television show.",
        trending: true,
        topRated: true
    },
    {
        id: "dead-poets",
        title: "Dead Poets Society",
        year: 1989,
        rating: 8.1,
        genres: ["Drama"],
        director: "Peter Weir",
        cast: ["Robin Williams", "Ethan Hawke"],
        poster: "",
        backdrop: "",
        backdropSmall: "",
        description: "An inspiring teacher encourages his students to think differently and embrace life.",
        trending: true,
        topRated: true
    },
    {
        id: "titanic",
        title: "Titanic",
        year: 1997,
        rating: 7.9,
        genres: ["Romance", "Drama"],
        director: "James Cameron",
        cast: ["Leonardo DiCaprio", "Kate Winslet"],
        poster: "https://image.tmdb.org/t/p/w500/9xjZS2rlVxm8SFx8kPC3aIGCOYQ.jpg",
        backdrop: "",
        backdropSmall: "",
        description: "Two young people from different worlds meet aboard the legendary Titanic.",
        trending: true,
        topRated: true
    },
    {
        id: "home-alone",
        title: "Home Alone",
        year: 1990,
        rating: 7.7,
        genres: ["Comedy", "Family"],
        director: "Chris Columbus",
        cast: ["Macaulay Culkin", "Joe Pesci"],
        poster: "https://image.tmdb.org/t/p/w500/onTSipZ8R3bliBdKfPtsDuHTdlL.jpg",
        backdrop: "",
        backdropSmall: "",
        description: "A young boy is accidentally left home alone during the holidays.",
        trending: true,
        topRated: true
    },
    {
        id: "inception",
        title: "Inception",
        year: 2010,
        rating: 8.8,
        genres: ["Sci-Fi", "Action", "Thriller"],
        director: "Christopher Nolan",
        cast: ["Leonardo DiCaprio", "Joseph Gordon-Levitt"],
        poster: "",
        backdrop: "",
        backdropSmall: "",
        description: "A skilled thief enters people's dreams to steal valuable secrets.",
        trending: true,
        topRated: true
    },
    {
        id: "shawshank-redemption",
        title: "The Shawshank Redemption",
        year: 1994,
        rating: 9.3,
        genres: ["Drama"],
        director: "Frank Darabont",
        cast: [],
        poster: "",
        backdrop: "",
        backdropSmall: "",
        description: "A banker forms a friendship and finds hope during a life sentence in prison.",
        trending: false,
        topRated: true
    },
    {
        id: "the-godfather",
        title: "The Godfather",
        year: 1972,
        rating: 9.2,
        genres: ["Crime", "Drama"],
        director: "Francis Ford Coppola",
        cast: [],
        poster: "",
        backdrop: "",
        backdropSmall: "",
        description: "The aging patriarch of a crime family transfers control to his reluctant son.",
        trending: false,
        topRated: true
    },
    {
        id: "schindlers-list",
        title: "Schindler's List",
        year: 1993,
        rating: 9.0,
        genres: ["Drama", "History"],
        director: "Steven Spielberg",
        cast: [],
        poster: "",
        backdrop: "",
        backdropSmall: "",
        description: "A businessman risks everything to save lives during the Holocaust.",
        trending: false,
        topRated: true
    },
    {
        id: "12-angry-men",
        title: "12 Angry Men",
        year: 1957,
        rating: 9.0,
        genres: ["Drama"],
        director: "Sidney Lumet",
        cast: [],
        poster: "",
        backdrop: "",
        backdropSmall: "",
        description: "A juror challenges his peers to reconsider a verdict in a murder trial.",
        trending: false,
        topRated: true
    }
]);

/* TMDB */

async function fetchTMDB(type, {
    query = "",
    page = 1,
    id = null,
    genre = null,
    from = null,
    to = null
} = {}) {
    const parameters = new URLSearchParams({
        type,
        page: String(page)
    });

    if (query) parameters.set("query", query);
    if (id !== null) parameters.set("id", String(id));
    if (genre !== null) parameters.set("genre", String(genre));
    if (from) parameters.set("from", from);
    if (to) parameters.set("to", to);

    // tmdb_movies.php sends its own Cache-Control header, so the browser can
    // reuse successful responses for a few minutes.
    const response = await fetch(`tmdb_movies.php?${parameters.toString()}`);

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("The movie service returned an invalid response.");
    }

    if (!response.ok || !data || data.error) {
        throw new Error(data?.error || "Unable to fetch movie data.");
    }

    // Support both cached and direct TMDB response structures.
    const result = data.data ?? data;

    if (result.error) {
        throw new Error(result.error);
    }

    return result;
}

function normalizeTMDBMovie(movie) {
    if (!movie || !movie.id) {
        return null;
    }

    const title =
        movie.title ||
        movie.name ||
        movie.original_title ||
        movie.original_name ||
        "Untitled";

    // Find an existing sample movie with the same title.
    const sampleMovie = SAMPLE_MOVIES.find(sample =>
        sample.title.toLowerCase() === title.toLowerCase()
    );

    const genres = movie.genre_ids
        ? movie.genre_ids.map(id => GENRE_NAMES[id]).filter(Boolean)
        : (movie.genres || []).map(genre => genre.name).filter(Boolean);

    return {
        id: String(movie.id),
        title,

        year: (movie.release_date || movie.first_air_date)
            ? Number((movie.release_date || movie.first_air_date).slice(0, 4))
            : "N/A",

        releaseDate: movie.release_date || movie.first_air_date || "",

        rating: Number(movie.vote_average || 0),

        genres,

        director: "",
        cast: [],

        // Use the TMDB poster first, then the sample poster.
        poster: movie.poster_path
            ? `${TMDB_IMAGE_BASE}w500${movie.poster_path}`
            : (sampleMovie?.poster || ""),

        backdrop: movie.backdrop_path
            ? `${TMDB_IMAGE_BASE}w1280${movie.backdrop_path}`
            : (sampleMovie?.backdrop || ""),

        backdropSmall: movie.backdrop_path
            ? `${TMDB_IMAGE_BASE}w780${movie.backdrop_path}`
            : (sampleMovie?.backdropSmall || ""),

        description: movie.overview ||
            sampleMovie?.description ||
            "No description available.",

        mediaType: movie.media_type === "tv" || movie.name
            ? "tv"
            : "movie",

        trending: false,
        topRated: false
    };
}


/* IMAGE FALLBACKS */
document.addEventListener("error", event => {
    const image = event.target;

    if (
        !image ||
        image.tagName !== "IMG" ||
        !image.closest(
            ".movie-poster, .continue-thumb, .backdrop-open, .home-backdrop-open"
        )
    ) {
        return;
    }

    // Avoid repeatedly attempting the same failed fallback.
    if (image.dataset.fallbackAttempted !== "true") {
        image.dataset.fallbackAttempted = "true";

        const posterContainer = image.closest(".movie-poster");

        if (posterContainer) {
            const title = image.alt.replace(/ poster$/, "");

            const sampleMovie = SAMPLE_MOVIES.find(
                movie => movie.title.toLowerCase() === title.toLowerCase()
            );

            if (
                sampleMovie?.poster &&
                sampleMovie.poster !== image.src
            ) {
                image.src = sampleMovie.poster;
                return;
            }
        }
    }

    const placeholder = document.createElement("div");

    placeholder.className = "poster-placeholder";
    placeholder.textContent = image.alt.replace(/ poster$/, "");

    image.replaceWith(placeholder);

}, true);


/* MOVIE CARDS */

function createPoster(movie) {
    const content = movie.poster
        ? `<img src="${escapeHTML(movie.poster)}"
                alt="${escapeHTML(movie.title)} movie image"
                loading="lazy">`
        : `<div class="poster-placeholder">${escapeHTML(movie.title)}</div>`;

    return `<div class="movie-poster">${content}</div>`;
}


function createMovieCard(movie, extraContent = "") {
    const image =
        movie.backdropSmall ||
        movie.backdrop ||
        movie.poster ||
        "";

    const releaseDate = movie.releaseDate
        ? new Date(`${movie.releaseDate}T00:00:00`).toLocaleDateString(
            "en-US",
            {
                month: "short",
                day: "numeric",
                year: "numeric"
            }
        )
        : movie.year || "Release date unavailable";

    return `
        <article class="home-backdrop-card">
            <a href="#"
               class="home-backdrop-open"
               data-open-movie="${escapeHTML(movie.id)}"
               aria-label="View details for ${escapeHTML(movie.title)}">

                ${image
                    ? `<img
                        src="${escapeHTML(image)}"
                        alt="${escapeHTML(movie.title)}"
                        loading="lazy">`
                    : `<div class="home-backdrop-placeholder">
                        ${escapeHTML(movie.title)}
                    </div>`}

                <div class="home-backdrop-overlay">
                    <span class="home-backdrop-date">
                        ${escapeHTML(releaseDate)}
                    </span>

                    <h3 class="home-backdrop-title">
                        ${escapeHTML(movie.title)}
                    </h3>

                    <span class="home-backdrop-rating">
                        ★ ${formatRating(movie.rating)}
                    </span>
                </div>
            </a>

            ${extraContent}
        </article>
    `;
}

function createBackdropCard(movie) {
    const image = movie.backdropSmall || movie.backdrop || movie.poster;
    const today = new Date().toISOString().slice(0, 10);
    const isUpcoming = Boolean(movie.releaseDate) && movie.releaseDate > today;
    const reminder = String(movie.id) !== "1003596" && isUpcoming
        ? `<button type="button" class="remind-button ${isReminderSaved(movie.id) ? "is-saved" : ""}" data-remind-movie="${escapeHTML(movie.id)}" aria-pressed="${isReminderSaved(movie.id)}">${isReminderSaved(movie.id) ? "Reminder saved" : "Remind me"}</button>`
        : "";
    const releaseText = isUpcoming
        ? new Date(`${movie.releaseDate}T00:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
        : (movie.year && movie.year !== "N/A"
            ? String(movie.year)
            : "Release date unavailable");
    const genreText = (movie.genres || []).slice(0, 2).join(", ") || "Genre unavailable";
    const ratingText = Number(movie.rating) > 0
        ? `\u2605 ${formatRating(movie.rating)}`
        : "Not rated";
    return `
        <article class="backdrop-card">
            <a href="#" class="backdrop-open" data-open-movie="${escapeHTML(movie.id)}" aria-label="View details for ${escapeHTML(movie.title)}">
                <div class="backdrop-image">
                    ${image
                        ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(movie.title)}" loading="lazy" decoding="async">`
                        : `<div class="backdrop-placeholder">${escapeHTML(movie.title)}</div>`}
                </div>
                <div class="backdrop-info">
                    <h3 class="backdrop-title">${escapeHTML(movie.title)}</h3>
                    <p class="backdrop-meta">
                        <span>${escapeHTML(releaseText)}</span>
                        <span class="backdrop-separator">\u2022</span>
                        <span>${escapeHTML(genreText)}</span>
                        <span class="backdrop-separator">\u2022</span>
                        <span class="backdrop-rating">${escapeHTML(ratingText)}</span>
                    </p>
                </div>
            </a>
            ${reminder}
        </article>
    `;
}
function renderBackdropRow(id, movies, loadingText) {
    const container = $(id);
    if (!container) return;
    container.innerHTML = movies.length
        ? movies.slice(0, 20).map(createBackdropCard).join("")
        : loadingHTML(loadingText);
}

function createContinueCard(item) {
    const movie = continueMovie(item);
    const source = movie.backdropSmall || movie.poster;
    const progress = continueProgress(item);
    const timeLeft = Math.max(0, Math.ceil(item.duration - item.position));

    const thumb = source
        ? `<img src="${escapeHTML(source)}"
                alt="${escapeHTML(movie.title)}"
                loading="lazy"
                class="${movie.backdropSmall ? "" : "from-poster"}">`
        : `<div class="poster-placeholder">${escapeHTML(movie.title)}</div>`;

    return `
        <article class="movie-card continue-card">
            <a href="#" class="movie-open"
               data-open-movie="${escapeHTML(movie.id)}">

                <div class="continue-thumb">
                    ${thumb}
                </div>

                <div class="movie-info">
                    <h3>${escapeHTML(movie.title)}</h3>

                    <div class="progress-container">
                        <div class="progress-bar"
                             role="progressbar"
                             aria-valuemin="0"
                             aria-valuemax="100"
                             aria-valuenow="${progress}">
                            <div class="progress-fill"
                                 style="width:${progress}%">
                            </div>
                        </div>

                        <p>${escapeHTML(formatClock(timeLeft))} left</p>
                    </div>
                </div>
            </a>
        </article>
    `;
}

function createTopCard(movie, rank) {
    return `
        <li class="top-card ${rank === 1 ? "is-first" : ""}">
            <span class="top-rank" aria-hidden="true">${rank}</span>
            ${createBackdropCard(movie)}
        </li>
    `;
}

/* MOVIE MODAL */

let lastFocused = null;
let modalRequestNumber = 0;

const PERSONAL_RATING_KEY = "cinemax-personal-ratings";

function getModal() {
    return $("movie-modal");
}

function getPersonalRatings() {
    try {
        return JSON.parse(
            localStorage.getItem(PERSONAL_RATING_KEY)
        ) || {};
    } catch {
        return {};
    }
}

function savePersonalRating(movieId, rating) {
    const ratings = getPersonalRatings();

    ratings[String(movieId)] = rating;

    try {
        localStorage.setItem(
            PERSONAL_RATING_KEY,
            JSON.stringify(ratings)
        );
    } catch (error) {
        console.warn("Unable to save your rating:", error);
    }
}

function showModal() {
    const modal = getModal();

    if (!modal) return;

    modal.hidden = false;
    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");

    document.body.classList.add("modal-open");

    modal.querySelector(".modal-close")?.focus();

    refreshIcons();
}

function updateWatchButton(button, movie) {
    if (!button) return;

    const saved = isSaved(movie.id);

    button.textContent = saved
        ? "Remove from Watchlist"
        : "Add to Watchlist";

    button.classList.toggle("is-saved", saved);
    button.setAttribute("aria-pressed", String(saved));
}

function renderPersonalRating(movie) {
    const ratings = getPersonalRatings();
    const currentRating = Number(ratings[String(movie.id)] || 0);

    return `
        <section class="modal-section personal-rating-section">
            <h3>Your Rating</h3>

            <div class="personal-rating-stars"
                 role="group"
                 aria-label="Rate this movie">

                ${[1, 2, 3, 4, 5].map(star => `
                    <button
                        type="button"
                        class="personal-star ${star <= currentRating ? "active" : ""}"
                        data-personal-rating="${star}"
                        data-rating-movie="${escapeHTML(movie.id)}"
                        aria-label="${star} out of 5 stars"
                        aria-pressed="${star === currentRating}">
                        \u2605
                    </button>
                `).join("")}
            </div>

            <p class="personal-rating-label">
                ${currentRating
                    ? `Your rating: ${currentRating}/5`
                    : "Select a rating"}
            </p>
        </section>
    `;
}

function renderProviders(providerData) {
    if (!providerData) {
        return `
            <section class="modal-section">
                <h3>Where to Watch</h3>
                <p class="modal-muted">
                    No Philippine streaming availability information found.
                </p>
            </section>
        `;
    }

    const providers = [
        ...(providerData.flatrate || []),
        ...(providerData.free || []),
        ...(providerData.ads || []),
        ...(providerData.rent || []),
        ...(providerData.buy || [])
    ];

    const uniqueProviders = [
        ...new Map(
            providers.map(provider => [
                provider.provider_id,
                provider
            ])
        ).values()
    ];

    if (!uniqueProviders.length) {
        return `
            <section class="modal-section">
                <h3>Where to Watch</h3>
                <p class="modal-muted">
                    No Philippine streaming providers are currently listed.
                </p>
            </section>
        `;
    }

    const providerLink = providerData.link;

    return `
        <section class="modal-section">
            <h3>Where to Watch <span>Philippines</span></h3>

            <div class="provider-list">
                ${uniqueProviders.map(provider => `
                    <a
                        class="provider-item"
                        ${providerLink
                            ? `href="${escapeHTML(providerLink)}"
                               target="_blank"
                               rel="noopener noreferrer"`
                            : ""}
                        aria-label="${escapeHTML(provider.provider_name)}">

                        ${provider.logo_path
                            ? `<img
                                src="${TMDB_IMAGE_BASE}w92${escapeHTML(provider.logo_path)}"
                                alt=""
                                loading="lazy">`
                            : ""}

                        <span>${escapeHTML(provider.provider_name)}</span>
                    </a>
                `).join("")}
            </div>

            <p class="modal-muted">
                Availability is provided by TMDB and may change.
            </p>
        </section>
    `;
}

function renderCast(cast) {
    if (!cast || !cast.length) {
        return "";
    }

    return `
        <section class="modal-section">
            <h3>Cast</h3>
            <div class="modal-cast-grid">
                ${cast.slice(0, 12).map(person => `
                    <button type="button"
                            class="modal-cast-item"
                            ${person.id ? `data-open-person="${escapeHTML(person.id)}"` : "disabled"}
                            aria-label="View details for ${escapeHTML(person.name)}">
                        ${person.profile_path
                            ? `<img
                                src="${TMDB_IMAGE_BASE}w185${escapeHTML(person.profile_path)}"
                                alt="${escapeHTML(person.name)}"
                                loading="lazy">`
                            : `<div class="cast-placeholder">
                                <i data-lucide="user"></i>
                            </div>`}
                        <p>${escapeHTML(person.name)}</p>
                        <span>${escapeHTML(person.character || "")}</span>
                    </button>
                `).join("")}
            </div>
        </section>
    `;
}

function renderRecommendations(recommendations) {
    const movies = (recommendations || [])
        .map(normalizeTMDBMovie)
        .filter(Boolean);

    register(movies);

    if (!movies.length) {
        return `
            <section class="modal-section">
                <h3>More Like This</h3>
                <p class="modal-muted">No recommendations available.</p>
            </section>
        `;
    }

    return `
        <section class="modal-section">
            <h3>More Like This</h3>
            <div class="modal-recommendations">
                ${movies.slice(0, 8).map(movie => `
                    <button
                        type="button"
                        class="recommendation-card"
                        data-open-movie="${escapeHTML(movie.id)}">
                        ${movie.poster
                            ? `<img
                                src="${escapeHTML(movie.poster)}"
                                alt="${escapeHTML(movie.title)} movie image"
                                loading="lazy">`
                            : `<div class="poster-placeholder">
                                ${escapeHTML(movie.title)}
                            </div>`}
                        <span>${escapeHTML(movie.title)}</span>
                        <small>${escapeHTML(movie.year)}</small>
                    </button>
                `).join("")}
            </div>
        </section>
    `;
}


/* ACCOUNT-BASED COMMUNITY REVIEWS */

let reviewCsrfToken = "";

function renderReviewSection(movieId, kind = "movie") {
    return `
        <section class="modal-section reviews-section"
                 data-reviews-section
                 data-movie-id="${escapeHTML(movieId)}"
                 data-review-kind="${escapeHTML(kind)}">
            <div class="reviews-heading">
                <div>
                    <h3>Community Reviews</h3>
                    <p class="modal-muted" data-review-summary>Loading reviews...</p>
                </div>
            </div>
            <div class="review-form-container" data-review-form-container>
                <p class="modal-muted">Loading your review form...</p>
            </div>
            <div class="community-review-list" data-review-list aria-live="polite">
                <p class="modal-muted">Loading community reviews...</p>
            </div>
        </section>
    `;
}

function formatReviewDate(value) {
    if (!value) return "Recently";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Recently";

    return date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

function renderReviewForm(movieId, kind, ownReview = null) {
    const text = ownReview?.text || "";

    return `
        <form class="review-form" data-review-form>
            <h4>${ownReview ? "Edit your review" : "Write a review"}</h4>
            <p class="review-rating-note">
                Your review will use the rating you selected above.
            </p>

            <textarea id="review-text-${escapeHTML(movieId)}"
                      name="text"
                      rows="4"
                      minlength="3"
                      maxlength="1500"
                      placeholder="What did you think about this movie?"
                      required>${escapeHTML(text)}</textarea>

            <div class="review-form-footer">
                <small>3–1,500 characters</small>
                <button type="submit" class="review-submit-button">
                    ${ownReview ? "Update review" : "Post review"}
                </button>
            </div>
            <p class="review-feedback" data-review-feedback role="status"></p>
        </form>
    `;
}

function renderCommunityReviews(reviews, movieId, kind) {
    if (!reviews.length) {
        return `
            <div class="reviews-empty-state">
                <p>No community reviews yet.</p>
                <span>Be the first CineMax member to share your thoughts.</span>
            </div>
        `;
    }

    return reviews.map(review => `
        <article class="community-review" data-review-id="${escapeHTML(review.id)}">
            <div class="community-review-top">
                <div class="reviewer-avatar" aria-hidden="true">
                    ${review.photo
                        ? `<img src="${escapeHTML(review.photo)}" alt="">`
                        : escapeHTML(String(review.name || "U").trim().charAt(0).toUpperCase())}
                </div>
                <div class="reviewer-details">
                    <strong>${escapeHTML(review.name || "CineMax member")}</strong>
                    <span>${escapeHTML(formatReviewDate(review.created))}</span>
                </div>
                <span class="community-review-rating" aria-label="${Number(review.rating)} out of 5 stars">
                    ${"★".repeat(Math.max(0, Math.min(5, Number(review.rating) || 0)))}
                    <small>${Number(review.rating)}/5</small>
                </span>
            </div>
            <p class="community-review-text">${escapeHTML(review.text || "")}</p>
            ${review.mine ? `
                <div class="community-review-actions">
                    <span class="your-review-label">Your review</span>
                    <button type="button"
                            class="review-delete-button"
                            data-delete-review="${escapeHTML(review.id)}"
                            data-review-movie="${escapeHTML(movieId)}"
                            data-review-kind="${escapeHTML(kind)}">
                        Delete
                    </button>
                </div>
            ` : ""}
        </article>
    `).join("");
}

function paintMovieReviews(section, data, movieId, kind) {
    if (!section?.isConnected) return;

    const summary = section.querySelector("[data-review-summary]");
    const formContainer = section.querySelector("[data-review-form-container]");
    const list = section.querySelector("[data-review-list]");
    const reviews = Array.isArray(data.reviews) ? data.reviews : [];
    const ownReview = reviews.find(review => review.mine) || null;

    if (summary) {
        const count = Number(data.count || 0);
        const average = Number(data.average || 0);
        summary.textContent = count
            ? `${average.toFixed(1)}/5 · ${count} ${count === 1 ? "review" : "reviews"}`
            : "No ratings yet";
    }

    if (formContainer) {
        formContainer.innerHTML = renderReviewForm(movieId, kind, ownReview);
    }

    if (list) {
        list.innerHTML = renderCommunityReviews(reviews, movieId, kind);
    }
}

async function loadMovieReviews(movieId, kind = "movie") {
    const section = document.querySelector(
        `[data-reviews-section][data-movie-id="${CSS.escape(String(movieId))}"]`
    );

    if (!section) return;

    const parameters = new URLSearchParams({
        kind,
        movie_id: String(movieId)
    });

    try {
        const response = await fetch(`reviews.php?${parameters.toString()}`, {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store"
        });

        const data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(data.error || "Unable to load reviews.");
        }

        if (data.csrf_token) reviewCsrfToken = data.csrf_token;

        // Keep the existing Your Rating stars and the review rating in sync.
        const ownReview = Array.isArray(data.reviews)
            ? data.reviews.find(review => review.mine)
            : null;
        if (ownReview && Number(ownReview.rating) >= 1 && Number(ownReview.rating) <= 5) {
            savePersonalRating(movieId, Number(ownReview.rating));
            const movie = getMovie(movieId);
            const personalSection = document.querySelector(
                ".personal-rating-section"
            );
            if (movie && personalSection) {
                personalSection.outerHTML = renderPersonalRating(movie);
            }
        }

        paintMovieReviews(section, data, movieId, kind);
    } catch (error) {
        console.error("Unable to load community reviews:", error);

        const formContainer = section.querySelector("[data-review-form-container]");
        const list = section.querySelector("[data-review-list]");
        const summary = section.querySelector("[data-review-summary]");

        if (summary) summary.textContent = "Reviews are currently unavailable.";
        if (formContainer) {
            formContainer.innerHTML = `<p class="modal-muted">${escapeHTML(error.message)}</p>`;
        }
        if (list) list.innerHTML = "";
    }
}

async function saveMovieReview(form) {
    const section = form.closest("[data-reviews-section]");
    if (!section) return;

    const movieId = section.dataset.movieId;
    const kind = section.dataset.reviewKind || "movie";
    const submitButton = form.querySelector('[type="submit"]');
    const feedback = form.querySelector("[data-review-feedback]");
    const rating = Number(getPersonalRatings()[String(movieId)] || 0);
    const text = form.elements.text.value.trim();
    const movie = getMovie(movieId);
    const movieTitle = movie?.title || movie?.name || "";

    if (rating < 1 || rating > 5) {
        if (feedback) feedback.textContent = "Please choose a rating in the Your Rating section above first.";
        return;
    }

    if (submitButton) submitButton.disabled = true;
    if (feedback) feedback.textContent = "Saving your review...";

    try {
        const response = await fetch("reviews.php", {
            method: "POST",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json",
                "X-CSRF-Token": reviewCsrfToken
            },
            body: JSON.stringify({
                kind,
                movie_id: movieId,
                movie_title: movieTitle,
                movie_metadata: movie ? {
                    year: movie.year,
                    genres: movie.genres,
                    poster: movie.poster,
                    backdrop: movie.backdrop,
                    description: movie.description
                } : {},
                rating,
                text
            })
        });

        const data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(data.error || "Unable to save your review.");
        }

        if (data.csrf_token) reviewCsrfToken = data.csrf_token;

        // Posting/updating a review also updates the existing personal rating.
        savePersonalRating(movieId, rating);
        const personalSection = document.querySelector(
            ".personal-rating-section"
        );
        if (movie && personalSection) {
            personalSection.outerHTML = renderPersonalRating(movie);
        }

        paintMovieReviews(section, data, movieId, kind);

        const newFeedback = section.querySelector("[data-review-feedback]");
        if (newFeedback) newFeedback.textContent = "Your review has been saved.";
    } catch (error) {
        console.error("Unable to save review:", error);
        if (feedback) feedback.textContent = error.message;
    } finally {
        if (submitButton?.isConnected) submitButton.disabled = false;
    }
}

async function deleteMovieReview(button) {
    const movieId = button.dataset.reviewMovie;
    const kind = button.dataset.reviewKind || "movie";
    const reviewId = button.dataset.deleteReview;

    if (!movieId || !reviewId || !window.confirm("Delete your review for this title?")) {
        return;
    }

    button.disabled = true;

    try {
        const response = await fetch("reviews.php", {
            method: "DELETE",
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json",
                "X-CSRF-Token": reviewCsrfToken
            },
            body: JSON.stringify({
                kind,
                movie_id: movieId,
                review_id: reviewId
            })
        });

        const data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(data.error || "Unable to delete your review.");
        }

        if (data.csrf_token) reviewCsrfToken = data.csrf_token;

        const section = button.closest("[data-reviews-section]");
        paintMovieReviews(section, data, movieId, kind);
    } catch (error) {
        console.error("Unable to delete review:", error);
        alert(error.message || "Unable to delete your review.");
        button.disabled = false;
    }
}

document.addEventListener("submit", event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.matches("[data-review-form]")) {
        return;
    }

    event.preventDefault();
    saveMovieReview(form);
});

/* MODAL TRAILER PLAYER */

let youtubeApiPromise = null;
let trailerPlayer = null;
let trailerMountId = 0;
let trailerIsReady = false;
let trailerAutoResume = true;

function loadYouTubeApi() {
    if (window.YT && typeof window.YT.Player === "function") {
        return Promise.resolve(window.YT);
    }

    if (youtubeApiPromise) return youtubeApiPromise;

    youtubeApiPromise = new Promise((resolve, reject) => {
        const previousHandler = window.onYouTubeIframeAPIReady;

        const fail = message => {
            youtubeApiPromise = null;
            reject(new Error(message));
        };

        const timer = setTimeout(() => {
            fail("YouTube player API timed out.");
        }, 10000);

        window.onYouTubeIframeAPIReady = () => {
            clearTimeout(timer);

            try {
                if (typeof previousHandler === "function") {
                    previousHandler();
                }
            } catch (error) {
                console.warn("Previous YouTube API callback failed:", error);
            }

            if (window.YT && typeof window.YT.Player === "function") {
                resolve(window.YT);
            } else {
                fail("YouTube player API loaded without a Player constructor.");
            }
        };

        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        script.onerror = () => {
            clearTimeout(timer);
            fail("YouTube player API could not be loaded.");
        };

        document.head.appendChild(script);
    });

    return youtubeApiPromise;
}

function getTrailerCandidates(videos) {
    const seen = new Set();

    const rank = video =>
        (video.type === "Trailer" ? 0 : 2) + (video.official ? 0 : 1);

    return (videos || [])
        .filter(video =>
            video.site === "YouTube" &&
            /^[\w-]{6,20}$/.test(video.key || "") &&
            ["Trailer", "Teaser"].includes(video.type)
        )
        .sort((a, b) => rank(a) - rank(b))
        .filter(video => {
            if (seen.has(video.key)) return false;
            seen.add(video.key);
            return true;
        })
        .slice(0, 4);
}

function destroyTrailerPlayer() {
    // Save the position before the player disappears.
    finishContinueTracker("popup");

    // Invalidates any trailer that is still being mounted.
    trailerMountId++;
    trailerIsReady = false;

    if (trailerPlayer && typeof trailerPlayer.destroy === "function") {
        try {
            trailerPlayer.destroy();
        } catch (error) {
            console.warn("Unable to remove the trailer player:", error);
        }
    }

    trailerPlayer = null;
}

function showPosterFallback(media, panel, fallbackHTML, note = "") {
    panel.classList.remove("has-trailer");

    media.innerHTML = `${fallbackHTML}${
        note ? `<p class="modal-trailer-note">${note}</p>` : ""
    }`;
}

async function mountTrailer({ media, panel, candidates, fallbackHTML, title, trackMovie = null }) {
    destroyTrailerPlayer();

    const mountId = trailerMountId;
    const isStale = () => mountId !== trailerMountId;

    trailerAutoResume = true;

    if (!candidates.length) {
        showPosterFallback(media, panel, fallbackHTML);
        return;
    }

    panel.classList.add("has-trailer");

    media.innerHTML = `
        <div class="modal-trailer-player">
            <div id="modal-trailer-frame"></div>
        </div>
    `;

    let YT = null;

    try {
        YT = await loadYouTubeApi();
    } catch (error) {
        console.warn("Using the basic YouTube embed:", error);
    }

    if (isStale()) return;

    // The player API is unavailable, so use a plain embed without error detection.
    if (!YT) {
        media.innerHTML = `
            <div class="modal-trailer-player">
                <iframe
                    src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(candidates[0].key)}?rel=0&modestbranding=1&playsinline=1"
                    title="${escapeHTML(title)} trailer"
                    allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
                    referrerpolicy="strict-origin-when-cross-origin"
                    allowfullscreen>
                </iframe>
            </div>
        `;
        return;
    }

    let index = 0;

    const playerVars = {
        rel: 0,
        modestbranding: 1,
        playsinline: 1
    };

    if (/^https?:$/.test(window.location.protocol)) {
        playerVars.origin = window.location.origin;
    }

    let tracker = null;

    trailerPlayer = new YT.Player("modal-trailer-frame", {
        host: "https://www.youtube-nocookie.com",
        videoId: candidates[0].key,
        playerVars,
        events: {
            onReady: event => {
                if (isStale()) return;

                trailerIsReady = true;

                // Opening the popup adds nothing; tracking only reacts to PLAYING.
                tracker = startContinueTracker("popup", event.target, trackMovie);
            },
            onStateChange: event => {
                if (isStale()) return;

                // First play of a saved trailer: continue where it stopped.
                if (event.data === YT.PlayerState.PLAYING && trailerAutoResume) {
                    trailerAutoResume = false;

                    if (tryAutoResume(event.target, trackMovie)) {
                        // The seek triggers a new PLAYING event; this is the safety net.
                        setTimeout(() => {
                            if (
                                !isStale()
                                && tracker
                                && !tracker.added
                                && event.target.getPlayerState() === YT.PlayerState.PLAYING
                            ) {
                                continueStateChange(tracker, YT.PlayerState.PLAYING);
                            }
                        }, 1500);

                        return;
                    }
                }

                continueStateChange(tracker, event.data);
            },
            onError: () => {
                if (isStale()) return;

                index += 1;

                // This video cannot be embedded: try the next trailer, if any.
                if (index < candidates.length && trailerPlayer) {
                    trailerPlayer.cueVideoById(candidates[index].key);
                    return;
                }

                destroyTrailerPlayer();

                showPosterFallback(
                    media,
                    panel,
                    fallbackHTML,
                    "This trailer cannot be played here."
                );
            }
        }
    });

    const frame = media.querySelector("iframe");

    if (frame) {
        frame.title = `${title} trailer`;
    }
}

function renderMovieDetails(movie, details) {
    const modal = getModal();
    const media = modal.querySelector(".modal-media");
    const body = modal.querySelector(".modal-body");
    const panel = modal.querySelector(".modal-panel");

    const backdrop = details.backdrop_path
        ? `${TMDB_IMAGE_BASE}original${details.backdrop_path}`
        : movie.backdrop;

    panel.style.setProperty(
        "--modal-backdrop",
        backdrop ? `url("${backdrop}")` : "none"
    );

    const poster = details.poster_path
        ? `${TMDB_IMAGE_BASE}w500${details.poster_path}`
        : movie.poster;

    const posterMarkup = poster
        ? `<img
            class="modal-poster"
            src="${escapeHTML(poster)}"
            alt="${escapeHTML(details.title)} poster">`
        : `<div class="poster-placeholder">
            ${escapeHTML(details.title)}
        </div>`;

    // The embedded trailer replaces the poster; the poster is the fallback.
    const trailerCandidates = getTrailerCandidates(details.videos?.results);

    const trackMovie = {
        id: String(details.id ?? movie.id),
        title: details.title || movie.title,
        year: details.release_date ? details.release_date.slice(0, 4) : "",
        poster,
        backdrop,
        mediaType: movie.mediaType === "tv" ? "tv" : "movie"
    };

    mountTrailer({
        media,
        panel,
        candidates: trailerCandidates,
        fallbackHTML: posterMarkup,
        title: details.title || movie.title,
        trackMovie
    });

    const director = (details.credits?.crew || [])
        .find(person => person.job === "Director");

    const writers = (details.credits?.crew || [])
        .filter(person =>
            ["Screenplay", "Writer", "Story"].includes(person.job)
        )
        .slice(0, 3);

    const cast = details.credits?.cast || [];

    const genres = (details.genres || [])
        .map(genre => genre.name);

    const movieYear = details.release_date
        ? details.release_date.slice(0, 4)
        : "N/A";

    const runtime = details.runtime
        ? `${Math.floor(details.runtime / 60)}h ${details.runtime % 60}m`
        : "Runtime unavailable";

    const watchlistMovie = {
        ...movie,
        id: String(details.id),
        title: details.title || movie.title,
        year: movieYear,
        rating: Number(details.vote_average || 0),
        genres,
        director: director?.name || "",
        cast: cast.slice(0, 5).map(person => person.name),
        poster,
        backdrop,
        description: details.overview || movie.description
    };

    register([watchlistMovie]);

    body.innerHTML = `

        ${trailerCandidates.length
            ? `<div class="modal-continue-bar"
                    data-continue-for="${escapeHTML(trackMovie.id)}"></div>`
            : ""}

        <h2 id="modal-title">
            ${escapeHTML(details.title || movie.title)}
        </h2>

        <p class="modal-meta">
            ${escapeHTML(movieYear)}
            \u00B7 ${escapeHTML(runtime)}
            \u00B7 <span class="modal-rating">
                \u2605 ${formatRating(details.vote_average)}
            </span>
        </p>

        <div class="modal-tags">
            ${genres.map(genre => `
                <span class="tag">${escapeHTML(genre)}</span>
            `).join("")}
        </div>

        <p class="modal-description">
            ${escapeHTML(details.overview || "No synopsis available.")}
        </p>

        <div class="modal-credits">
            ${director
                ? `<p><span>Director</span>${escapeHTML(director.name)}</p>`
                : ""}
            ${writers.length
                ? `<p><span>Written by</span>
                    ${escapeHTML(writers.map(person => person.name).join(", "))}
                   </p>`
                : ""}
        </div>

        <div class="modal-actions">
            ${trailerCandidates.length
                ? ""
                : `<span class="modal-muted">No trailer available.</span>`}

            <button type="button" class="modal-watch"></button>
        </div>

        ${renderPersonalRating(watchlistMovie)}
        ${renderProviders(details.watch_providers)}
        ${renderCast(cast)}

        ${renderReviewSection(
            watchlistMovie.id,
            movie.mediaType === "tv" ? "tv" : "movie"
        )}

        ${renderRecommendations(details.recommendations?.results)}
    `;

    loadMovieReviews(
        watchlistMovie.id,
        movie.mediaType === "tv" ? "tv" : "movie"
    );

    renderContinueActions();

    const button = body.querySelector(".modal-watch");

    updateWatchButton(button, watchlistMovie);

    // On the Watchlist page the card already has a remove button,
    // so a saved movie doesn't need a second one in the popup.
    if ($("watchlist-movies") && isSaved(watchlistMovie.id)) {
        button.hidden = true;
        button.style.display = "none";
    }

    button.dataset.movieId = watchlistMovie.id;
    button.addEventListener("click", async () => {
        if (button.disabled) return;

        button.disabled = true;

        try {
            await toggleWatchlist(watchlistMovie);
            updateWatchButton(button, watchlistMovie);
        } catch (error) {
            console.error("Watchlist update failed:", error);
            alert(error.message || "Unable to update your watchlist. Please try again.");
        } finally {
            button.disabled = false;
        }
    });

    refreshIcons();
}


async function openModal(movie) {
    const modal = getModal();

    if (!modal || !movie) return;

    const requestId = ++modalRequestNumber;

    lastFocused = document.activeElement;

    const media = modal.querySelector(".modal-media");
    const body = modal.querySelector(".modal-body");

    if (!media || !body) return;

    destroyTrailerPlayer();

    modal.querySelector(".modal-panel")?.classList.remove("has-trailer");

    modal.hidden = true;

    try {
        const details = await fetchTMDB(
            movie.mediaType === "tv" ? "tv" : "movie",
            {
                id: movie.id
            }
        );

        if (requestId !== modalRequestNumber) {
            return;
        }

        const compatibleDetails = movie.mediaType === "tv"
            ? {
                ...details,
                title: details.name || movie.title,
                release_date: details.first_air_date,
                runtime: details.episode_run_time?.[0],
                watch_providers: null
            }
            : details;

        renderMovieDetails(movie, compatibleDetails);

        showModal();

    } catch (error) {
        if (requestId !== modalRequestNumber) return;

        console.error("Movie details error:", error);

        body.innerHTML = `
            <h2 id="modal-title">${escapeHTML(movie.title)}</h2>
            <p class="modal-muted">
                Unable to load the complete movie details.
                Please try again.
            </p>
        `;

        media.innerHTML = createPoster(movie);

        showModal();
    }
}


function closeModal() {
    const modal = getModal();

    if (!modal || modal.hidden) return;

    modalRequestNumber++;

    // Stop the trailer so it does not keep playing behind the closed modal.
    destroyTrailerPlayer();
    modal.querySelector(".modal-panel")?.classList.remove("has-trailer");

    const modalMedia = modal.querySelector(".modal-media");

    if (modalMedia) modalMedia.innerHTML = "";

    modal.hidden = true;
    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");

    modal.querySelector(".modal-panel")
        ?.style.removeProperty("--modal-backdrop");

    if (lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
    }
}

document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;

    const ratingButton = event.target.closest("[data-personal-rating]");

    if (!ratingButton) return;

    const movieId = ratingButton.dataset.ratingMovie;
    const rating = Number(ratingButton.dataset.personalRating);

    if (!movieId || rating < 1 || rating > 5) return;

    savePersonalRating(movieId, rating);

    const movie = getMovie(movieId);

    if (movie) {
        const section = ratingButton.closest(".personal-rating-section");

        if (section) {
            section.outerHTML = renderPersonalRating(movie);
        }
    }
});

/* HOME DATA STATE */

let tmdbTrending = [];
let tmdbTopRated = [];

// true once loadTMDB() has finished (success or failure).
// Until then, the rows show a loading message instead of sample movies.
let homeLoaded = false;

/* HOME CACHE (makes reloads instant) */

const HOME_CACHE_KEY = "cinemax-home-cache-v2";
const HOME_CACHE_MAX_AGE = 30 * 60 * 1000; // 30 minutes

function readHomeCache() {
    try {
        const cache = JSON.parse(localStorage.getItem(HOME_CACHE_KEY));

        if (!cache || Date.now() - cache.time > HOME_CACHE_MAX_AGE) {
            return null;
        }

        if (!Array.isArray(cache.trending) || !cache.trending.length) {
            return null;
        }

        if (!Array.isArray(cache.topRated)) {
            cache.topRated = [];
        }

        return cache;
    } catch {
        return null;
    }
}

function writeHomeCache(trending, topRated) {
    try {
        localStorage.setItem(HOME_CACHE_KEY, JSON.stringify({
            time: Date.now(),
            trending,
            topRated
        }));
    } catch (error) {
        console.warn("Unable to cache home data:", error);
    }
}

/* HERO CAROUSEL */

// Starts empty so the sample movies never flash before the real ones.
let heroMovies = [];
let heroIndex = 0;
let heroTimer = null;

const heroImageCache = new Map();
let heroBuildNumber = 0;
let heroSlideRequest = 0;

function showHeroSkeleton() {
    const hero = $("cinemaShowcase");

    if (hero && !heroMovies.length) {
        hero.innerHTML = `
            <div class="hero-slide active hero-skeleton"
                 aria-busy="true"></div>
        `;
    }
}

function fallbackHero() {
    heroMovies = [
        "truman-show",
        "dead-poets",
        "dark-knight",
        "inception",
        "titanic"
    ].map(getMovie).filter(Boolean);

    buildHero();
}

/* HERO TRAILER KEYS
   Kept in memory and in localStorage so repeat visits need no requests. */

const heroTrailerStore = new Map();   // movie id -> trailer candidates
const HERO_TRAILER_CACHE_KEY = "cinemax-hero-trailers-v1";
const HERO_TRAILER_CACHE_MAX_AGE = 3 * 24 * 60 * 60 * 1000; // 3 days
let heroBuildKey = "";

function heroTrailers(movie) {
    return heroTrailerStore.get(String(movie?.id)) || [];
}

function readHeroTrailerCache() {
    try {
        const cache = JSON.parse(localStorage.getItem(HERO_TRAILER_CACHE_KEY));

        if (!cache || Date.now() - cache.time > HERO_TRAILER_CACHE_MAX_AGE) {
            return {};
        }

        return cache.items || {};
    } catch {
        return {};
    }
}

function writeHeroTrailerCache(movies) {
    const items = {};

    movies.forEach(movie => {
        const candidates = heroTrailerStore.get(String(movie.id));

        if (Array.isArray(candidates)) {
            items[String(movie.id)] = candidates;
        }
    });

    try {
        localStorage.setItem(
            HERO_TRAILER_CACHE_KEY,
            JSON.stringify({ time: Date.now(), items })
        );
    } catch {}
}

// Instant (no network) when the keys are already cached.
function hydrateHeroTrailers(movies) {
    const cached = readHeroTrailerCache();

    movies.forEach(movie => {
        const id = String(movie.id);

        if (!heroTrailerStore.has(id) && Array.isArray(cached[id])) {
            heroTrailerStore.set(id, cached[id]);
        }
    });
}

async function loadHeroTrailerData(movies, onLoaded = () => {}) {
    const load = async movie => {
        const id = String(movie.id);

        if (heroTrailerStore.has(id)) return;

        // Sample fallback IDs are slugs, not TMDB IDs.
        if (!/^\d+$/.test(id)) {
            heroTrailerStore.set(id, []);
            return;
        }

        try {
            // "videos" is the lightweight endpoint: trailers only.
            const details = await fetchTMDB(
                movie.mediaType === "tv" ? "tv" : "videos",
                { id: movie.id }
            );

            heroTrailerStore.set(
                id,
                getTrailerCandidates(details.videos?.results)
            );

            writeHeroTrailerCache(movies);
            onLoaded();
        } catch (error) {
            console.warn(`Unable to load trailer for ${movie.title}:`, error);
        }
    };

    // The first slide gets the bandwidth first.
    await load(movies[0]);
    await Promise.allSettled(movies.slice(1).map(load));
}

// Enables Play buttons and starts the on-screen slide's video once keys arrive.
function applyHeroTrailers(picks) {
    if (heroMovies !== picks) return;   // the hero was rebuilt in the meantime

    const hero = $("cinemaShowcase");
    if (!hero) return;

    const slides = hero.querySelectorAll(".hero-slide");

    picks.forEach((movie, index) => {
        const button = slides[index]?.querySelector(".hero-play-button");

        if (button && heroTrailers(movie).length) {
            button.disabled = false;
            button.removeAttribute("title");
        }
    });

    if (
        heroTrailers(picks[heroIndex]).length &&
        !heroBackgroundPlayers.has(heroIndex)
    ) {
        mountHeroBackgroundVideo(heroIndex);
    }
}

// Draws the hero right after the first backdrop is ready. Trailer data loads
// in the background and is applied to the slides when it arrives.
async function setHero(movies) {
    const picks = movies.slice(0, 5);

    if (!picks.length) return false;

    const key = picks.map(movie => movie.id).join(",");

    if (key === heroBuildKey) return true;
    heroBuildKey = key;

    if (picks[0].backdrop) {
        await preloadHeroImage(picks[0].backdrop);
    }

    // A newer setHero() call took over while the image was loading.
    if (key !== heroBuildKey) return true;

    hydrateHeroTrailers(picks);
    heroMovies = picks;
    buildHero();

    loadHeroTrailerData(picks, () => applyHeroTrailers(picks));

    return true;
}

function preloadHeroImage(url) {
    if (!url) return Promise.resolve(false);

    if (heroImageCache.has(url)) {
        return heroImageCache.get(url);
    }

    const image = new Image();
    image.fetchPriority = "high";
    image.src = url;

    const loading = image.decode()
        .then(() => true)
        .catch(() => false);

    heroImageCache.set(url, loading);
    return loading;
}

async function preloadHeroImages(movies) {
    const firstMovie = movies.find(movie => movie.backdrop);
    if (!firstMovie) return true;

    const firstReady = await preloadHeroImage(firstMovie.backdrop);

    movies
        .filter(movie => movie !== firstMovie && movie.backdrop)
        .forEach(movie => preloadHeroImage(movie.backdrop));

    return firstReady;
}

let heroBackgroundPlayers = new Map();
let heroBackgroundRequest = 0;

function stopHeroBackgroundVideos() {
    // Invalidate any API load or player callback that is still in progress.
    heroBackgroundRequest++;

    for (const player of heroBackgroundPlayers.values()) {
        if (player && typeof player.destroy === "function") {
            try {
                player.destroy();
            } catch (error) {
                console.warn("Unable to stop hero background trailer:", error);
            }
        }
    }

    heroBackgroundPlayers.clear();

    const hero = $("cinemaShowcase");
    if (!hero) return;

    hero.querySelectorAll(".hero-video-background").forEach(container => {
        container.innerHTML = "";
        container.closest(".hero-slide")?.classList.remove("has-hero-trailer");
    });
}

async function mountHeroBackgroundVideo(index) {
    const hero = $("cinemaShowcase");
    const slide = hero?.querySelectorAll(".hero-slide")[index];
    const movie = heroMovies[index];
    const videoContainer = slide?.querySelector(".hero-video-background");
    const candidate = heroTrailers(movie)[0];

    if (!slide || !videoContainer) return;

    // Every slide change replaces the previous player, including a player
    // already mounted on this same slide. This prevents duplicate iframes.
    stopHeroBackgroundVideos();
    const requestId = ++heroBackgroundRequest;

    if (!candidate?.key || reducedMotion) return;

    try {
        const YT = await loadYouTubeApi();

        if (
            requestId !== heroBackgroundRequest ||
            !slide.isConnected ||
            !slide.classList.contains("active")
        ) {
            return;
        }

        const playerId = `hero-background-player-${requestId}`;
        videoContainer.innerHTML = `<div id="${playerId}"></div>`;

        const player = new YT.Player(playerId, {
            host: "https://www.youtube-nocookie.com",
            videoId: candidate.key,
            playerVars: {
                autoplay: 1,
                controls: 0,
                disablekb: 1,
                fs: 0,
                iv_load_policy: 3,
                loop: 1,
                modestbranding: 1,
                playsinline: 1,
                playlist: candidate.key,
                rel: 0,
                // Start a little into the preview to skip the opening rating card.
                // The separate Play button still opens the trailer from the beginning.
                start: 7,
                ...( /^https?:$/.test(window.location.protocol)
                    ? { origin: window.location.origin }
                    : {} )
            },
            events: {
                onReady: event => {
                    if (
                        requestId !== heroBackgroundRequest ||
                        !slide.isConnected ||
                        !slide.classList.contains("active")
                    ) {
                        event.target.destroy();
                        return;
                    }

                    heroBackgroundPlayers.set(index, event.target);
                    event.target.mute();
                    event.target.setVolume(0);
                    event.target.seekTo(7, true);
                    event.target.playVideo();
                    slide.classList.add("has-hero-trailer");
                },
                onStateChange: event => {
                    if (requestId !== heroBackgroundRequest) return;

                    if (event.data === YT.PlayerState.PLAYING) {
                        // Keep the cinematic preview muted even after a browser
                        // or player state change.
                        event.target.mute();
                    } else if (event.data === YT.PlayerState.ENDED) {
                        // The playlist parameter normally handles looping;
                        // this is an additional single-video fallback.
                        event.target.seekTo(7, true);
                        event.target.playVideo();
                    }
                },
                onError: event => {
                    if (requestId !== heroBackgroundRequest) return;

                    console.warn(
                        `Hero trailer unavailable for ${movie.title}:`,
                        event.data
                    );

                    const currentPlayer = heroBackgroundPlayers.get(index);
                    if (currentPlayer === event.target) {
                        heroBackgroundPlayers.delete(index);
                    }

                    try {
                        event.target.destroy();
                    } catch (error) {
                        console.warn("Unable to remove failed hero trailer:", error);
                    }

                    videoContainer.innerHTML = "";
                    slide.classList.remove("has-hero-trailer");
                }
            }
        });

        // Store it immediately so a slide change can destroy it before onReady.
        heroBackgroundPlayers.set(index, player);
    } catch (error) {
        if (requestId !== heroBackgroundRequest) return;

        console.warn(
            `Hero background trailer could not be started for ${movie.title}:`,
            error
        );

        videoContainer.innerHTML = "";
        slide.classList.remove("has-hero-trailer");
    }
}

let heroOverlayPlayer = null;
let heroOverlayToken = 0;

function heroTrailerIframe(movie, candidate) {
    const embedUrl = new URL(
        `https://www.youtube-nocookie.com/embed/${encodeURIComponent(candidate.key)}`
    );
    embedUrl.search = new URLSearchParams({
        autoplay: "1",
        controls: "1",
        playsinline: "1",
        rel: "0",
        modestbranding: "1"
    }).toString();

    return `
        <iframe
            src="${escapeHTML(embedUrl.toString())}"
            title="${escapeHTML(movie.title)} official trailer"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerpolicy="strict-origin-when-cross-origin"
            allowfullscreen>
        </iframe>
    `;
}

async function mountHeroOverlayPlayer(overlay, movie, candidate, token) {
    const frame = overlay.querySelector(".hero-trailer-frame");

    if (!frame) return;

    let YT = null;

    try {
        YT = await loadYouTubeApi();
    } catch (error) {
        console.warn("Using the basic hero trailer embed:", error);
    }

    if (token !== heroOverlayToken || !overlay.isConnected) return;

    // Without the player API the trailer still plays, but it cannot be tracked.
    if (!YT) {
        frame.innerHTML = heroTrailerIframe(movie, candidate);
        return;
    }

    const playerVars = {
        autoplay: 1,
        controls: 1,
        playsinline: 1,
        rel: 0,
        modestbranding: 1
    };

    if (/^https?:$/.test(window.location.protocol)) {
        playerVars.origin = window.location.origin;
    }

    let tracker = null;

    heroOverlayPlayer = new YT.Player("hero-trailer-player", {
        host: "https://www.youtube-nocookie.com",
        videoId: candidate.key,
        playerVars,
        events: {
            onReady: event => {
                if (token !== heroOverlayToken) return;

                tracker = startContinueTracker("hero", event.target, movie);
            },
            onStateChange: event => {
                if (token !== heroOverlayToken) return;

                continueStateChange(tracker, event.data);
            },
            onError: () => {
                if (token !== heroOverlayToken) return;

                finishContinueTracker("hero");
                frame.innerHTML = heroTrailerIframe(movie, candidate);
            }
        }
    });

    const iframe = frame.querySelector("iframe");

    if (iframe) {
        iframe.title = `${movie.title} official trailer`;
    }
}

function openHeroTrailer(movie) {
    const candidate = heroTrailers(movie)[0];

    if (!candidate?.key) {
        return;
    }

    closeHeroTrailer();

    const token = ++heroOverlayToken;

    const overlay = document.createElement("div");
    overlay.className = "hero-trailer-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", `${movie.title} trailer`);

    overlay.innerHTML = `
        <div class="hero-trailer-dialog">
            <button type="button"
                    class="hero-trailer-close"
                    data-close-hero-trailer
                    aria-label="Close trailer">&times;</button>
            <div class="hero-trailer-frame">
                <div id="hero-trailer-player"></div>
            </div>
        </div>
    `;

    overlay.addEventListener("click", event => {
        if (event.target === overlay || event.target.closest("[data-close-hero-trailer]")) {
            closeHeroTrailer();
        }
    });

    document.body.appendChild(overlay);
    document.body.classList.add("hero-trailer-open");
    overlay.querySelector("[data-close-hero-trailer]")?.focus();

    mountHeroOverlayPlayer(overlay, movie, candidate, token);
}

function closeHeroTrailer() {
    heroOverlayToken++;

    // Save the position before the player is removed.
    finishContinueTracker("hero");

    if (heroOverlayPlayer && typeof heroOverlayPlayer.destroy === "function") {
        try {
            heroOverlayPlayer.destroy();
        } catch (error) {
            console.warn("Unable to remove the hero trailer player:", error);
        }
    }

    heroOverlayPlayer = null;

    document.querySelector(".hero-trailer-overlay")?.remove();
    document.body.classList.remove("hero-trailer-open");
}

function buildHero() {
    const hero = $("cinemaShowcase");
    const dots = $("dots");

    if (!hero || !dots || !heroMovies.length) return;

    const buildNumber = ++heroBuildNumber;
    clearInterval(heroTimer);
    stopHeroBackgroundVideos();

    heroIndex = 0;
    heroSlideRequest++;

    hero.innerHTML = heroMovies.map((movie, index) => {
        const hasTrailer = Boolean(heroTrailers(movie).length);
        return `
            <div class="hero-slide ${index === 0 ? "active" : ""}"
                 ${movie.backdrop
                    ? `style="--hero-backdrop:url('${escapeHTML(movie.backdrop)}')"`
                    : ""}
                 aria-hidden="${index === 0 ? "false" : "true"}">

                <div class="hero-video-background" aria-hidden="true"></div>

                <div class="hero-content">
                    <p class="hero-label">Featured film</p>

                    <h1>${escapeHTML(movie.title)}</h1>

                    <p class="hero-description">
                        ${escapeHTML(movie.description)}
                    </p>

                    <p class="hero-meta">
                        ${escapeHTML(movie.year)}
                        \u00B7 \u2605 ${formatRating(movie.rating)}
                        ${movie.genres.length
                            ? " \u00B7 " + escapeHTML(movie.genres.slice(0, 3).join(", "))
                            : ""}
                    </p>

                    <div class="hero-actions">
                        <button type="button"
                                class="hero-button hero-play-button"
                                data-play-hero-trailer="${escapeHTML(movie.id)}"
                                ${hasTrailer ? "" : "disabled title=\"Trailer unavailable\""}>
                            <i data-lucide="play" aria-hidden="true"></i>
                            <span>Play</span>
                        </button>

                        <button type="button"
                                class="hero-button hero-button-secondary"
                                data-open-movie="${escapeHTML(movie.id)}">
                            Explore
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join("") + `
        <button type="button"
                class="hero-arrow prev"
                data-hero-nav="-1"
                aria-label="Previous featured movie">
            <i data-lucide="chevron-left"></i>
        </button>

        <button type="button"
                class="hero-arrow next"
                data-hero-nav="1"
                aria-label="Next featured movie">
            <i data-lucide="chevron-right"></i>
        </button>
    `;

    dots.innerHTML = heroMovies.map((_, index) => `
        <button type="button"
                class="hero-dot ${index === 0 ? "active" : ""}"
                data-slide="${index}"
                aria-current="${index === 0 ? "true" : "false"}"
                aria-label="Go to film ${index + 1}">
        </button>
    `).join("");

    const slides = [...hero.querySelectorAll(".hero-slide")];

    heroMovies.forEach(async (movie, index) => {
        const slide = slides[index];
        if (!slide) return;

        const ready = movie.backdrop
            ? await preloadHeroImage(movie.backdrop)
            : true;

        if (buildNumber !== heroBuildNumber || !slide.isConnected) return;

        // Show the text even if the static backdrop failed to load; the video
        // background (when available) can still provide the hero artwork.
        slide.classList.add("backdrop-ready");

        if (!ready && movie.backdrop) {
            console.warn(`Backdrop unavailable for ${movie.title}`);
        }
    });

    mountHeroBackgroundVideo(0);
    refreshIcons();
    startHeroTimer();
}

async function showHeroSlide(index) {
    const hero = $("cinemaShowcase");
    const dots = $("dots");
    const count = heroMovies.length;

    if (!hero || !dots || !count) return;

    const request = ++heroSlideRequest;
    const nextIndex = (index + count) % count;
    const movie = heroMovies[nextIndex];
    const slide = hero.querySelectorAll(".hero-slide")[nextIndex];

    if (!slide) return;

    const ready = movie.backdrop
        ? await preloadHeroImage(movie.backdrop)
        : true;

    if (request !== heroSlideRequest || !slide.isConnected) return;

    slide.classList.add("backdrop-ready");

    if (!ready && movie.backdrop) {
        console.warn(`Backdrop unavailable for ${movie.title}`);
    }

    heroIndex = nextIndex;

    hero.querySelectorAll(".hero-slide").forEach((item, i) => {
        item.classList.toggle("active", i === heroIndex);
        item.setAttribute("aria-hidden", String(i !== heroIndex));
    });

    dots.querySelectorAll(".hero-dot").forEach((dot, i) => {
        dot.classList.toggle("active", i === heroIndex);
        dot.setAttribute("aria-current", String(i === heroIndex));
    });

    // Stop the previous background trailer and start the newly active one.
    mountHeroBackgroundVideo(heroIndex);
}

function startHeroTimer() {
    clearInterval(heroTimer);

    if (reducedMotion || heroMovies.length < 2) {
        return;
    }

    heroTimer = setInterval(() => {
        showHeroSlide(heroIndex + 1);
    }, 6000);
}

const heroSection = document.querySelector(".hero-section");

if (heroSection) {
    heroSection.addEventListener("mouseenter", () => {
        clearInterval(heroTimer);
    });

    heroSection.addEventListener("mouseleave", startHeroTimer);

    heroSection.addEventListener("focusin", () => {
        clearInterval(heroTimer);
    });

    heroSection.addEventListener("focusout", startHeroTimer);
}

/* CONTINUE WATCHING
   Saved per account by continue_watching_api.php. An entry is created only
   when a trailer really starts playing (YouTube state PLAYING). */

const CONTINUE_API = "continue_watching_api.php";
const CONTINUE_SAVE_INTERVAL = 5000;   // ms between saves while playing
const CONTINUE_DONE_RATIO = 0.95;      // 95% watched counts as finished
const CONTINUE_MAX_ENTRIES = 20;
const CONTINUE_OLD_CACHE_KEY = "cinemax-continue-cache-v1";

let continueItems = [];
let continueQueue = Promise.resolve();
let activeTracker = null;
let toastTimer = 0;

// The old 24 hour cache is gone; clear what it left behind.
try {
    localStorage.removeItem(CONTINUE_OLD_CACHE_KEY);
} catch {}

const loadingHTML = text => `
    <p class="no-results">${escapeHTML(text)}</p>
`;

function formatClock(totalSeconds) {
    const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = String(seconds % 60).padStart(2, "0");

    return hours
        ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
        : `${minutes}:${rest}`;
}

function showToast(message) {
    let toast = $("cinemax-toast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "cinemax-toast";
        toast.className = "cinemax-toast";
        toast.setAttribute("role", "status");
        toast.setAttribute("aria-live", "polite");
        document.body.appendChild(toast);
    }

    toast.textContent = message;

    // Restart the transition if a toast is already showing.
    toast.classList.remove("is-visible");
    void toast.offsetWidth;
    toast.classList.add("is-visible");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3000);
}

function continueProgress(item) {
    if (!item.duration) return 0;

    return Math.min(100, Math.max(0, Math.round(item.position / item.duration * 100)));
}

function getContinueItem(id) {
    return continueItems.find(item => String(item.id) === String(id)) || null;
}

function continueMovie(item) {
    return {
        id: String(item.id),
        title: item.title,
        year: item.year || "N/A",
        rating: 0,
        genres: [],
        director: "",
        cast: [],
        poster: item.poster || "",
        backdrop: item.backdrop || "",
        backdropSmall: item.backdrop || "",
        description: "",
        mediaType: item.mediaType === "tv" ? "tv" : "movie",
        trending: false,
        topRated: false
    };
}

/* Server calls */

async function postContinue(payload) {
    const response = await fetch(CONTINUE_API, {
        method: "POST",
        credentials: "same-origin",
        // keepalive lets the request finish while the page is closing.
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok || data.error) {
        throw new Error(data.error || "Unable to update Continue Watching.");
    }

    return data;
}

// Used while the page is unloading, when nothing can wait in the queue.
function postContinueOnLeave(payload) {
    const body = JSON.stringify(payload);

    try {
        fetch(CONTINUE_API, {
            method: "POST",
            credentials: "same-origin",
            keepalive: true,
            headers: { "Content-Type": "application/json" },
            body
        }).catch(() => {});
    } catch {
        navigator.sendBeacon?.(
            CONTINUE_API,
            new Blob([body], { type: "application/json" })
        );
    }
}

function queueContinue(payload) {
    continueQueue = continueQueue
        .then(() => postContinue(payload))
        .catch(error => {
            console.warn("Continue Watching:", error);
            return null;
        });

    return continueQueue;
}

/* The homepage row */

function paintContinueWatching() {
    const container = $("continue-movies");
    const section = $("continue");

    if (!container) return;

    const items = continueItems.slice(0, CONTINUE_MAX_ENTRIES);

    items.forEach(item => {
        if (!getMovie(item.id)) register([continueMovie(item)]);
    });

    // With nothing to resume, the whole section is hidden.
    if (section) {
        section.hidden = !items.length;
        section.style.display = items.length ? "" : "none";
    }

    container.innerHTML = items.map(createContinueCard).join("");

    renderContinueActions();
}

async function renderContinueWatching() {
    // Hidden until the real list arrives, so no stale or fake rows flash up.
    paintContinueWatching();

    try {
        const response = await fetch(CONTINUE_API, {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store"
        });

        const data = await response.json();

        if (!response.ok || data.error) {
            throw new Error(data.error || "Unable to load Continue Watching.");
        }

        continueItems = Array.isArray(data.items) ? data.items : [];
        paintContinueWatching();
    } catch (error) {
        console.warn("Unable to load Continue Watching:", error);
    }
}

// Coming back with the Back button should show the newest progress.
window.addEventListener("pageshow", event => {
    if (event.persisted) renderContinueWatching();
});

/* Popup buttons: Resume and Remove */

function renderContinueActions() {
    document.querySelectorAll("[data-continue-for]").forEach(box => {
        const item = getContinueItem(box.dataset.continueFor);
        const id = escapeHTML(box.dataset.continueFor);

        box.hidden = !item;

        box.innerHTML = item
            ? `
                <button type="button"
                        class="continue-btn continue-btn-primary"
                        data-continue-resume="${id}">
                    Resume from ${escapeHTML(formatClock(item.position))}
                </button>
                <button type="button"
                        class="continue-btn"
                        data-continue-startover="${id}">
                    Start over
                </button>
                <button type="button"
                        class="continue-btn continue-btn-quiet"
                        data-continue-remove="${id}">
                    Remove from Continue Watching
                </button>
            `
            : "";
    });
}

// When a saved trailer is played from the start, jump to the saved spot
// automatically. Returns true if it moved the video.
function tryAutoResume(player, movie) {
    const item = getContinueItem(movie?.id);
    const snapshot = item ? readPlayerSnapshot(player) : null;

    if (
        !item
        || !snapshot
        || snapshot.key !== item.videoKey
        || snapshot.position > 2
        || item.position < 3
        || item.position / item.duration >= CONTINUE_DONE_RATIO
    ) {
        return false;
    }

    player.seekTo(Math.min(item.position, snapshot.duration - 1), true);
    showToast(`Resuming from ${formatClock(item.position)}`);

    return true;
}

function startOverFromContinue() {
    const player = trailerPlayer;

    trailerAutoResume = false;

    if (!player || !trailerIsReady || typeof player.seekTo !== "function") {
        showToast("The trailer is still loading. Try again in a moment.");
        return;
    }

    player.seekTo(0, true);
    player.playVideo();
}

function resumeFromContinue(id) {
    const item = getContinueItem(id);

    if (!item) return;

    trailerAutoResume = false;

    const player = trailerPlayer;

    if (!player || !trailerIsReady || typeof player.seekTo !== "function") {
        showToast("The trailer is still loading. Try again in a moment.");
        return;
    }

    let currentKey = "";

    try {
        currentKey = player.getVideoData?.().video_id || "";
    } catch {}

    // Only jump ahead when this is the same video that was saved.
    if (currentKey && currentKey === item.videoKey) {
        player.seekTo(item.position, true);
    }

    player.playVideo();
}

async function removeFromContinue(id) {
    const key = String(id);

    // Stop saving the trailer that is playing right now, or it would add itself back.
    if (activeTracker && String(activeTracker.movie.id) === key) {
        clearInterval(activeTracker.timer);
        activeTracker.added = false;
    }

    continueItems = continueItems.filter(item => String(item.id) !== key);
    paintContinueWatching();
    showToast("Removed from Continue Watching");

    const data = await queueContinue({ action: "remove", id: key });

    if (!data) {
        showToast("Could not remove it. Please try again.");
        renderContinueWatching();
    }
}

document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;

    const resume = event.target.closest("[data-continue-resume]");

    if (resume) {
        event.preventDefault();
        resumeFromContinue(resume.dataset.continueResume);
        return;
    }

    const startOver = event.target.closest("[data-continue-startover]");

    if (startOver) {
        event.preventDefault();
        startOverFromContinue();
        return;
    }

    const remove = event.target.closest("[data-continue-remove]");

    if (remove) {
        event.preventDefault();
        removeFromContinue(remove.dataset.continueRemove);
    }
});

/* Tracking a trailer that is playing */

function readPlayerSnapshot(player) {
    try {
        const position = Number(player.getCurrentTime());
        const duration = Number(player.getDuration());
        const key = player.getVideoData?.().video_id || "";

        if (
            !Number.isFinite(position)
            || !Number.isFinite(duration)
            || duration <= 0
            || !/^[\w-]{6,20}$/.test(key)
        ) {
            return null;
        }

        return {
            key,
            duration,
            position: Math.min(Math.max(position, 0), duration)
        };
    } catch {
        return null;
    }
}

function trackWatchedGenres(movie) {
    const account = document.querySelector(".profile-menu");
    const plan = String(account?.dataset.accountPlan || "");
    const movieId = String(movie?.id || "");
    const genres = (Array.isArray(movie?.genres) ? movie.genres : [])
        .map(genre => typeof genre === "string" ? genre : genre?.name)
        .filter(genre => typeof genre === "string" && genre.trim());
    if (!account || !["basic", "plus", "ultimate"].includes(plan) || !/^\d+$/.test(movieId) || !genres.length) return;
    if (trackedGenreMovies.has(movieId)) return;
    trackedGenreMovies.add(movieId);
    fetch("watched_genres_api.php", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ movie_id: movieId, genres })
    }).then(response => response.json()).then(data => {
        if (Array.isArray(data.top_genres)) account.dataset.mostWatchedGenres = JSON.stringify(data.top_genres);
    }).catch(error => console.warn("Unable to update watched genres:", error));
}

const trackedGenreMovies = new Set();
function startContinueTracker(source, player, movie) {
    // Only real TMDB movies (numeric IDs) are tracked, not the sample fallbacks.
    if (!movie || !/^\d+$/.test(String(movie.id)) || !movie.title) {
        return null;
    }

    if (activeTracker) {
        finishContinueTracker(activeTracker.source);
    }

    const poster = String(movie.poster || "");
    const backdrop = String(movie.backdrop || "")
        .replace("/t/p/original/", "/t/p/w780/")
        .replace("/t/p/w1280/", "/t/p/w780/");

    activeTracker = {
        source,
        player,
        movie: {
            id: String(movie.id),
            title: String(movie.title),
            year: movie.year === undefined || movie.year === null ? "" : String(movie.year),
            poster,
            backdrop,
            genres: Array.isArray(movie.genres) ? movie.genres : [],
            mediaType: movie.mediaType === "tv" ? "tv" : "movie"
        },
        timer: 0,
        added: false,
        lastSnapshot: null
    };

    return activeTracker;
}

function buildContinuePayload(tracker, snapshot, completed) {
    return {
        action: "save",
        completed,
        movie: {
            ...tracker.movie,
            videoKey: snapshot.key,
            position: Math.round(snapshot.position * 100) / 100,
            duration: Math.round(snapshot.duration * 100) / 100
        }
    };
}

function applyLocalContinue(payload) {
    const movie = payload.movie;

    continueItems = continueItems.filter(item => String(item.id) !== movie.id);

    if (!payload.completed) {
        continueItems.unshift({
            ...movie,
            updated_at: new Date().toISOString()
        });
        continueItems = continueItems.slice(0, CONTINUE_MAX_ENTRIES);
    }
}

function persistContinue(tracker, snapshot, { completed = false, repaint = false } = {}) {
    tracker.lastSnapshot = snapshot;

    const payload = buildContinuePayload(tracker, snapshot, completed);

    applyLocalContinue(payload);
    renderContinueActions();

    return queueContinue(payload).then(data => {
        if (data && repaint) {
            continueItems = Array.isArray(data.items) ? data.items : continueItems;
        }

        if (repaint) paintContinueWatching();
    });
}

function completeContinue(tracker, snapshot, options = {}) {
    clearInterval(tracker.timer);
    tracker.added = false;

    if (!snapshot) return Promise.resolve();

    return persistContinue(tracker, snapshot, { ...options, completed: true, repaint: true });
}

function reachedEnd(snapshot) {
    return snapshot.position / snapshot.duration >= CONTINUE_DONE_RATIO;
}

function flushContinueTracker(tracker, options = {}) {
    if (!tracker || !tracker.added) return Promise.resolve();

    const snapshot = readPlayerSnapshot(tracker.player) || tracker.lastSnapshot;

    if (!snapshot) return Promise.resolve();

    return reachedEnd(snapshot)
        ? completeContinue(tracker, snapshot, options)
        : persistContinue(tracker, snapshot, options);
}

function continueStateChange(tracker, state) {
    if (!tracker || tracker !== activeTracker) return;

    const states = window.YT?.PlayerState;

    if (!states) return;

    if (state === states.PLAYING) {
        clearInterval(tracker.timer);

        const snapshot = readPlayerSnapshot(tracker.player);

        if (!snapshot) return;

        if (reachedEnd(snapshot)) {
            completeContinue(tracker, snapshot);
            return;
        }

        trackWatchedGenres(tracker.movie);
        // The first PLAYING state is what adds the movie to Continue Watching.
        tracker.added = true;
        persistContinue(tracker, snapshot, { repaint: false });

        tracker.timer = setInterval(() => {
            const current = readPlayerSnapshot(tracker.player);

            if (!current || !tracker.added) return;

            if (reachedEnd(current)) {
                completeContinue(tracker, current);
            } else {
                persistContinue(tracker, current);
            }
        }, CONTINUE_SAVE_INTERVAL);

        return;
    }

    if (state === states.PAUSED) {
        clearInterval(tracker.timer);
        flushContinueTracker(tracker, { repaint: true });
        return;
    }

    if (state === states.ENDED) {
        clearInterval(tracker.timer);

        if (!tracker.added) return;

        completeContinue(tracker, readPlayerSnapshot(tracker.player) || tracker.lastSnapshot);
    }
}

// Saves right away and stops tracking. Called when a popup or overlay closes.
function finishContinueTracker(source) {
    const tracker = activeTracker;

    if (!tracker || tracker.source !== source) return Promise.resolve();

    clearInterval(tracker.timer);

    const saving = flushContinueTracker(tracker, { repaint: true });

    activeTracker = null;

    return saving;
}

// Leaving the page: the request must survive the unload.
function saveContinueOnLeave() {
    const tracker = activeTracker;

    if (!tracker || !tracker.added) return;

    const snapshot = readPlayerSnapshot(tracker.player) || tracker.lastSnapshot;

    if (!snapshot) return;

    postContinueOnLeave(
        buildContinuePayload(tracker, snapshot, reachedEnd(snapshot))
    );
}

window.addEventListener("pagehide", saveContinueOnLeave);

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveContinueOnLeave();
});

/* HOME ROWS */

function renderTrending() {
    const container = $("trending");

    if (!container) return;

    if (!tmdbTrending.length && !homeLoaded) {
        container.innerHTML = loadingHTML("Loading trending movies...");
        return;
    }

    const pool = tmdbTrending.length
        ? tmdbTrending
        : SAMPLE_MOVIES.filter(movie => movie.trending);

    container.innerHTML = [...pool]
        .slice(0, 12)
        .map(movie => createBackdropCard(movie))
        .join("");
}

function renderTopRated() {
    const container = $("rank");

    if (!container) return;

    if (!tmdbTopRated.length && !homeLoaded) {
        container.innerHTML = `<li>${loadingHTML("Loading top rated movies...")}</li>`;
        return;
    }

    const pool = tmdbTopRated.length
        ? tmdbTopRated
        : SAMPLE_MOVIES.filter(movie => movie.topRated);

    container.innerHTML = [...pool]
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 10)
        .map((movie, index) => createTopCard(movie, index + 1))
        .join("");
}

function renderWatchlist() {
    const container = $("watchlist-movies");
    const empty = $("empty-watchlist");

    if (!container) return;

    const saved = getWatchlist();

    container.innerHTML = saved.map(movie =>
        createMovieCard(movie, `
            <button type="button"
                    class="remove-watchlist"
                    data-remove-watchlist="${escapeHTML(movie.id)}">
                Remove from Watchlist
            </button>
        `)
    ).join("");

    if (empty) {
        empty.hidden = saved.length > 0;
    }
}

document.addEventListener("watchlist:change", () => {
    renderWatchlist();

    const modalButton = document.querySelector(".modal-watch");
    if (modalButton?.dataset.movieId) {
        updateWatchButton(modalButton, { id: modalButton.dataset.movieId });
    }
});

/* PERSON DETAILS
   Opened from the cast list in the movie popup: photo, biography and
   the person's other movies. Clicking one of those movies opens its popup. */

let personRequestNumber = 0;
let personLastFocused = null;

function getPersonOverlay() {
    return $("person-overlay");
}

function personAge(birthday, deathday) {
    const born = new Date(`${birthday}T00:00:00`);
    const end = deathday ? new Date(`${deathday}T00:00:00`) : new Date();

    if (!birthday || Number.isNaN(born.getTime()) || Number.isNaN(end.getTime())) {
        return null;
    }

    let age = end.getFullYear() - born.getFullYear();
    const months = end.getMonth() - born.getMonth();

    if (months < 0 || (months === 0 && end.getDate() < born.getDate())) {
        age--;
    }

    return age >= 0 ? age : null;
}

function formatPersonDate(value) {
    const date = new Date(`${value}T00:00:00`);

    return Number.isNaN(date.getTime())
        ? ""
        : date.toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric"
        });
}

function personMovies(credits) {
    const seen = new Set();

    const movies = [...(credits?.cast || []), ...(credits?.crew || [])]
        .filter(item => item && item.id && (item.title || item.original_title))
        .sort((a, b) => Number(b.popularity || 0) - Number(a.popularity || 0))
        .filter(item => {
            const key = String(item.id);

            if (seen.has(key)) return false;
            seen.add(key);

            return true;
        })
        .map(normalizeTMDBMovie)
        .filter(Boolean);

    // Prefer movies that have a poster, unless that leaves too few.
    const withPoster = movies.filter(movie => movie.poster);

    return (withPoster.length >= 4 ? withPoster : movies).slice(0, 24);
}

function renderPersonSheet(data) {
    const person = data?.person || {};
    const name = person.name || "Unknown";
    const movies = register(personMovies(data?.credits));
    const age = personAge(person.birthday, person.deathday);

    const photo = person.profile_path
        ? `<img src="${TMDB_IMAGE_BASE}w500${escapeHTML(person.profile_path)}"
                alt="${escapeHTML(name)}">`
        : `<div class="cast-placeholder"><i data-lucide="user"></i></div>`;

    const facts = [];

    if (person.birthday) facts.push(["Birthday", formatPersonDate(person.birthday)]);
    if (person.deathday) facts.push(["Died", formatPersonDate(person.deathday)]);
    if (age !== null) facts.push([person.deathday ? "Age at death" : "Age", String(age)]);
    if (person.place_of_birth) facts.push(["Place of birth", person.place_of_birth]);

    const biography = String(person.biography || "").trim();
    const longBiography = biography.length > 320;

    return `
        <div class="pd-top">
            <div class="pd-photo">${photo}</div>

            <div class="pd-info">
                ${person.known_for_department
                    ? `<p class="pd-department">${escapeHTML(person.known_for_department)}</p>`
                    : ""}

                <h2 class="pd-name" id="person-title">${escapeHTML(name)}</h2>

                ${facts.length
                    ? `<dl class="pd-facts">
                        ${facts.map(([label, value]) => `
                            <div>
                                <dt>${escapeHTML(label)}</dt>
                                <dd>${escapeHTML(value)}</dd>
                            </div>
                        `).join("")}
                       </dl>`
                    : ""}

                <h3>Biography</h3>
                <p class="pd-bio ${longBiography ? "is-collapsed" : ""}">${
                    biography
                        ? escapeHTML(biography)
                        : "No biography available."
                }</p>

                ${longBiography
                    ? `<button type="button" class="pd-more" data-person-more>See more</button>`
                    : ""}
            </div>
        </div>

        <section class="pd-movies-section">
            <h3>Known For</h3>

            ${movies.length
                ? `<div class="pd-movies">
                    ${movies.map(movie => `
                        <button type="button"
                                class="pd-movie"
                                data-person-movie="${escapeHTML(movie.id)}">
                            ${movie.poster
                                ? `<img src="${escapeHTML(movie.poster)}"
                                        alt="${escapeHTML(movie.title)} poster"
                                        loading="lazy">`
                                : `<div class="cast-placeholder"><i data-lucide="film"></i></div>`}
                            <span class="pd-movie-title">${escapeHTML(movie.title)}</span>
                            <span class="pd-movie-year">${escapeHTML(movie.year)}</span>
                        </button>
                    `).join("")}
                   </div>`
                : `<p class="modal-muted">No movies available.</p>`}
        </section>
    `;
}

function ensurePersonOverlay() {
    let overlay = getPersonOverlay();

    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "person-overlay";
    overlay.className = "pd-overlay";
    overlay.hidden = true;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "person-title");

    overlay.innerHTML = `
        <div class="pd-panel">
            <button type="button"
                    class="pd-close"
                    data-close-person
                    aria-label="Close details">&times;</button>
            <div class="pd-content"></div>
        </div>
    `;

    document.body.appendChild(overlay);

    return overlay;
}

async function openPerson(id, trigger) {
    if (!/^\d+$/.test(String(id))) return;

    const request = ++personRequestNumber;

    personLastFocused = trigger || document.activeElement;

    // The trailer stops while the person's details are open.
    try {
        trailerPlayer?.pauseVideo?.();
    } catch {}

    const overlay = ensurePersonOverlay();
    const content = overlay.querySelector(".pd-content");

    content.innerHTML = `<p class="modal-muted pd-status">Loading details...</p>`;
    overlay.hidden = false;
    overlay.scrollTop = 0;
    overlay.querySelector(".pd-close")?.focus();

    try {
        const data = await fetchTMDB("person", { id });

        if (request !== personRequestNumber) return;

        content.innerHTML = renderPersonSheet(data);
        refreshIcons();
    } catch (error) {
        if (request !== personRequestNumber) return;

        console.error("Person details error:", error);

        content.innerHTML = `
            <p class="modal-muted pd-status">
                Unable to load these details. Please try again.
            </p>
        `;
    }
}

function closePerson({ restoreFocus = true } = {}) {
    const overlay = getPersonOverlay();

    personRequestNumber++;

    if (!overlay || overlay.hidden) return;

    overlay.hidden = true;
    overlay.querySelector(".pd-content").innerHTML = "";

    if (restoreFocus && personLastFocused && typeof personLastFocused.focus === "function") {
        personLastFocused.focus();
    }
}

document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;

    const target = event.target;

    const personButton = target.closest("[data-open-person]");

    if (personButton) {
        event.preventDefault();
        openPerson(personButton.dataset.openPerson, personButton);
        return;
    }

    if (target.closest("[data-close-person]") || target.id === "person-overlay") {
        closePerson();
        return;
    }

    const moreButton = target.closest("[data-person-more]");

    if (moreButton) {
        const biography = moreButton.parentElement?.querySelector(".pd-bio");
        const collapsed = biography?.classList.toggle("is-collapsed");

        moreButton.textContent = collapsed ? "See more" : "See less";
        return;
    }

    const movieButton = target.closest("[data-person-movie]");

    if (movieButton) {
        const movie = getMovie(movieButton.dataset.personMovie);

        closePerson({ restoreFocus: false });

        if (movie) openModal(movie);
    }
});

// Runs before the movie popup's own key handler, so Escape and Tab
// only affect the person details while they are open.
document.addEventListener("keydown", event => {
    const overlay = getPersonOverlay();

    if (!overlay || overlay.hidden) return;

    if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        closePerson();
        return;
    }

    if (event.key !== "Tab") return;

    event.stopImmediatePropagation();

    const focusable = [
        ...overlay.querySelectorAll("button:not([disabled]), a[href]")
    ];

    if (!focusable.length) {
        event.preventDefault();
        return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (!overlay.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}, true);

/* SEARCH */

const searchInput = $("homepage-search");
const resultsSection = $("search-results-section");
const resultsBox = $("search-results");
const resultsTitle = $("search-title");
const homepageContainer = document.querySelector(".homepage-container");

let requestNumber = 0;
let searchTimer = null;

function setSearchMode(enabled) {
    if (!homepageContainer) return;

    homepageContainer.classList.toggle("is-searching", enabled);

    if (resultsSection) {
        resultsSection.hidden = !enabled;
    }
}

function showResults(title, html) {
    if (!resultsSection || !resultsBox) return;

    if (resultsTitle) {
        resultsTitle.textContent = title;
    }

    resultsBox.innerHTML = html;
    resultsSection.hidden = false;
}


function createSearchResultCard(movie) {
    // Prefer a wide TMDB backdrop for the Netflix-style landscape thumbnail.
    const image = movie.backdropSmall || movie.backdrop || movie.poster || "";

    const releaseDate = movie.releaseDate
        ? new Date(`${movie.releaseDate}T00:00:00`).toLocaleDateString(
            undefined,
            { year: "numeric", month: "short", day: "numeric" }
        )
        : (movie.year && movie.year !== "N/A"
            ? String(movie.year)
            : "Release date unavailable");

    const genres = Array.isArray(movie.genres) && movie.genres.length
        ? movie.genres.slice(0, 2).join(", ")
        : "Genre unavailable";

    const rating = Number(movie.rating) > 0
        ? `★ ${formatRating(movie.rating)}`
        : "Not rated";

    return `
        <a href="#" class="search-result-card"
           data-open-movie="${escapeHTML(movie.id)}"
           aria-label="View details for ${escapeHTML(movie.title)}">
            <div class="search-result-poster">
                ${image
                    ? `<img src="${escapeHTML(image)}"
                            alt="${escapeHTML(movie.title)}"
                            loading="lazy">`
                    : `<div class="search-result-poster-fallback">${escapeHTML(movie.title)}</div>`}
            </div>

            <div class="search-result-info">
                <h3 class="search-result-title">${escapeHTML(movie.title)}</h3>
                <div class="search-result-meta">
                    <span>${escapeHTML(releaseDate)}</span>
                    <span class="search-result-separator">•</span>
                    <span>${escapeHTML(genres)}</span>
                    <span class="search-result-separator">•</span>
                    <span class="search-result-rating">${escapeHTML(rating)}</span>
                </div>
            </div>
        </a>
    `;
}

function clearResults() {
    requestNumber++;
    clearTimeout(searchTimer);

    setSearchMode(false);

    if (resultsBox) {
        resultsBox.innerHTML = "";
    }

    if (searchInput) {
        searchInput.value = "";
    }
}

async function performSearch(query) {
    const term = query.trim();

    if (!term) {
        clearResults();
        return;
    }

    const current = ++requestNumber;

    setSearchMode(true);

    showResults(
        "Search Results",
        loadingHTML(`Searching for "${term}"...`)
    );

    try {
        const movieData = await fetchTMDB("search", {
            query: term
        });

        if (current !== requestNumber) return;

        const foundMovies = register(
            (movieData.results || [])
                .map(normalizeTMDBMovie)
                .filter(Boolean)
        );

        if (!foundMovies.length) {
            showResults(
                "Search Results",
                `
                    <div class="empty-state">
                        <h3>No Movies Found</h3>
                        <p>
                            We couldn't find any movies matching
                            "${escapeHTML(term)}".
                            Try another title.
                        </p>
                    </div>
                `
            );

            return;
        }

        showResults(
            "Search Results",
            `
                <p class="search-results-count">
                    ${foundMovies.length} movies found for
                    "${escapeHTML(term)}"
                </p>

                ${foundMovies.map(createSearchResultCard).join("")}
            `
        );
    } catch (error) {
        if (current !== requestNumber) return;

        console.error("TMDB search error:", error);

        showResults(
            "Search Unavailable",
            loadingHTML("Unable to search right now. Please try again.")
        );
    }
}

if (searchInput) {
    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);

        const query = searchInput.value.trim();

        if (!query) {
            clearResults();
            return;
        }

        setSearchMode(true);

        searchTimer = setTimeout(() => {
            performSearch(query);
        }, 300);
    });
}

/* GLOBAL CLICK + KEYBOARD HANDLERS */

document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;

    const target = event.target;

    const playHeroButton = target.closest("[data-play-hero-trailer]");
    if (playHeroButton) {
        const movie = getMovie(playHeroButton.dataset.playHeroTrailer);
        if (heroTrailers(movie).length) {
            event.preventDefault();
            openHeroTrailer(movie);
        }
        return;
    }

    const closeHeroButton = target.closest("[data-close-hero-trailer]");
    if (closeHeroButton) {
        closeHeroTrailer();
        return;
    }

    const openButton = target.closest("[data-open-movie]");

    if (openButton) {
        event.preventDefault();
        openModal(getMovie(openButton.dataset.openMovie));
        return;
    }

    if (target.closest("[data-close-modal]")) {
        closeModal();
        return;
    }

    const rowButton = target.closest(".row-control");

    if (rowButton) {
        const row = $(rowButton.dataset.row);

        if (row) {
            row.scrollBy({
                left: Number(rowButton.dataset.dir) * row.clientWidth * 0.85,
                behavior: reducedMotion ? "auto" : "smooth"
            });
        }

        return;
    }

    const heroNav = target.closest("[data-hero-nav]");

    if (heroNav) {
        showHeroSlide(heroIndex + Number(heroNav.dataset.heroNav));
        startHeroTimer();
        return;
    }

    const dot = target.closest("[data-slide]");

    if (dot) {
        showHeroSlide(Number(dot.dataset.slide));
        startHeroTimer();
        return;
    }

    const deleteReviewButton = target.closest("[data-delete-review]");

    if (deleteReviewButton) {
        deleteMovieReview(deleteReviewButton);
        return;
    }

    const removeButton = target.closest("[data-remove-watchlist]");

    if (removeButton) {
        removeButton.disabled = true;

        removeFromWatchlist(removeButton.dataset.removeWatchlist)
            .catch(error => {
                console.error("Unable to remove movie from watchlist:", error);
                alert(error.message || "Unable to update your watchlist. Please try again.");
            })
            .finally(() => {
                removeButton.disabled = false;
            });

        return;
    }

    if (target.closest("[data-clear-search]")) {
        clearResults();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        if (document.querySelector(".hero-trailer-overlay")) {
            closeHeroTrailer();
        } else {
            closeModal();
        }
        return;
    }

    const modal = getModal();

    if (event.key !== "Tab" || !modal || modal.hidden) return;

    const focusable = [
        ...modal.querySelectorAll(
            'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
    ];

    if (!focusable.length) {
        event.preventDefault();
        return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
});

/* NAV SECTION HIGHLIGHT */

function watchSections() {
    const links = [
        ...document.querySelectorAll(".homepage-nav a[data-section]")
    ];

    const sections = links
        .map(link => $(link.dataset.section))
        .filter(Boolean);

    if (!links.length || !("IntersectionObserver" in window)) return;

    const setActive = id => {
        links.forEach(link => {
            if (link.dataset.section === id) {
                link.setAttribute("aria-current", "page");
            } else {
                link.removeAttribute("aria-current");
            }
        });
    };

    setActive("home");

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                setActive(entry.target.id);
            }
        });
    }, {
        rootMargin: "-30% 0px -60% 0px"
    });

    sections.forEach(section => observer.observe(section));
}

/* LOAD LIVE TMDB DATA */
async function loadTMDB() {
    console.log("Starting TMDB homepage data load...");

    const trendingRequest = fetchTMDB("trending");
    const topRatedRequest = fetchTMDB("top-rated");

    // Start the hero as soon as trending arrives, not after top rated too.
    trendingRequest
        .then(data => {
            const results = data?.results;

            if (!Array.isArray(results) || heroMovies.length) return;

            return setHero(
                register(results.map(normalizeTMDBMovie).filter(Boolean))
            );
        })
        .catch(() => {});

    const [trendingResult, topRatedResult] = await Promise.allSettled([
        trendingRequest,
        topRatedRequest
    ]);

    // TRENDING MOVIES
    if (trendingResult.status === "fulfilled") {
        const results = trendingResult.value?.results;

        if (!Array.isArray(results)) {
            console.error(
                "Trending response has an unexpected structure:",
                trendingResult.value
            );
        } else {
            tmdbTrending = register(
                results
                    .map(normalizeTMDBMovie)
                    .filter(Boolean)
                    .map(movie => ({
                        ...movie,
                        trending: true
                    }))
            );
        }
    } else {
        console.error(
            "Trending movies could not be loaded:",
            trendingResult.reason
        );
    }

    // TOP RATED MOVIES
    if (topRatedResult.status === "fulfilled") {
        const results = topRatedResult.value?.results;

        if (!Array.isArray(results)) {
            console.error(
                "Top Rated response has an unexpected structure:",
                topRatedResult.value
            );
        } else {
            tmdbTopRated = register(
                results
                    .map(normalizeTMDBMovie)
                    .filter(Boolean)
                    .map(movie => ({
                        ...movie,
                        topRated: true
                    }))
            );
        }
    } else {
        console.error(
            "Top Rated movies could not be loaded:",
            topRatedResult.reason
        );
    }

    // LOG RESULTS
    console.log("Trending movies loaded:", tmdbTrending.length);
    console.log("Top Rated movies loaded:", tmdbTopRated.length);

    // CACHE AVAILABLE DATA
    if (tmdbTrending.length && tmdbTopRated.length) {
        writeHomeCache(tmdbTrending, tmdbTopRated);
    }

    // RENDER HOMEPAGE ROWS
    homeLoaded = true;

    renderTrending();
    renderTopRated();

    // LOAD HERO CAROUSEL
    if (tmdbTrending.length) {
        setHero(tmdbTrending).then(heroReady => {
            if (!heroReady && !heroMovies.length) {
                fallbackHero();
            }
        });
    } else if (!heroMovies.length) {
        fallbackHero();
    }

    // ERROR STATUS
    const failures = [trendingResult, topRatedResult]
        .filter(result => result.status === "rejected")
        .map(result => result.reason);

    const status = $("movie-service-status");

    if (status) {
        if (failures.length) {
            const missingKey = failures.some(error =>
                String(error?.message || error).includes(
                    "TMDB_API_KEY is not configured."
                )
            );

            status.textContent = missingKey
                ? "Live movie data is unavailable. Check your TMDB API configuration."
                : "Some live movie data could not be loaded. Showing available previews.";

            status.hidden = false;
        } else {
            status.hidden = true;
        }
    }

    console.log("TMDB homepage loading finished.");
}

async function loadMoviesCatalog() {
    const today = new Date().toISOString().slice(0, 10);
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 60);
    const rows = [
        ["popular-movies", "popular", "Popular movies are unavailable right now."],
        ["new-releases", "new-releases", "New releases are unavailable right now."],
        ["top-rated-movies", "top-rated", "Top rated movies are unavailable right now."],
        ["action-adventure", "discover", "Action and adventure movies are unavailable right now.", "28,12"],
        ["sci-fi-fantasy", "discover", "Sci-fi and fantasy movies are unavailable right now.", "878,14"],
        ["romance-movies", "discover", "Romance movies are unavailable right now.", "10749"],
        ["thriller-mystery", "discover", "Thriller and mystery movies are unavailable right now.", "53,9648"],
        ["drama-movies", "discover", "Drama movies are unavailable right now.", "18"],
        ["animation-family", "discover", "Animation and family movies are unavailable right now.", "16,10751"],
        ["documentary-movies", "discover", "Documentaries are unavailable right now.", "99"],
        ["crime-movies", "discover", "Crime movies are unavailable right now.", "80"],
        ["horror-movies", "discover", "Horror movies are unavailable right now.", "27"],
        ["comedy-movies", "discover", "Comedy movies are unavailable right now.", "35"]
    ];
    const awardWinners = register([
        { id: "496243", title: "Parasite", year: 2019, rating: 8.5, genres: ["Thriller", "Drama"], poster: `${TMDB_IMAGE_BASE}w500/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg`, backdrop: "", backdropSmall: "", description: "Academy Award winner for Best Picture, among other honors." },
        { id: "872585", title: "Oppenheimer", year: 2023, rating: 8.1, genres: ["Drama", "History"], poster: `${TMDB_IMAGE_BASE}w500/ptpr0kGAckfQkJeJIt8st5dglvd.jpg`, backdrop: "", backdropSmall: "", description: "Academy Award winner for Best Picture and multiple other awards." },
        { id: "545611", title: "Everything Everywhere All at Once", year: 2022, rating: 7.7, genres: ["Sci-Fi", "Adventure"], poster: `${TMDB_IMAGE_BASE}w500/w3LxiVYdWWRvEVdn5RYq6jIqkb1.jpg`, backdrop: "", backdropSmall: "", description: "Academy Award winner for Best Picture and multiple other awards." },
        { id: "399055", title: "The Shape of Water", year: 2017, rating: 7.2, genres: ["Drama", "Fantasy"], poster: `${TMDB_IMAGE_BASE}w500/k4FwHlMhuRR5BISY2Gm2QZHlH5Q.jpg`, backdrop: "", backdropSmall: "", description: "Academy Award winner for Best Picture and multiple other awards." }
    ]);
    const additional = $("additional-movie-rows");
    if (additional) {
        const additionalRows = rows
            .slice(1)
            .filter(([id]) => id !== "horror-movies" && id !== "comedy-movies");

        additional.innerHTML = additionalRows.slice(0, 5).map(([id]) => createCatalogSection(id, catalogTitle(id))).join("")
            + createCatalogSection("award-winners", catalogTitle("award-winners"))
            + additionalRows.slice(5).map(([id]) => createCatalogSection(id, catalogTitle(id))).join("");
    }
    renderBackdropRow("award-winners", awardWinners, "Award winners are unavailable right now.");
    const rowById = new Map(rows.map(row => [row[0], row]));

    function rowSkeletonHTML() {
        return Array.from({ length: 6 }, () => `
            <article class="backdrop-card backdrop-skeleton" aria-hidden="true">
                <div class="backdrop-image"></div>
                <div class="backdrop-info">
                    <div class="skeleton-line"></div>
                    <div class="skeleton-line short"></div>
                </div>
            </article>
        `).join("");
    }

    // Remember each row for a few minutes so coming back to the page is instant.
    const ROW_CACHE_MS = 10 * 60 * 1000;

    function rowCacheKey(type, genre) {
        return `cinemax-row:${type}:${genre || ""}`;
    }

    function readRowCache(key) {
        try {
            const saved = JSON.parse(sessionStorage.getItem(key) || "null");
            if (saved && Array.isArray(saved.results) && Date.now() - saved.time < ROW_CACHE_MS) {
                return saved.results;
            }
        } catch {}
        return null;
    }

    function writeRowCache(key, results) {
        try {
            sessionStorage.setItem(key, JSON.stringify({ time: Date.now(), results }));
        } catch {}
    }

    function paintRow(id, rawResults, errorText) {
        const movies = register((rawResults || []).map(normalizeTMDBMovie).filter(Boolean));
        renderBackdropRow(id, movies, errorText);
        refreshIcons();
    }

    // Each row loads and paints on its own, so one slow request never blocks the others.
    async function loadRow([id, type, errorText, genre]) {
        const key = rowCacheKey(type, genre);
        const cached = readRowCache(key);
        if (cached) {
            paintRow(id, cached, errorText);
            return;
        }
        try {
            const data = type === "new-releases"
                ? await fetchTMDB(type, { from: pastDate.toISOString().slice(0, 10), to: today })
                : await fetchTMDB(type, genre ? { genre } : {});
            const raw = data.results || [];
            writeRowCache(key, raw);
            paintRow(id, raw, errorText);
        } catch (error) {
            console.error(`Unable to load ${id}:`, error);
            renderBackdropRow(id, [], errorText);
            const status = $("movie-service-status");
            if (status) {
                status.textContent = "Some movie rows could not be loaded. Check your TMDB connection and try again.";
                status.hidden = false;
            }
        }
    }

    rows.forEach(([id]) => {
        const container = $(id);
        if (container) container.innerHTML = rowSkeletonHTML();
    });

    // Only fetch a row when it is close to the screen instead of all 13 at once.
    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                observer.unobserve(entry.target);
                const row = rowById.get(entry.target.id);
                if (row) loadRow(row);
            });
        }, { rootMargin: "500px 0px" });
        rows.forEach(([id]) => {
            const container = $(id);
            if (container) observer.observe(container);
        });
    } else {
        rows.forEach(loadRow);
    }
    refreshIcons();
}
const catalogTitles = {
    "new-releases": "New Releases",
    "top-rated-movies": "Top Rated / Critically Acclaimed Movies",
    "award-winners": "Award Winners",
    "action-adventure": "Action and Adventure",
    "sci-fi-fantasy": "Sci-Fi and Fantasy",
    "romance-movies": "Romance",
    "thriller-mystery": "Thriller and Mystery",
    "drama-movies": "Drama",
    "animation-family": "Animation and Family",
    "documentary-movies": "Documentary",
    "crime-movies": "Crime"
};

function catalogTitle(id) { return catalogTitles[id] || id; }

function createCatalogSection(id, title) {
    return `<section class="content-section catalog-row-section"><div class="section-header"><h2>${escapeHTML(title)}</h2><div class="row-controls"><button type="button" class="row-control" data-row="${id}" data-dir="-1" aria-label="Scroll ${escapeHTML(title)} left"><i data-lucide="chevron-left"></i></button><button type="button" class="row-control" data-row="${id}" data-dir="1" aria-label="Scroll ${escapeHTML(title)} right"><i data-lucide="chevron-right"></i></button></div></div><div class="movie-row backdrop-row" id="${id}" aria-label="${escapeHTML(title)}"></div></section>`;
}

const REMINDERS_KEY = "cinemax-release-reminders";
function getReminders() { try { return JSON.parse(localStorage.getItem(REMINDERS_KEY) || "[]"); } catch { return []; } }
function isReminderSaved(id) { return getReminders().some(reminder => String(reminder.id) === String(id)); }

document.addEventListener("click", event => {
    const button = event.target.closest("[data-remind-movie]");
    if (!button) return;
    event.preventDefault();
    const id = String(button.dataset.remindMovie);
    const reminders = getReminders();
    if (!reminders.some(reminder => String(reminder.id) === id)) {
        const movie = getMovie(id);
        reminders.push({ id, title: movie?.title || "Upcoming movie", releaseDate: movie?.releaseDate || "" });
        try { localStorage.setItem(REMINDERS_KEY, JSON.stringify(reminders)); } catch (error) { console.warn("Unable to save release reminder:", error); }
    }
    button.textContent = "Reminder saved";
    button.classList.add("is-saved");
    button.setAttribute("aria-pressed", "true");
});


/* INITIALIZE PAGE */

renderWatchlist();
loadWatchlist().catch(error => {
    console.error("Unable to load the account watchlist:", error);
});
watchSections();
renderContinueWatching();

showHeroSkeleton();

const hasHomeMovieRows = $("trending") && $("rank");

if (hasHomeMovieRows) {
    const cachedHome = readHomeCache();

    if (cachedHome) {
        // Show the last known real data immediately, then refresh in the background.
        tmdbTrending = register(cachedHome.trending);
        tmdbTopRated = register(cachedHome.topRated);

        setHero(tmdbTrending);
    }

    renderTrending();
    renderTopRated();
}

refreshIcons();

if (hasHomeMovieRows) {
    loadTMDB();
} else if ($("popular-movies")) {
    loadMoviesCatalog();
}


/*Movies that admins added in the dashboard*/
async function loadCatalogRow() {
    const section = $("catalog-section");
    const container = $("catalog-movies");

    if (!section || !container) return;

    try {
        const data = await fetchTMDB("catalog");
        const movies = register(
            (data.results || []).map(normalizeTMDBMovie).filter(Boolean)
        );

        if (!movies.length) {
            section.hidden = true;
            return;
        }

        container.innerHTML = movies.map(movie => createMovieCard(movie)).join("");
        section.hidden = false;
        refreshIcons();
    } catch (error) {
        console.warn("Unable to load the CineMax catalog row:", error);
        section.hidden = true;
    }
}

loadCatalogRow();