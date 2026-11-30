const collectionList = document.getElementById("collections-list");
const collectionCreateForm = document.getElementById("collection-create-form");
const collectionStatus = document.getElementById("collections-status");
const collectionProfile = document.querySelector(".profile-menu");
const collectionPlan = collectionProfile?.dataset.accountPlan || "";
const collectionCsrf = collectionProfile?.dataset.csrfToken || "";
let personalCollections = [];
let collectionLimit = null;
let collectionMovies = [];
const expandedCollectionIds = new Set();
const editingCollectionIds = new Set();

function escapeCollectionText(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
}

function setCollectionStatus(message, isError = false) {
    if (!collectionStatus) return;
    collectionStatus.textContent = message;
    collectionStatus.classList.toggle("collection-status-error", isError);
}

async function requestCollections(action = "list", payload = {}) {
    const options = {
        method: action === "list" ? "GET" : "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" }
    };

    if (action !== "list") {
        options.headers["Content-Type"] = "application/json";
        options.headers["X-CSRF-Token"] = collectionCsrf;
        options.body = JSON.stringify({ action, ...payload });
    }

    const response = await fetch("collections_api.php", options);
    const data = await response.json();
    if (!response.ok || data.error || !Array.isArray(data.collections)) {
        throw new Error(data.error || "Unable to load personal collections.");
    }
    personalCollections = data.collections;
    collectionLimit = Number.isInteger(data.limit) ? data.limit : null;
    renderPersonalCollections();
    return data;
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

    collectionList.innerHTML = personalCollections.map(collection => {
        const ids = Array.isArray(collection.movie_ids) ? collection.movie_ids.map(String) : [];
        const movies = ids.map(id => collectionMovies.find(movie => String(movie.id) === id)).filter(Boolean);
        const posterMovie = movies.find(movie => String(movie.id) === String(collection.poster_movie_id || ""));
        const isExpanded = expandedCollectionIds.has(String(collection.id));
        const isEditing = editingCollectionIds.has(String(collection.id));
        const pickerOpen = expandedCollectionIds.has(`picker:${collection.id}`);
        const removePickerOpen = expandedCollectionIds.has(`remove-picker:${collection.id}`);
        const visibleMovies = isExpanded ? movies : movies.slice(0, movies.length > 6 ? 5 : 6);
        const remainingMovies = Math.max(0, movies.length - visibleMovies.length);
        const options = collectionMovies
            .filter(movie => !ids.includes(String(movie.id)))
            .map(movie => `<label class="collection-picker-option" data-movie-search="${escapeCollectionText(movie.title.toLowerCase())}"><input type="checkbox" name="movie_ids[]" value="${escapeCollectionText(movie.id)}"><span>${escapeCollectionText(movie.title)}</span></label>`)
            .join("");
        const removeOptions = movies
            .map(movie => `<label class="collection-picker-option" data-movie-search="${escapeCollectionText(movie.title.toLowerCase())}"><input type="checkbox" name="movie_ids[]" value="${escapeCollectionText(movie.id)}"><span>${escapeCollectionText(movie.title)}</span></label>`)
            .join("");
        const editDetails = isEditing
            ? `<form class="collection-details-form" data-update-collection="${escapeCollectionText(collection.id)}">
                <label>Title<input name="name" maxlength="40" value="${escapeCollectionText(collection.name)}" required></label>
                ${collectionPlan === "ultimate" ? `<label>Description<textarea name="description" maxlength="240" rows="2" placeholder="Add a short description">${escapeCollectionText(collection.description || "")}</textarea></label>
                <label>Collection poster<select name="poster_movie_id">
                    <option value="">Use default poster</option>
                    ${movies.map(movie => `<option value="${escapeCollectionText(movie.id)}"${String(movie.id) === String(collection.poster_movie_id || "") ? " selected" : ""}>${escapeCollectionText(movie.title)}</option>`).join("")}
                </select></label>` : ""}
                <div class="collection-edit-actions">
                    ${collectionMovies.some(movie => !ids.includes(String(movie.id))) ? `<button type="button" class="collection-add-toggle" data-open-collection-picker="${escapeCollectionText(collection.id)}">${pickerOpen ? "Close add movies" : "Add movies"}</button>` : ""}
                    ${movies.length ? `<button type="button" class="collection-remove-toggle" data-open-remove-picker="${escapeCollectionText(collection.id)}">${removePickerOpen ? "Close remove movies" : "Remove movies"}</button>` : ""}
                </div>
                <button type="submit" class="collection-picker-submit">Save changes</button>
            </form>`
            : "";

        return `
            <article class="personal-collection-card${isExpanded ? " collection-expanded" : ""}" data-collection-id="${escapeCollectionText(collection.id)}" title="Click to ${isExpanded ? "collapse" : "view"} this collection">
                ${posterMovie?.poster ? `<img class="personal-collection-cover" src="${escapeCollectionText(posterMovie.poster)}" alt="${escapeCollectionText(collection.name)} collection poster" loading="lazy">` : ""}
                <div class="personal-collection-heading">
                    <div>
                        <h3>${escapeCollectionText(collection.name)}</h3>
                        <p>${ids.length} ${ids.length === 1 ? "movie" : "movies"}</p>
                        ${collection.description ? `<p class="personal-collection-description">${escapeCollectionText(collection.description)}</p>` : ""}
                    </div>
                    <div class="collection-heading-actions">
                        <button type="button" class="collection-edit-toggle" data-toggle-collection-edit="${escapeCollectionText(collection.id)}">${isEditing ? "Done" : "Edit"}</button>
                        <button type="button" class="collection-delete-button" data-delete-collection="${escapeCollectionText(collection.id)}">Delete</button>
                    </div>
                </div>
                ${editDetails}
                ${pickerOpen ? `<form class="collection-picker" data-add-to-collection="${escapeCollectionText(collection.id)}">
                    <input class="collection-picker-search" type="search" placeholder="Search catalog movies..." aria-label="Search movies to add" autocomplete="off">
                    <div class="collection-picker-options">${options || '<p class="modal-muted">All catalog movies are already in this collection.</p>'}</div>
                    <button type="submit" class="collection-picker-submit">Add selected movies</button>
                </form>` : ""}
                ${removePickerOpen ? `<form class="collection-picker" data-remove-from-collection="${escapeCollectionText(collection.id)}">
                    <input class="collection-picker-search" type="search" placeholder="Search movies in this collection..." aria-label="Search movies to remove" autocomplete="off">
                    <div class="collection-picker-options">${removeOptions || '<p class="modal-muted">This collection is empty.</p>'}</div>
                    <button type="submit" class="collection-picker-remove-submit">Remove selected movies</button>
                </form>` : ""}
                <div class="personal-collection-movies">
                    ${visibleMovies.length ? visibleMovies.map(movie => `
                        <div class="personal-collection-movie">
                            ${movie.poster ? `<img class="personal-collection-poster" src="${escapeCollectionText(movie.poster)}" alt="${escapeCollectionText(movie.title)} poster" loading="lazy">` : '<div class="personal-collection-poster poster-placeholder" aria-hidden="true"></div>'}
                            <div class="personal-collection-movie-info">
                                <span>${escapeCollectionText(movie.title)}</span>
                            </div>
                        </div>
                    `).join("") : '<p class="modal-muted">No movies in this collection yet.</p>'}
                    ${remainingMovies ? `<div class="personal-collection-more" aria-label="${remainingMovies} more movies">+${remainingMovies} more</div>` : ""}
                </div>
            </article>
        `;
    }).join("");
}

collectionCreateForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const input = collectionCreateForm.elements.name;
    const button = collectionCreateForm.querySelector('[type="submit"]');
    if (button) button.disabled = true;
    try {
        await requestCollections("create", { name: input.value.trim() });
        collectionCreateForm.reset();
        setCollectionStatus("Collection created.");
    } catch (error) {
        setCollectionStatus(error.message, true);
    } finally {
        if (button) button.disabled = false;
    }
});

collectionList?.addEventListener("submit", async event => {
    const editForm = event.target.closest("[data-update-collection]");
    const form = event.target.closest("[data-add-to-collection]");
    const removeForm = event.target.closest("[data-remove-from-collection]");
    if (editForm) {
        event.preventDefault();
        const button = editForm.querySelector('[type="submit"]');
        if (button) button.disabled = true;
        try {
            await requestCollections("update", {
                collection_id: editForm.dataset.updateCollection,
                name: editForm.elements.name.value.trim(),
                description: editForm.elements.description?.value.trim() || "",
                poster_movie_id: editForm.elements.poster_movie_id?.value || ""
            });
            setCollectionStatus("Collection details saved.");
        } catch (error) {
            setCollectionStatus(error.message, true);
        } finally {
            if (button?.isConnected) button.disabled = false;
        }
        return;
    }
    if (!form && !removeForm) return;
    event.preventDefault();
    const activeForm = form || removeForm;
    const selectedMovieIds = [...activeForm.querySelectorAll('input[name="movie_ids[]"]:checked')].map(input => input.value);
    if (!selectedMovieIds.length) {
        setCollectionStatus(`Select at least one movie to ${removeForm ? "remove" : "add"}.`, true);
        return;
    }
    const button = activeForm.querySelector('[type="submit"]');
    if (button) button.disabled = true;
    try {
        const collectionId = removeForm ? removeForm.dataset.removeFromCollection : form.dataset.addToCollection;
        for (const movieId of selectedMovieIds) {
            await requestCollections(removeForm ? "remove_movie" : "add_movie", {
                collection_id: collectionId,
                movie_id: movieId
            });
        }
        expandedCollectionIds.delete(`${removeForm ? "remove-picker" : "picker"}:${collectionId}`);
        renderPersonalCollections();
        setCollectionStatus(`${selectedMovieIds.length} ${selectedMovieIds.length === 1 ? "movie" : "movies"} ${removeForm ? "removed from" : "added to"} collection.`);
    } catch (error) {
        setCollectionStatus(error.message, true);
    } finally {
        if (button?.isConnected) button.disabled = false;
    }
});

