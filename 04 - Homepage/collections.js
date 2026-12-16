const collectionList = document.getElementById("collections-list");
const collectionCreateForm = document.getElementById("collection-create-form");
const collectionStatus = document.getElementById("collections-status");
const collectionProfile = document.querySelector(".profile-menu");
const collectionPlan = collectionProfile?.dataset.accountPlan || "";
const collectionCanDescribe = ["plus", "ultimate"].includes(collectionPlan);
const collectionCsrf = collectionProfile?.dataset.csrfToken || "";
const collectionTmdbImageBase = "https://image.tmdb.org/t/p/";
let personalCollections = [];
let collectionLimit = null;
let collectionMovies = [];
const collectionMovieLookup = new Map();
const localCollectionMovieIds = new Set();
let collectionToastTimeout = null;
let pickerSearchResults = [];
let pickerSearchQuery = "";
let pickerSearchPage = 0;
let pickerSearchTotalPages = 1;
let pickerSearchRequestNumber = 0;
let pickerSearchTimer = null;
let pickerSearchLoading = false;
let pickerSearchError = "";
const expandedCollectionIds = new Set();
const editingCollectionIds = new Set();
const collectionEditDrafts = new Map();

function escapeCollectionText(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
}

function setCollectionStatus(message, isError = false) {
    if (!collectionStatus) return;
    collectionStatus.textContent = message;
    collectionStatus.classList.toggle("collection-status-error", isError);
    collectionStatus.classList.remove("collection-notice", "collection-notice-limit");
    collectionStatus.classList.add("modal-muted");
}

function setCollectionLimitNotice(used, limit) {
    if (!collectionStatus) return;

    const icon = document.createElement("i");
    icon.className = "collection-notice-icon";
    icon.dataset.lucide = "info";
    icon.setAttribute("aria-hidden", "true");

    const message = document.createElement("span");
    message.textContent = `${used} of ${limit} collections used`;

    const link = document.createElement("a");
    link.href = "../02 - Login Page/subscription_page.html";
    link.textContent = "Manage plan";

    collectionStatus.replaceChildren(icon, message, link);
    collectionStatus.classList.remove("modal-muted", "collection-status-error");
    collectionStatus.classList.add("collection-notice", "collection-notice-limit");
    if (typeof lucide !== "undefined") lucide.createIcons();
}

function showCollectionToast(message, isError = false) {
    let region = document.getElementById("collection-toast-region");
    if (!region) {
        region = document.createElement("div");
        region.id = "collection-toast-region";
        region.className = "collection-toast-region";
        region.setAttribute("role", "status");
        region.setAttribute("aria-live", "polite");
        document.body.appendChild(region);
    }

    if (collectionToastTimeout) clearTimeout(collectionToastTimeout);
    const toast = document.createElement("div");
    toast.className = `collection-toast${isError ? " collection-toast-error" : ""}`;
    toast.textContent = message;
    region.replaceChildren(toast);
    collectionToastTimeout = window.setTimeout(() => {
        if (toast.isConnected) toast.remove();
    }, 5000);
}

function collectionDraftIsDirty(collectionId) {
    const collection = personalCollections.find(item => String(item.id) === String(collectionId));
    const draft = collectionEditDrafts.get(String(collectionId));
    if (!collection || !draft) return false;

    return String(draft.name || "").trim() !== String(collection.name || "").trim()
        || String(draft.description || "").trim() !== String(collection.description || "").trim()
        || Boolean(draft.coverFile)
        || draft.removeCover === true
        || draft.addMovieIds.size > 0;
}

function refreshCollectionSaveButton(collectionId) {
    const button = collectionList?.querySelector(`[data-save-collection="${collectionId}"]`);
    const form = collectionList?.querySelector(`[data-update-collection="${collectionId}"]`);
    if (!button || !form) return;
    button.disabled = !collectionDraftIsDirty(collectionId) || form.dataset.saving === "true";
}

function updateCollectionPickerSelectionCount(picker) {
    const count = picker.querySelector("[data-picker-selection-count]");
    if (!count) return;
    const selected = picker.querySelectorAll(".collection-picker-option input:checked").length;
    count.textContent = `${selected} selected`;
}

function scrollCollectionIntoView(collectionId) {
    requestAnimationFrame(() => {
        const card = collectionList?.querySelector(`[data-collection-id="${collectionId}"]`);
        if (!card) return;
        card.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
            block: "nearest"
        });
    });
}

