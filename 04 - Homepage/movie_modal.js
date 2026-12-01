/* CINEMAX SHARED MOVIE POPUP + PERSON DETAILS*/
(() => {
"use strict";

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
    if (!movie || !movie.id) return null;

    const title =
        movie.title || movie.name ||
        movie.original_title || movie.original_name ||
        "Untitled";

    const date = movie.release_date || movie.first_air_date || "";

    const genres = movie.genre_ids
        ? movie.genre_ids.map(id => GENRE_NAMES[id]).filter(Boolean)
        : (movie.genres || []).map(genre => genre.name).filter(Boolean);

    return {
        id: String(movie.id),
        title,
        year: date ? Number(date.slice(0, 4)) : "N/A",
        releaseDate: date,
        rating: Number(movie.vote_average || 0),
        genres,
        director: "",
        cast: [],
        poster: movie.poster_path
            ? `${TMDB_IMAGE_BASE}w500${movie.poster_path}` : "",
        backdrop: movie.backdrop_path
            ? `${TMDB_IMAGE_BASE}w1280${movie.backdrop_path}` : "",
        backdropSmall: movie.backdrop_path
            ? `${TMDB_IMAGE_BASE}w780${movie.backdrop_path}` : "",
        description: movie.overview || "No description available.",
        mediaType: movie.media_type === "tv" || movie.name ? "tv" : "movie",
        trending: false,
        topRated: false
    };
}

function createPoster(movie) {
    const content = movie.poster
        ? `<img src="${escapeHTML(movie.poster)}"
                alt="${escapeHTML(movie.title)} movie image"
                loading="lazy">`
        : `<div class="poster-placeholder">${escapeHTML(movie.title)}</div>`;

    return `<div class="movie-poster">${content}</div>`;
}
let lastFocused = null;
let modalRequestNumber = 0;

const PERSONAL_RATING_KEY = "cinemax-personal-ratings";

/* The popup markup is created here if the page does not have it. */
function getModal() {
    let modal = $("movie-modal");

    if (modal) return modal;

    modal = document.createElement("div");
    modal.className = "modal";
    modal.id = "movie-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "modal-title");
    modal.setAttribute("aria-hidden", "true");
    modal.hidden = true;

    modal.innerHTML = `
        <div class="modal-overlay" data-close-modal></div>
        <div class="modal-panel">
            <button type="button" class="modal-close" data-close-modal
                    aria-label="Close movie details">
                <i data-lucide="x"></i>
            </button>
            <div class="modal-media"></div>
            <div class="modal-body"></div>
        </div>
    `;

    document.body.appendChild(modal);
    refreshIcons();

    return modal;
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
                                src="${escapeHTML(person.profile_path.startsWith("http")
                                    ? person.profile_path
                                    : TMDB_IMAGE_BASE + "w185" + person.profile_path)}"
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
                <button type="button"
                        class="reviewer-profile-trigger"
                        data-reviewer-profile="${escapeHTML(review.profile_id || "")}"
                        aria-label="View ${escapeHTML(review.name || "CineMax member")} profile"
                        ${review.profile_id ? "" : "disabled"}>
                    <span class="reviewer-avatar" aria-hidden="true">${review.photo
                        ? `<img src="${escapeHTML(review.photo)}" alt="">`
                        : escapeHTML(String(review.name || "U").trim().charAt(0).toUpperCase())}</span>
                    <span class="reviewer-details">
                        <strong>${escapeHTML(review.name || "CineMax member")}${review.plan ? ` (${escapeHTML(review.plan.replace(/^CineMax\s+/, ""))})` : ""}</strong>
                        <span>${escapeHTML(formatReviewDate(review.created))}</span>
                    </span>
                </button>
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

