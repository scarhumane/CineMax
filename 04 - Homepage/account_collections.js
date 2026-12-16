const coverImageBase = "https://image.tmdb.org/t/p/";
const coverDetailsCache = new Map();

function normalizedCoverMovieId(value) {
    return String(value ?? "").replace(/^tmdb-(\d+)$/i, "$1");
}

async function loadCoverMovie(id) {
    const normalizedId = normalizedCoverMovieId(id);
    if (!/^\d+$/.test(normalizedId)) return null;
    if (!coverDetailsCache.has(normalizedId)) {
        coverDetailsCache.set(normalizedId, fetch(`tmdb_movies.php?type=movie&movie_id=${encodeURIComponent(normalizedId)}`, {
            credentials: "same-origin",
            cache: "no-store",
            headers: { Accept: "application/json" }
        }).then(async response => {
            const movie = await response.json();
            if (!response.ok || movie.error || !movie.id) return null;
            return {
                id: normalizedId,
                title: String(movie.title || movie.name || "Movie details unavailable"),
                poster: movie.poster || (movie.poster_path ? `${coverImageBase}w500${movie.poster_path}` : ""),
                backdrop: movie.backdrop || (movie.backdrop_path ? `${coverImageBase}w1280${movie.backdrop_path}` : "")
            };
        }).catch(() => null));
    }
    return coverDetailsCache.get(normalizedId);
}

function makeCoverPlaceholder() {
    const placeholder = document.createElement("span");
    placeholder.className = "personal-collection-cover-placeholder";
    placeholder.setAttribute("aria-hidden", "true");
    return placeholder;
}

async function loadProfileCollectionMovies(card) {
    let ids;
    let localMovies;
    try {
        ids = JSON.parse(card.dataset.collectionMovieIds || "[]");
        localMovies = JSON.parse(card.dataset.collectionLocalMovies || "[]");
    } catch {
        card.profileCollectionMovies = [];
        return [];
    }
    if (!Array.isArray(ids)) ids = [];
    const localById = new Map((Array.isArray(localMovies) ? localMovies : []).map(movie => [normalizedCoverMovieId(movie.id), movie]));
    const movies = await Promise.all(ids.map(async id => {
        const normalizedId = normalizedCoverMovieId(id);
        return localById.get(normalizedId) || await loadCoverMovie(normalizedId) || {
            id: normalizedId,
            title: "Movie details unavailable",
            poster: "",
            backdrop: ""
        };
    }));
    card.profileCollectionMovies = movies;
    return movies;
}

async function refreshProfileCollectionCover(card) {
    const movies = await loadProfileCollectionMovies(card);
    if (card.dataset.hasCustomCover === "true" || !movies.length) return;

    const selectedMovies = movies.length >= 4 ? movies.slice(0, 4) : movies.slice(0, 1);
    const cover = document.createElement("div");
    cover.className = `personal-collection-cover ${movies.length >= 4 ? "personal-collection-cover-grid" : "personal-collection-cover-single"}`;
    cover.setAttribute("role", "img");
    cover.setAttribute("aria-label", `${card.querySelector("h3")?.textContent || "Collection"} movie collage`);
    selectedMovies.forEach(movie => {
        const artwork = String(movie.backdrop || movie.poster || "").trim();
        if (!artwork) {
            cover.appendChild(makeCoverPlaceholder());
            return;
        }
        const image = document.createElement("img");
        image.src = artwork;
        image.alt = "";
        image.loading = "lazy";
        cover.appendChild(image);
    });
    card.querySelector(".personal-collection-cover")?.replaceWith(cover);
}

function renderProfileCollectionMovies(card) {
    const movies = card.profileCollectionMovies || [];
    const list = document.createElement("div");
    list.className = "personal-collection-movies";
    if (!movies.length) {
        const empty = document.createElement("p");
        empty.className = "modal-muted";
        empty.textContent = "No movies in this collection yet.";
        list.appendChild(empty);
    } else {
        movies.forEach(movie => {
            const item = document.createElement("div");
            item.className = "personal-collection-movie";
            const artwork = String(movie.backdrop || movie.poster || "").trim();
            if (artwork) {
                const image = document.createElement("img");
                image.className = "personal-collection-movie-banner";
                image.src = artwork;
                image.alt = "";
                image.loading = "lazy";
                item.appendChild(image);
            } else {
                const placeholder = document.createElement("div");
                placeholder.className = "personal-collection-movie-banner personal-collection-movie-banner-placeholder";
                placeholder.setAttribute("aria-hidden", "true");
                item.appendChild(placeholder);
            }
            const info = document.createElement("div");
            info.className = "personal-collection-movie-info";
            const title = document.createElement("span");
            title.textContent = movie.title || "Movie details unavailable";
            info.appendChild(title);
            item.appendChild(info);
            const openButton = document.createElement("button");
            openButton.type = "button";
            openButton.className = "personal-collection-movie-open";
            openButton.dataset.openCollectionMovie = String(movie.id || "");
            openButton.setAttribute("aria-label", `View details for ${movie.title || "movie"}`);
            item.appendChild(openButton);
            list.appendChild(item);
        });
    }
    card.appendChild(list);
}

async function toggleProfileCollection(card) {
    if (card.dataset.loadingMovies === "true") return;
    card.dataset.loadingMovies = "true";
    try {
        await card.profileCollectionPromise;
        const expanded = card.classList.toggle("collection-expanded");
        card.setAttribute("aria-expanded", String(expanded));
        const existingList = card.querySelector(":scope > .personal-collection-movies");
        if (expanded && !existingList) renderProfileCollectionMovies(card);
        if (!expanded) existingList?.remove();
    } finally {
        delete card.dataset.loadingMovies;
    }
}

document.querySelectorAll(".account-profile-collection").forEach(card => {
    card.profileCollectionPromise = refreshProfileCollectionCover(card);
});

document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;
    const openMovieButton = event.target.closest("[data-open-collection-movie]");
    if (openMovieButton) {
        const card = openMovieButton.closest(".account-profile-collection");
        const movieId = normalizedCoverMovieId(openMovieButton.dataset.openCollectionMovie);
        const movie = card?.profileCollectionMovies?.find(item => normalizedCoverMovieId(item.id) === movieId);
        if (movie && typeof openModal === "function") openModal(movie);
        return;
    }
    const card = event.target.closest(".account-profile-collection");
    if (!card || event.target.closest("a, button, input, select, textarea")) return;
    void toggleProfileCollection(card);
});

document.addEventListener("keydown", event => {
    const card = event.target.closest(".account-profile-collection");
    if (!card || event.target !== card || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    void toggleProfileCollection(card);
});