function normalizeCollectionMovieId(id) {
    return String(id ?? "").replace(/^tmdb-(\d+)$/i, "$1");
}

function normalizeCollectionMovie(movie) {
    const movieId = String(movie?.id ?? "");
    const posterPath = typeof movie?.poster_path === "string" ? movie.poster_path : "";
    const backdropPath = typeof movie?.backdrop_path === "string" ? movie.backdrop_path : "";
    return {
        ...movie,
        id: normalizeCollectionMovieId(movieId),
        title: String(movie?.title || movie?.name || "Untitled"),
        poster: typeof movie?.poster === "string" && movie.poster
            ? movie.poster
            : posterPath
                ? `${collectionTmdbImageBase}w500${posterPath}`
                : "",
        backdrop: typeof movie?.backdrop === "string" && movie.backdrop
            ? movie.backdrop
            : backdropPath
                ? `${collectionTmdbImageBase}w1280${backdropPath}`
                : ""
    };
}

function renderPickerMovieOption(movie, movieId = movie.id, inputName = "movie_ids[]", checked = false) {
    const artwork = movie.poster || movie.backdrop;
    const artworkMarkup = artwork
        ? `<img class="collection-picker-option-banner" src="${escapeCollectionText(artwork)}" alt="" loading="lazy">`
        : '<span class="collection-picker-option-banner collection-picker-option-banner-placeholder" aria-hidden="true"></span>';

    return `<label class="collection-picker-option" data-movie-search="${escapeCollectionText(movie.title.toLocaleLowerCase())}">
        <input type="checkbox" name="${escapeCollectionText(inputName)}" value="${escapeCollectionText(movieId)}"${checked ? " checked" : ""}>
        ${artworkMarkup}
        <span class="collection-picker-option-title">${escapeCollectionText(movie.title)}</span>
    </label>`;
}

function collectionCoverUrl(filename) {
    if (typeof filename !== "string" || !/^[a-f0-9]{32}\.(?:jpg|png|webp)$/.test(filename)) return "";
    return `../03 - Data/collection_covers/${filename}`;
}

function renderCollectionCover(collection, movies, draft) {
    const coverUrl = draft?.coverPreviewUrl
        || (!draft?.removeCover ? collectionCoverUrl(collection.cover_image) : "");
    if (coverUrl) {
        return `<div class="personal-collection-cover personal-collection-cover-custom">
            <img src="${escapeCollectionText(coverUrl)}" alt="${escapeCollectionText(collection.name)} collection cover" loading="lazy">
        </div>`;
    }

    if (!movies.length) {
        return `<div class="personal-collection-cover personal-collection-cover-empty">
            <i data-lucide="film" aria-hidden="true"></i>
            <span>No cover yet</span>
        </div>`;
    }

    const coverMovies = movies.length >= 4 ? movies.slice(0, 4) : movies.slice(0, 1);
    const coverClass = movies.length >= 4 ? "personal-collection-cover-grid" : "personal-collection-cover-single";
    return `<div class="personal-collection-cover ${coverClass}" role="img" aria-label="${escapeCollectionText(collection.name)} movie collage">
        ${coverMovies.map(movie => {
            const artwork = movie.backdrop || movie.poster;
            return artwork
                ? `<img src="${escapeCollectionText(artwork)}" alt="" loading="lazy">`
                : '<span class="personal-collection-cover-placeholder" aria-hidden="true"></span>';
        }).join("")}
    </div>`;
}

function rememberCollectionMovies(movies, isLocalCatalog = false) {
    movies.forEach(movie => {
        const normalized = normalizeCollectionMovie(movie);
        if (!normalized.id) return;

        const existing = collectionMovieLookup.get(normalized.id);
        collectionMovieLookup.set(normalized.id, {
            ...existing,
            ...normalized,
            isLocalCatalog: isLocalCatalog || existing?.isLocalCatalog === true
        });
        if (isLocalCatalog) localCollectionMovieIds.add(normalized.id);
    });

    collectionMovies = [...collectionMovieLookup.values()];
}