function layoutReviewerCollections(container) {
    if (!container) return;
    const cards = Array.from(container.querySelectorAll(".reviewer-public-collection"));
    if (!cards.length) return;

    const gap = Number.parseFloat(getComputedStyle(container).gap) || 14;
    const minCardWidth = 320;
    const columns = Math.max(1, Math.min(cards.length, Math.floor((container.clientWidth + gap) / (minCardWidth + gap))));
    const stacks = Array.from({ length: columns }, () => {
        const stack = document.createElement("div");
        stack.className = "reviewer-public-collection-column";
        return stack;
    });

    container.replaceChildren(...stacks);
    cards.forEach((card, index) => stacks[index % columns].appendChild(card));
}

window.addEventListener("resize", () => {
    document.querySelectorAll(".reviewer-public-collections").forEach(layoutReviewerCollections);
});

async function openReviewerProfileDialog(profileId) {
    if (!profileId) return;

    let overlay = document.getElementById("reviewer-profile-dialog");
    if (!overlay) {
        overlay = document.createElement("div");
        overlay.id = "reviewer-profile-dialog";
        overlay.className = "reviewer-profile-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-labelledby", "reviewer-profile-name");
        document.body.appendChild(overlay);
    }

    overlay.innerHTML = '<div class="reviewer-profile-backdrop" data-reviewer-profile-close></div><section class="reviewer-profile-card"><button type="button" class="reviewer-profile-close" data-reviewer-profile-close aria-label="Close profile">&times;</button><p class="modal-muted">Loading account profile...</p></section>';
    overlay.hidden = false;

    try {
        const response = await fetch(`reviewer_profile.php?profile_id=${encodeURIComponent(profileId)}`, {
            credentials: "same-origin",
            cache: "no-store",
            headers: { Accept: "application/json" }
        });
        const data = await response.json();
        if (!response.ok || !data.success || !data.profile) {
            throw new Error(data.error || "Unable to load this account profile.");
        }

        const { name, photo, banner, plan, favorite_genres: favoriteGenres = [], most_watched_genres: mostWatchedGenres = [], collections = [] } = data.profile;
        const avatar = photo
            ? `<img src="${escapeHTML(photo)}" alt="${escapeHTML(name)} profile photo">`
            : `<span>${escapeHTML(String(name || "U").trim().charAt(0).toUpperCase())}</span>`;
        const genreChips = values => Array.isArray(values) && values.length
            ? values.map(genre => `<span class="account-genre-chip">${escapeHTML(genre)}</span>`).join("")
            : '<p class="account-muted">No genres to show yet.</p>';
        const collectionCards = (Array.isArray(collections) ? collections : []).map(collection => {
            const movies = Array.isArray(collection.movies) ? collection.movies : [];
            const visible = movies.slice(0, movies.length > 6 ? 5 : 6);
            const remaining = movies.length - visible.length;
            return `<article class="reviewer-public-collection">
                ${collection.poster ? `<img class="reviewer-public-collection-cover" src="${escapeHTML(collection.poster)}" alt="" loading="lazy">` : ""}
                <div class="reviewer-public-collection-heading"><div><h4>${escapeHTML(collection.name || "Collection")}</h4>${collection.description ? `<p>${escapeHTML(collection.description)}</p>` : ""}</div><span>${movies.length} ${movies.length === 1 ? "movie" : "movies"}</span></div>
                <div class="reviewer-public-collection-posters">
                    ${visible.map(movie => `<div class="reviewer-public-collection-movie">${movie.poster ? `<img src="${escapeHTML(movie.poster)}" alt="${escapeHTML(movie.title || "Movie")} poster" loading="lazy">` : `<div class="reviewer-public-collection-placeholder"></div>`}<span>${escapeHTML(movie.title || "Untitled")}</span></div>`).join("")}
                    ${remaining ? `<button type="button" class="reviewer-public-collection-more" data-expand-public-collection data-remaining="${remaining}" aria-expanded="false">+${remaining} more</button><div class="reviewer-public-collection-extra" hidden>${movies.slice(visible.length).map(movie => `<div class="reviewer-public-collection-movie">${movie.poster ? `<img src="${escapeHTML(movie.poster)}" alt="${escapeHTML(movie.title || "Movie")} poster" loading="lazy">` : `<div class="reviewer-public-collection-placeholder"></div>`}<span>${escapeHTML(movie.title || "Untitled")}</span></div>`).join("")}</div>` : ""}
                </div>
            </article>`;
        }).join("");

        overlay.innerHTML = `<div class="reviewer-profile-backdrop" data-reviewer-profile-close></div>
            <section class="reviewer-profile-card">
                <button type="button" class="reviewer-profile-close" data-reviewer-profile-close aria-label="Close profile">&times;</button>
                <div class="reviewer-account-header">
                    ${banner ? `<img class="reviewer-profile-banner" src="${escapeHTML(banner)}" alt="">` : ""}
                    <div class="reviewer-profile-avatar">${avatar}</div>
                    <div class="reviewer-account-identity"><p class="account-eyebrow">CINEMAX MEMBER</p><h2 id="reviewer-profile-name">${escapeHTML(name || "CineMax member")}</h2><p class="reviewer-profile-plan">${escapeHTML(plan || "CineMax member")}</p></div>
                </div>
                ${["CineMax Plus", "CineMax Ultimate"].includes(plan) ? `<section class="reviewer-account-section"><h3>Favorite Genres</h3><div class="account-genre-list">${genreChips(favoriteGenres)}</div></section>` : ""}
                <section class="reviewer-account-section"><h3>Most Watched Genres</h3><div class="account-genre-list">${genreChips(mostWatchedGenres)}</div></section>
                ${collectionCards ? `<section class="reviewer-account-section"><h3>My Collections</h3><div class="reviewer-public-collections">${collectionCards}</div></section>` : ""}
            </section>`;
        layoutReviewerCollections(overlay.querySelector(".reviewer-public-collections"));
        overlay.querySelector(".reviewer-profile-close")?.focus();
    } catch (error) {
        const card = overlay.querySelector(".reviewer-profile-card");
        if (card) card.innerHTML = `<button type="button" class="reviewer-profile-close" data-reviewer-profile-close aria-label="Close profile">&times;</button><p role="alert">${escapeHTML(error.message)}</p>`;
    }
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
        const movie = getMovie(movieId);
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

        <div class="modal-main-details">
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
        </div>

        <div class="modal-lower-sections">
        ${renderPersonalRating(watchlistMovie)}
        ${renderProviders(details.watch_providers)}
        ${renderCast(cast)}

        ${renderReviewSection(
            watchlistMovie.id,
            movie.mediaType === "tv" ? "tv" : "movie"
        )}

        ${renderRecommendations(details.recommendations?.results)}
        </div>
    `;

    loadMovieReviews(
        watchlistMovie.id,
        movie.mediaType === "tv" ? "tv" : "movie"
    );

    renderContinueActions();

    const button = body.querySelector(".modal-watch");

    updateWatchButton(button, watchlistMovie);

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


async function openModal(movie, suppliedDetails = null) {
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

    // Admin catalog movies already contain the details available to CineMax.
    // Use them directly when a page supplies them instead of requiring a
    // second TMDB lookup for a movie that is already in the local catalog.
    if (suppliedDetails && typeof suppliedDetails === "object") {
        renderMovieDetails(movie, suppliedDetails);
        showModal();
        return;
    }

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
    // No Continue Watching row on this page: only the popup buttons.
    continueItems.forEach(item => {
        if (!getMovie(item.id)) register([continueMovie(item)]);
    });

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

function personMovies(credits, catalogMovieIds = null) {
    const seen = new Set();
    const catalogIdMap = Array.isArray(catalogMovieIds)
        ? new Map(catalogMovieIds.map(id => [String(id).replace(/^tmdb-/i, ""), String(id)]))
        : null;

    const movies = [...(credits?.cast || []), ...(credits?.crew || [])]
        .filter(item => item && item.id && (item.title || item.original_title))
        .filter(item => !catalogIdMap || catalogIdMap.has(String(item.id).replace(/^tmdb-/i, "")))
        .sort((a, b) => Number(b.popularity || 0) - Number(a.popularity || 0))
        .filter(item => {
            const key = String(item.id);

            if (seen.has(key)) return false;
            seen.add(key);

            return true;
        })
        .map(item => {
            const movie = normalizeTMDBMovie(item);
            if (!movie || !catalogIdMap) return movie;
            return {
                ...movie,
                id: catalogIdMap.get(String(item.id).replace(/^tmdb-/i, "")) || movie.id
            };
        })
        .filter(Boolean);

    // Prefer movies that have a poster, unless that leaves too few.
    const withPoster = movies.filter(movie => movie.poster);

    return (withPoster.length >= 4 ? withPoster : movies).slice(0, 24);
}

function renderPersonSheet(data, catalogMovieIds = null) {
    const person = data?.person || {};
    const name = person.name || "Unknown";
    const movies = register(personMovies(data?.credits, catalogMovieIds));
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

async function openPerson(id, trigger, catalogMovieIds = null) {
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
        const requests = [fetchTMDB("person", { id })];
        if (!Array.isArray(catalogMovieIds)) {
            requests.push(fetch("../06 - Admin/admin_movies_api.php", {
                credentials: "same-origin",
                cache: "no-store"
            }).then(async response => {
                const result = await response.json();
                if (!response.ok || !Array.isArray(result.movies)) {
                    throw new Error(result.error || "Unable to load CineMax movies.");
                }
                return result.movies.map(movie => String(movie.id || "")).filter(Boolean);
            }));
        }

        const results = await Promise.all(requests);
        const data = results[0];
        const availableMovieIds = Array.isArray(catalogMovieIds) ? catalogMovieIds : results[1];

        if (request !== personRequestNumber) return;

        content.innerHTML = renderPersonSheet(data, availableMovieIds);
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


/* POPUP EVENTS */

document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;

    const target = event.target;

    const moreButton = target.closest("[data-expand-public-collection]");
    if (moreButton) {
        const extra = moreButton.closest(".reviewer-public-collection")?.querySelector(".reviewer-public-collection-extra");
        if (!extra) return;
        extra.hidden = !extra.hidden;
        moreButton.setAttribute("aria-expanded", String(!extra.hidden));
        moreButton.textContent = extra.hidden ? `+${moreButton.dataset.remaining} more` : "Show less";
        return;
    }

    const reviewerTrigger = target.closest("#movie-modal [data-reviewer-profile]");
    if (reviewerTrigger) {
        event.preventDefault();
        event.stopImmediatePropagation();
        openReviewerProfileDialog(reviewerTrigger.dataset.reviewerProfile);
        return;
    }

    if (target.closest("[data-reviewer-profile-close]")) {
        document.getElementById("reviewer-profile-dialog")?.remove();
        return;
    }

    // "More Like This" inside the popup.
    const openButton = target.closest("#movie-modal [data-open-movie]");

    if (openButton) {
        event.preventDefault();
        openMovie(openButton.dataset.openMovie);
        return;
    }

    if (target.closest("[data-close-modal]")) {
        closeModal();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeModal();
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

/* PUBLIC API */

function openMovie(movieOrId, suppliedDetails = null) {
    let movie = movieOrId;

    if (movie === null || typeof movie !== "object") {
        const id = String(movieOrId ?? "");

        movie = getMovie(id) || (/^\d+$/.test(id)
            ? {
                id, title: "", year: "", rating: 0, genres: [],
                description: "", poster: "", backdrop: ""
            }
            : null);
    }

    if (!movie) return;

    register([movie]);
    openModal(movie, suppliedDetails);
}

window.CineMaxModal = {
    openMovie,
    openPerson: (id, trigger, catalogMovieIds = null) => openPerson(id, trigger, catalogMovieIds),
    getMovie
};

/* START */

loadWatchlist().catch(error => {
    console.warn("Unable to load the account watchlist:", error);
});

renderContinueWatching();

})();