collectionList?.addEventListener("click", async event => {
    const collectionCard = event.target.closest(".personal-collection-card");
    const removeMovieButton = event.target.closest("[data-remove-collection-movie]");
    const deleteCollectionButton = event.target.closest("[data-delete-collection]");
    const editCollectionButton = event.target.closest("[data-toggle-collection-edit]");
    const addPickerButton = event.target.closest("[data-open-collection-picker]");
    const removePickerButton = event.target.closest("[data-open-remove-picker]");
    if (editCollectionButton) {
        const collectionId = editCollectionButton.dataset.toggleCollectionEdit;
        if (editingCollectionIds.has(collectionId)) editingCollectionIds.delete(collectionId);
        else {
            editingCollectionIds.add(collectionId);
            expandedCollectionIds.add(collectionId);
        }
        renderPersonalCollections();
        return;
    }
    if (addPickerButton) {
        const pickerKey = `picker:${addPickerButton.dataset.openCollectionPicker}`;
        if (expandedCollectionIds.has(pickerKey)) expandedCollectionIds.delete(pickerKey);
        else expandedCollectionIds.add(pickerKey);
        renderPersonalCollections();
        return;
    }
    if (removePickerButton) {
        const pickerKey = `remove-picker:${removePickerButton.dataset.openRemovePicker}`;
        if (expandedCollectionIds.has(pickerKey)) expandedCollectionIds.delete(pickerKey);
        else expandedCollectionIds.add(pickerKey);
        renderPersonalCollections();
        return;
    }
    if (collectionCard && !event.target.closest("button, form, select, input, a")) {
        const collectionId = collectionCard.dataset.collectionId;
        if (editingCollectionIds.has(collectionId)) return;
        if (expandedCollectionIds.has(collectionId)) expandedCollectionIds.delete(collectionId);
        else expandedCollectionIds.add(collectionId);
        renderPersonalCollections();
        return;
    }
    try {
        if (removeMovieButton) {
            await requestCollections("remove_movie", {
                collection_id: removeMovieButton.closest("[data-collection-id]").dataset.collectionId,
                movie_id: removeMovieButton.dataset.removeCollectionMovie
            });
            setCollectionStatus("Movie removed from collection.");
        } else if (deleteCollectionButton) {
            const collection = deleteCollectionButton.closest("[data-collection-id]");
            if (!window.confirm(`Delete “${collection.querySelector("h3").textContent}”?`)) return;
            await requestCollections("delete", { collection_id: deleteCollectionButton.dataset.deleteCollection });
            setCollectionStatus("Collection deleted.");
        }
    } catch (error) {
        setCollectionStatus(error.message, true);
    }
});

collectionList?.addEventListener("input", event => {
    const search = event.target.closest(".collection-picker-search");
    if (!search) return;
    const query = search.value.trim().toLowerCase();
    search.closest(".collection-picker").querySelectorAll(".collection-picker-option").forEach(option => {
        option.hidden = query !== "" && !option.dataset.movieSearch.includes(query);
    });
});

async function initializePersonalCollections() {
    if (!collectionList || !["plus", "ultimate"].includes(collectionPlan)) return;

    collectionList.innerHTML = '<p class="modal-muted">Loading collections...</p>';
    try {
        const [collectionResponse, moviesResponse] = await Promise.all([
            requestCollections("list"),
            fetch("../06 - Admin/admin_movies_api.php", { credentials: "same-origin", cache: "no-store" })
        ]);
        const moviesData = await moviesResponse.json();
        collectionMovies = Array.isArray(moviesData.movies) ? moviesData.movies.map(movie => ({
            ...movie,
            id: String(movie.id),
            title: String(movie.title || "Untitled")
        })) : [];
        if (!moviesResponse.ok) throw new Error(moviesData.error || "Unable to load catalog movies.");
        renderPersonalCollections();
        if (collectionResponse.limit !== null && personalCollections.length >= collectionResponse.limit) {
            setCollectionStatus("You’ve reached the personal collection limit for your plan.");
        }
    } catch (error) {
        setCollectionStatus(error.message, true);
        collectionList.innerHTML = "";
    }
}

initializePersonalCollections();