async function requestCollections(action = "list", payload = {}, shouldRender = true) {
    const options = {
        method: action === "list" ? "GET" : "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" }
    };

    if (action !== "list") {
        options.headers["X-CSRF-Token"] = collectionCsrf;
        const hasCoverUpload = typeof File !== "undefined" && payload.cover_image instanceof File;
        if (hasCoverUpload) {
            const body = new FormData();
            body.append("action", action);
            Object.entries(payload).forEach(([key, value]) => {
                if (value === null || value === undefined) return;
                if (value instanceof File) {
                    body.append(key, value);
                } else if (Array.isArray(value)) {
                    value.forEach(item => body.append(`${key}[]`, String(item)));
                } else {
                    body.append(key, value === true ? "1" : value === false ? "0" : String(value));
                }
            });
            options.body = body;
        } else {
            options.headers["Content-Type"] = "application/json";
            options.body = JSON.stringify({ action, ...payload });
        }
    }

    const response = await fetch("collections_api.php", options);
    const data = await response.json();
    if (!response.ok || data.success !== true || data.error || !Array.isArray(data.collections)) {
        throw new Error(data.error || "Unable to load personal collections.");
    }
    personalCollections = data.collections;
    collectionLimit = Number.isInteger(data.limit) ? data.limit : null;
    if (shouldRender) renderPersonalCollections();
    return data;
}

function renderCollectionPickerOptions() {
    collectionList?.querySelectorAll(".collection-picker[data-add-to-collection]").forEach(form => {
        const collectionId = form.dataset.addToCollection;
        const collection = personalCollections.find(item => String(item.id) === collectionId);
        const movieIds = new Set((collection?.movie_ids || []).map(normalizeCollectionMovieId));
        const isEditing = editingCollectionIds.has(collectionId);
        const draft = collectionEditDrafts.get(collectionId);
        const availableMovies = pickerSearchResults.filter(movie => !movieIds.has(movie.id));
        const options = availableMovies.map(movie => renderPickerMovieOption(
            movie,
            movie.id,
            isEditing ? "add_movie_ids[]" : "movie_ids[]",
            draft?.addMovieIds.has(movie.id) === true
        )).join("");
        const optionsContainer = form.querySelector(".collection-picker-options");
        if (optionsContainer) {
            const allResultsAlreadyAdded = pickerSearchResults.length > 0;
            const emptyMessage = pickerSearchLoading
                ? "Loading movies..."
                : pickerSearchError
                    ? "Movies could not be loaded. Try searching again."
                    : allResultsAlreadyAdded
                        ? "All listed movies are already in this collection. Search for another title or load more."
                        : pickerSearchQuery
                            ? "No matching movies found."
                            : "No movies are available in this list.";
            optionsContainer.innerHTML = options || `<p class="modal-muted">${emptyMessage}</p>`;
        }

        const pagination = form.querySelector(".collection-picker-pagination");
        if (pagination) {
            pagination.innerHTML = pickerSearchPage < pickerSearchTotalPages
                ? `<button type="button" class="collection-picker-load-more" data-load-more-picker${pickerSearchLoading ? " disabled" : ""}>Load more movies</button>`
                : "";
        }
        updateCollectionPickerSelectionCount(form);
    });
}

async function loadCollectionPickerMovies(query = "", page = 1, append = false) {
    const normalizedQuery = query.trim();
    const requestNumber = ++pickerSearchRequestNumber;
    pickerSearchQuery = normalizedQuery;
    pickerSearchLoading = true;
    pickerSearchError = "";
    if (!append) {
        pickerSearchResults = [];
        pickerSearchPage = 0;
        pickerSearchTotalPages = 1;
    }
    renderCollectionPickerOptions();

    const parameters = new URLSearchParams({
        type: normalizedQuery ? "search" : "popular",
        page: String(page)
    });
    if (normalizedQuery) parameters.set("query", normalizedQuery);

    try {
        const response = await fetch(`tmdb_movies.php?${parameters.toString()}`, {
            credentials: "same-origin",
            cache: "no-store",
            headers: { Accept: "application/json" }
        });
        const data = await response.json();
        if (!response.ok || data.error || !Array.isArray(data.results)) {
            throw new Error(data.error || "Unable to search movies.");
        }
        if (requestNumber !== pickerSearchRequestNumber) return;

        const localMatches = collectionMovies.filter(movie =>
            localCollectionMovieIds.has(movie.id)
            && (!normalizedQuery || movie.title.toLocaleLowerCase().includes(normalizedQuery.toLocaleLowerCase()))
        );
        const pageMovies = [...localMatches, ...data.results].map(normalizeCollectionMovie);
        rememberCollectionMovies(pageMovies);

        const uniqueMovies = new Map();
        for (const movie of pageMovies) {
            if (!uniqueMovies.has(movie.id)) uniqueMovies.set(movie.id, movie);
        }
        pickerSearchResults = append
            ? [...new Map([...pickerSearchResults, ...uniqueMovies.values()].map(movie => [movie.id, movie])).values()]
            : [...uniqueMovies.values()];
        pickerSearchPage = page;
        pickerSearchTotalPages = Math.min(500, Math.max(page, Number(data.total_pages) || 1));
        pickerSearchLoading = false;
        renderCollectionPickerOptions();
    } catch (error) {
        if (requestNumber !== pickerSearchRequestNumber) return;
        pickerSearchLoading = false;
        pickerSearchError = error.message;
        setCollectionStatus(error.message, true);
        renderCollectionPickerOptions();
    }
}

function renderPersonalCollections() {
    if (!collectionList) return;

    if (collectionCreateForm && collectionLimit !== null) {
        collectionCreateForm.hidden = personalCollections.length >= collectionLimit;
    }

    if (!personalCollections.length) {
        collectionList.innerHTML = '<p class="modal-muted">Create your first collection to organize movies.</p>';
        return;
    }

    const expandedCollection = personalCollections.find(collection =>
        expandedCollectionIds.has(String(collection.id))
    );
    const visibleCollections = expandedCollection
        ? personalCollections.filter(collection => String(collection.id) === String(expandedCollection.id))
        : personalCollections;

    collectionList.innerHTML = visibleCollections.map(collection => {
        const storedIds = Array.isArray(collection.movie_ids) ? collection.movie_ids.map(String) : [];
        const ids = storedIds.map(normalizeCollectionMovieId);
        const isExpanded = expandedCollectionIds.has(String(collection.id));
        const collectionId = String(collection.id);
        const isEditing = editingCollectionIds.has(collectionId);
        const draft = collectionEditDrafts.get(collectionId);
        const description = String(draft?.description ?? collection.description ?? "");
        const pickerOpen = isExpanded && expandedCollectionIds.has(`picker:${collection.id}`);
        const draftMovieIds = isEditing && !pickerOpen && draft
            ? [...draft.addMovieIds].filter(movieId => !ids.includes(normalizeCollectionMovieId(movieId)))
            : [];
        const movies = [
            ...storedIds.map(storedId => {
                const movie = collectionMovieLookup.get(normalizeCollectionMovieId(storedId));
                return movie
                    ? { ...movie, collectionStoredId: storedId }
                    : { id: normalizeCollectionMovieId(storedId), collectionStoredId: storedId, title: "Movie details unavailable", poster: "" };
            }),
            ...draftMovieIds.map(movieId => {
                const normalizedId = normalizeCollectionMovieId(movieId);
                const movie = collectionMovieLookup.get(normalizedId);
                return movie
                    ? { ...movie, collectionStoredId: normalizedId, isDraftAddition: true }
                    : { id: normalizedId, collectionStoredId: normalizedId, title: "Movie details unavailable", poster: "", isDraftAddition: true };
            })
        ];
        const editFormId = `collection-edit-${escapeCollectionText(collection.id)}`;
        const coverMarkup = renderCollectionCover(collection, movies, draft);
        const saveDisabled = !collectionDraftIsDirty(collectionId);
        const editDetails = isExpanded && isEditing
            ? `<form id="${editFormId}" class="collection-details-form" data-update-collection="${escapeCollectionText(collection.id)}">
                <label>Title<input name="name" maxlength="40" autocomplete="off" value="${escapeCollectionText(draft?.name ?? collection.name)}" required></label>
                ${collectionCanDescribe ? `<div class="collection-description-field">
                    <label for="collection-description-${escapeCollectionText(collection.id)}">Description</label>
                    <textarea id="collection-description-${escapeCollectionText(collection.id)}" name="description" maxlength="200" rows="2" aria-describedby="collection-description-count-${escapeCollectionText(collection.id)}" placeholder="Add a short description">${escapeCollectionText(description)}</textarea>
                    <small id="collection-description-count-${escapeCollectionText(collection.id)}" class="collection-description-counter" data-description-counter>${description.length}/200</small>
                </div>` : ""}
                <div class="collection-cover-controls">
                    <label>Collection cover<input type="file" name="cover_image" accept="image/jpeg,image/png,image/webp"></label>
                    <p class="collection-cover-help">Upload a JPG, PNG, or WebP image up to 2 MB. Otherwise, the movie collage is used.</p>
                    ${draft?.coverFile ? `<p class="collection-cover-file-name">Selected: ${escapeCollectionText(draft.coverFile.name)}</p>` : ""}
                    ${collectionCoverUrl(collection.cover_image) || draft?.coverFile
                        ? `<label class="collection-cover-reset"><input type="checkbox" data-remove-collection-cover${draft?.removeCover ? " checked" : ""}>Use automatic movie collage</label>`
                        : ""}
                </div>
                <div class="collection-danger-zone">
                    <button type="button" class="collection-delete-link" data-delete-collection="${escapeCollectionText(collection.id)}">Delete collection</button>
                </div>
            </form>`
            : "";

        return `
            <article class="personal-collection-card${isExpanded ? " collection-expanded" : ""}${isEditing ? " collection-editing" : ""}" data-collection-id="${escapeCollectionText(collection.id)}">
                ${coverMarkup}
                <div class="personal-collection-heading">
                    <div>
                        <h3>${escapeCollectionText(collection.name)}</h3>
                        <p>${movies.length} ${movies.length === 1 ? "movie" : "movies"}</p>
                        ${collection.description ? `<p class="personal-collection-description">${escapeCollectionText(collection.description)}</p>` : ""}
                    </div>
                    ${isExpanded ? `<div class="collection-heading-actions">
                        ${isEditing ? `<button type="submit" class="collection-picker-submit" data-save-collection="${escapeCollectionText(collection.id)}" form="${editFormId}"${saveDisabled ? " disabled" : ""}>Save changes</button>` : ""}
                        ${isEditing ? `<button type="button" class="collection-add-toggle" data-open-collection-picker="${escapeCollectionText(collection.id)}" aria-expanded="${pickerOpen ? "true" : "false"}" aria-controls="collection-picker-${escapeCollectionText(collection.id)}">${pickerOpen ? "Done" : "Add movies"}</button>` : ""}
                    </div>` : ""}
                </div>
                ${editDetails}
                ${pickerOpen ? `<div id="collection-picker-${escapeCollectionText(collection.id)}" class="collection-picker" data-add-to-collection="${escapeCollectionText(collection.id)}">
                    <input class="collection-picker-search" type="search" placeholder="Search all movies..." aria-label="Search movies to add" autocomplete="off" value="${escapeCollectionText(pickerSearchQuery)}">
                    <p class="collection-picker-selection-count" data-picker-selection-count role="status">0 selected</p>
                    <div class="collection-picker-options">${pickerSearchLoading ? '<p class="modal-muted">Loading movies...</p>' : '<p class="modal-muted">Search or browse popular movies.</p>'}</div>
                    <div class="collection-picker-pagination"></div>
                </div>` : ""}
                ${isExpanded ? `<div class="personal-collection-movies">
                    ${movies.length ? movies.map(movie => `
                        <div class="personal-collection-movie">
                            ${movie.backdrop || movie.poster
                                ? `<img class="personal-collection-movie-banner" src="${escapeCollectionText(movie.backdrop || movie.poster)}" alt="${escapeCollectionText(movie.title)} artwork" loading="lazy">`
                                : '<div class="personal-collection-movie-banner personal-collection-movie-banner-placeholder" aria-hidden="true"></div>'}
                            <div class="personal-collection-movie-info">
                                <span>${escapeCollectionText(movie.title)}</span>
                            </div>
                            <button type="button" class="personal-collection-movie-open" data-open-collection-movie="${escapeCollectionText(movie.id)}" aria-label="View details for ${escapeCollectionText(movie.title)}"></button>
                            ${isEditing ? `<button type="button" class="collection-movie-remove" ${movie.isDraftAddition
                                ? `data-remove-draft-movie="${escapeCollectionText(movie.collectionStoredId)}"`
                                : `data-remove-collection-movie="${escapeCollectionText(movie.collectionStoredId)}"`} aria-label="Remove ${escapeCollectionText(movie.title)} from collection" title="Remove movie"><i data-lucide="x" aria-hidden="true"></i></button>` : ""}
                        </div>
                    `).join("") : `<div class="collection-empty-state">
                        <p>${pickerOpen && draft?.addMovieIds.size ? "Selected movies will appear here when you click Done." : "No movies in this collection yet."}</p>
                    </div>`}
                </div>` : ""}
            </article>
        `;
    }).join("");
    renderCollectionPickerOptions();
    if (typeof lucide !== "undefined") lucide.createIcons();
}

function beginCollectionEdit(collectionId) {
    const id = String(collectionId);
    const collection = personalCollections.find(item => String(item.id) === id);
    if (!collection) return false;

    if (editingCollectionIds.has(id)) {
        expandedCollectionIds.add(id);
        return true;
    }

    editingCollectionIds.add(id);
    collectionEditDrafts.set(id, {
        name: String(collection.name || ""),
        description: String(collection.description || ""),
        coverFile: null,
        coverPreviewUrl: "",
        removeCover: false,
        addMovieIds: new Set()
    });
    expandedCollectionIds.add(id);
    return true;
}

function discardCollectionEdit(collectionId) {
    const draft = collectionEditDrafts.get(String(collectionId));
    if (draft?.coverPreviewUrl) URL.revokeObjectURL(draft.coverPreviewUrl);
    collectionEditDrafts.delete(String(collectionId));
    editingCollectionIds.delete(String(collectionId));
    expandedCollectionIds.delete(`picker:${collectionId}`);
}

function openCollectionPicker(collectionId) {
    const pickerKey = `picker:${collectionId}`;
    expandedCollectionIds.add(pickerKey);
    pickerSearchQuery = "";
    pickerSearchPage = 0;
    pickerSearchResults = [];
    pickerSearchError = "";
}

collectionCreateForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const input = collectionCreateForm.elements.name;
    const button = collectionCreateForm.querySelector('[type="submit"]');
    if (button) button.disabled = true;
    try {
        await requestCollections("create", { name: input.value.trim() });
        collectionCreateForm.reset();
        setCollectionStatus("");
        showCollectionToast("Collection created.");
    } catch (error) {
        setCollectionStatus(error.message, true);
        showCollectionToast(error.message, true);
    } finally {
        if (button) button.disabled = false;
    }
});

collectionList?.addEventListener("submit", async event => {
    const editForm = event.target.closest("[data-update-collection]");
    if (!editForm) return;
    event.preventDefault();
    if (editForm.dataset.saving === "true") return;
    editForm.dataset.saving = "true";
    const collectionId = editForm.dataset.updateCollection;
    const button = event.submitter || collectionList.querySelector(`[data-save-collection="${collectionId}"]`);
    const draft = collectionEditDrafts.get(collectionId);
    const formData = new FormData(editForm);
    const movieIdsToAdd = draft ? [...draft.addMovieIds] : [];
    const coverChanged = Boolean(draft?.coverFile || draft?.removeCover);
    if (button) button.disabled = true;
    setCollectionStatus("Saving collection changes...");
    try {
        await requestCollections("update", {
            collection_id: collectionId,
            name: String(formData.get("name") || "").trim(),
            description: String(formData.get("description") || "").trim(),
            add_movie_ids: movieIdsToAdd,
            cover_image: draft?.coverFile || null,
            remove_cover_image: draft?.removeCover === true
        }, false);
        if (draft?.coverPreviewUrl) URL.revokeObjectURL(draft.coverPreviewUrl);
        const savedCollection = personalCollections.find(item => String(item.id) === collectionId);
        if (!savedCollection) throw new Error("The collection could not be refreshed after saving.");
        collectionEditDrafts.set(collectionId, {
            name: String(savedCollection.name || ""),
            description: String(savedCollection.description || ""),
            coverFile: null,
            coverPreviewUrl: "",
            removeCover: false,
            addMovieIds: new Set()
        });
        expandedCollectionIds.delete(`picker:${collectionId}`);
        renderPersonalCollections();
        const savedChanges = [];
        if (movieIdsToAdd.length) savedChanges.push(`${movieIdsToAdd.length} ${movieIdsToAdd.length === 1 ? "movie" : "movies"} added`);
        if (coverChanged) savedChanges.push("cover updated");
        setCollectionStatus("");
        showCollectionToast(savedChanges.length ? `Collection saved. ${savedChanges.join(", ")}.` : "Collection details saved.");
    } catch (error) {
        setCollectionStatus(error.message, true);
        showCollectionToast(error.message, true);
    } finally {
        if (editForm.isConnected) {
            delete editForm.dataset.saving;
            refreshCollectionSaveButton(collectionId);
        }
    }
});

collectionList?.addEventListener("click", async event => {
    const collectionCard = event.target.closest(".personal-collection-card");
    const removeDraftMovieButton = event.target.closest("[data-remove-draft-movie]");
    const removeMovieButton = event.target.closest("[data-remove-collection-movie]");
    const deleteCollectionButton = event.target.closest("[data-delete-collection]");
    const addPickerButton = event.target.closest("[data-open-collection-picker]");
    const loadMorePickerButton = event.target.closest("[data-load-more-picker]");
    const openMovieButton = event.target.closest("[data-open-collection-movie]");
    if (addPickerButton) {
        const collectionId = addPickerButton.dataset.openCollectionPicker;
        const pickerKey = `picker:${collectionId}`;
        if (expandedCollectionIds.has(pickerKey)) {
            expandedCollectionIds.delete(pickerKey);
        } else {
            openCollectionPicker(collectionId);
        }
        renderPersonalCollections();
        if (expandedCollectionIds.has(pickerKey)) {
            void loadCollectionPickerMovies("", 1);
        }
        return;
    }
    if (loadMorePickerButton) {
        void loadCollectionPickerMovies(pickerSearchQuery, pickerSearchPage + 1, true);
        return;
    }
    if (openMovieButton) {
        const movie = collectionMovieLookup.get(
            normalizeCollectionMovieId(openMovieButton.dataset.openCollectionMovie)
        );
        if (movie) {
            openModal(movie);
        } else {
            setCollectionStatus("Movie details are unavailable.", true);
        }
        return;
    }
    if (collectionCard && !event.target.closest("button, form, select, input, a, .collection-picker")) {
        const collectionId = collectionCard.dataset.collectionId;
        if (expandedCollectionIds.has(collectionId)) {
            expandedCollectionIds.delete(collectionId);
            expandedCollectionIds.delete(`picker:${collectionId}`);
        } else {
            if (!beginCollectionEdit(collectionId)) return;
            scrollCollectionIntoView(collectionId);
        }
        renderPersonalCollections();
        return;
    }
    try {
        if (removeDraftMovieButton) {
            const collectionId = removeDraftMovieButton.closest("[data-collection-id]").dataset.collectionId;
            const draft = collectionEditDrafts.get(collectionId);
            if (!draft) return;
            draft.addMovieIds.delete(normalizeCollectionMovieId(removeDraftMovieButton.dataset.removeDraftMovie));
            renderPersonalCollections();
            refreshCollectionSaveButton(collectionId);
            showCollectionToast("Movie removed from collection draft.");
        } else if (removeMovieButton) {
            const collectionId = removeMovieButton.closest("[data-collection-id]").dataset.collectionId;
            await requestCollections("remove_movie", {
                collection_id: collectionId,
                movie_id: removeMovieButton.dataset.removeCollectionMovie
            });
            setCollectionStatus("");
            showCollectionToast("Movie removed from collection.");
        } else if (deleteCollectionButton) {
            const collection = deleteCollectionButton.closest("[data-collection-id]");
            const collectionId = deleteCollectionButton.dataset.deleteCollection;
            if (!window.confirm(`Delete “${collection.querySelector("h3").textContent}”? This cannot be undone.`)) return;
            await requestCollections("delete", { collection_id: deleteCollectionButton.dataset.deleteCollection });
            discardCollectionEdit(collectionId);
            expandedCollectionIds.delete(collectionId);
            setCollectionStatus("");
            showCollectionToast("Collection deleted.");
        }
    } catch (error) {
        setCollectionStatus(error.message, true);
        showCollectionToast(error.message, true);
    }
});

collectionList?.addEventListener("input", event => {
    const editForm = event.target.closest("[data-update-collection]");
    if (editForm) {
        const draft = collectionEditDrafts.get(editForm.dataset.updateCollection);
        if (draft && event.target.name === "name") draft.name = event.target.value;
        if (draft && event.target.name === "description") {
            draft.description = event.target.value;
            const counter = editForm.querySelector("[data-description-counter]");
            if (counter) counter.textContent = `${event.target.value.length}/200`;
        }
        refreshCollectionSaveButton(editForm.dataset.updateCollection);
    }

    const search = event.target.closest(".collection-picker-search");
    if (!search) return;
    const query = search.value.trim();

    clearTimeout(pickerSearchTimer);
    pickerSearchTimer = setTimeout(() => {
        void loadCollectionPickerMovies(query);
    }, 300);
});

collectionList?.addEventListener("change", event => {
    const editForm = event.target.closest("[data-update-collection]");
    const draft = editForm && collectionEditDrafts.get(editForm.dataset.updateCollection);
    if (editForm && event.target.name === "cover_image") {
        const file = event.target.files?.[0];
        if (!file || !draft) return;
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size < 1 || file.size > 2 * 1024 * 1024) {
            event.target.value = "";
            setCollectionStatus("Choose a JPG, PNG, or WebP image up to 2 MB.", true);
            return;
        }
        if (draft.coverPreviewUrl) URL.revokeObjectURL(draft.coverPreviewUrl);
        draft.coverFile = file;
        draft.coverPreviewUrl = URL.createObjectURL(file);
        draft.removeCover = false;
        renderPersonalCollections();
        setCollectionStatus("Cover selected. Save changes to upload it.");
        showCollectionToast("Cover selected. Save changes to upload it.");
        return;
    }

    const removeCoverCheckbox = event.target.closest("[data-remove-collection-cover]");
    if (removeCoverCheckbox && draft) {
        draft.removeCover = removeCoverCheckbox.checked;
        if (draft.removeCover) {
            draft.coverFile = null;
            if (draft.coverPreviewUrl) URL.revokeObjectURL(draft.coverPreviewUrl);
            draft.coverPreviewUrl = "";
        }
        renderPersonalCollections();
        return;
    }

    const checkbox = event.target.closest(".collection-picker-option input[type='checkbox']");
    if (!checkbox) return;
    const picker = checkbox.closest(".collection-picker");
    const collectionCard = checkbox.closest("[data-collection-id]");
    const pickerDraft = collectionCard && collectionEditDrafts.get(collectionCard.dataset.collectionId);
    if (!picker || !pickerDraft) return;

    if (!picker.hasAttribute("data-add-to-collection")) return;
    if (checkbox.checked) pickerDraft.addMovieIds.add(checkbox.value);
    else pickerDraft.addMovieIds.delete(checkbox.value);
    updateCollectionPickerSelectionCount(picker);
    refreshCollectionSaveButton(collectionCard.dataset.collectionId);
});

collectionList?.addEventListener("keydown", event => {
    if (event.target.matches(".collection-picker-search") && event.key === "Enter") {
        event.preventDefault();
    }
});

async function initializePersonalCollections() {
    if (!collectionList || !["plus", "ultimate"].includes(collectionPlan)) return;

    collectionList.innerHTML = '<p class="modal-muted">Loading collections...</p>';
    try {
        const [collectionResponse, moviesResponse] = await Promise.all([
            requestCollections("list", {}, false),
            fetch("../06 - Admin/admin_movies_api.php", {
                credentials: "same-origin",
                cache: "no-store",
                headers: { Accept: "application/json" }
            })
        ]);
        const moviesData = await moviesResponse.json();
        if (!moviesResponse.ok || !Array.isArray(moviesData.movies)) {
            throw new Error(moviesData.error || "Unable to load catalog movies.");
        }
        rememberCollectionMovies(moviesData.movies, true);

        const missingIds = [...new Set(personalCollections.flatMap(collection =>
            Array.isArray(collection.movie_ids) ? collection.movie_ids.map(normalizeCollectionMovieId) : []
        ))].filter(id => id && !collectionMovieLookup.has(id));
        let missingMovieDetails = false;
        const savedMovies = await Promise.all(missingIds.map(async id => {
            if (!/^\d+$/.test(id)) {
                missingMovieDetails = true;
                console.warn(`Collection movie ${id} is not available in the local catalog or TMDB.`);
                return null;
            }

            try {
                const parameters = new URLSearchParams({ type: "movie", movie_id: id });
                const response = await fetch(`tmdb_movies.php?${parameters.toString()}`, {
                    credentials: "same-origin",
                    cache: "no-store",
                    headers: { Accept: "application/json" }
                });
                const movie = await response.json();
                if (!response.ok || movie.error || !movie.id) {
                    throw new Error(movie.error || "Unable to load saved movie details.");
                }
                return movie;
            } catch (error) {
                missingMovieDetails = true;
                console.warn(`Unable to load collection movie ${id}:`, error);
                return null;
            }
        }));
        rememberCollectionMovies(savedMovies.filter(Boolean));
        renderPersonalCollections();
        if (missingMovieDetails) {
            setCollectionStatus("Some saved movie details could not be loaded.", true);
        } else if (collectionResponse.limit !== null && personalCollections.length >= collectionResponse.limit) {
            setCollectionLimitNotice(personalCollections.length, collectionResponse.limit);
        }
    } catch (error) {
        setCollectionStatus(error.message, true);
        collectionList.innerHTML = "";
    }
}

initializePersonalCollections();
