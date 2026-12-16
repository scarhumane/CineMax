
const watchlistPlan =
    document.querySelector(".profile-menu")?.dataset.accountPlan || "";

const WATCHLIST_LIMITS = { basic: 10, plus: 50 };

function createWatchlistCard(movie) {
    const title = escapeHTML(movie.title);

    return `
        <article class="movie-card">
            <a href="#"
               class="movie-open"
               data-open-movie="${escapeHTML(movie.id)}"
               aria-label="View details for ${title}">

                ${createPoster(movie)}

                <div class="movie-info">
                    <h3 title="${title}">${title}</h3>

                    <p class="movie-meta">
                        ${escapeHTML(movie.year || "N/A")}
                        ${(movie.genres || []).length
                            ? ` · ${escapeHTML(movie.genres.slice(0, 2).join(", "))}`
                            : ""}
                    </p>

                    <p class="movie-rating">★ ${formatRating(movie.rating)}</p>
                </div>
            </a>

            <button type="button"
                    class="remove-watchlist"
                    data-remove-watchlist="${escapeHTML(movie.id)}"
                    aria-label="Remove ${title} from Watchlist"
                    title="Remove from Watchlist">
                <i data-lucide="trash-2" aria-hidden="true"></i>
            </button>
        </article>
    `;
}

function updateWatchlistLimitLabel() {
    const label = $("watchlist-limit-label");
    if (!label) return;

    const limit = WATCHLIST_LIMITS[watchlistPlan] ?? null;
    const count = getWatchlist().length;

    if (limit === null) {
        label.textContent = `${count} ${count === 1 ? "movie" : "movies"} saved`;
        return;
    }

    const planName = watchlistPlan === "basic" ? "Basic" : "Plus";
    label.textContent = `${count} of ${limit} saved on your ${planName} plan`;
    label.classList.toggle("is-full", count >= limit);
}

/*
 * Replaces homepage.js's renderWatchlist (same name on purpose, so its
 * "watchlist:change" listener calls this version on this page).
 */
function renderWatchlist() {
    const container = $("watchlist-movies");
    const empty = $("empty-watchlist");

    if (!container) return;

    if (!watchlistLoaded) {
        container.innerHTML = `<p class="no-results watchlist-loading">Loading your watchlist...</p>`;
        if (empty) empty.hidden = true;
        return;
    }

    const saved = getWatchlist();

    register(saved);

    container.innerHTML = saved.map(createWatchlistCard).join("");

    if (empty) empty.hidden = saved.length > 0;

    updateWatchlistLimitLabel();
    refreshIcons();
}

/* UNDO TOAST */

function showWatchlistToast(message, { undo = null, isError = false } = {}) {
    let region = $("watchlist-toast-region");

    if (!region) {
        region = document.createElement("div");
        region.id = "watchlist-toast-region";
        region.className = "watchlist-toast-region";
        region.setAttribute("role", "status");
        region.setAttribute("aria-live", "polite");
        document.body.appendChild(region);
    }

    const toast = document.createElement("div");
    toast.className = `watchlist-toast${isError ? " watchlist-toast-error" : ""}`;

    const text = document.createElement("span");
    text.textContent = message;
    toast.appendChild(text);

    let timer = window.setTimeout(() => toast.remove(), 5000);

    if (undo) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "watchlist-toast-undo";
        button.textContent = "Undo";

        button.addEventListener("click", async () => {
            window.clearTimeout(timer);
            button.disabled = true;

            try {
                await sendWatchlistAction("add", undo);
                toast.remove();
            } catch (error) {
                text.textContent = error.message || "Unable to undo this removal.";
                toast.classList.add("watchlist-toast-error");
                button.remove();
                timer = window.setTimeout(() => toast.remove(), 5000);
            }
        });

        toast.appendChild(button);
    }

    region.appendChild(toast);
}

/*
 * Capture phase + stopImmediatePropagation, so homepage.js's own remove
 * handler does not also run (that would remove the movie twice).
 */
document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;

    const button = event.target.closest("[data-remove-watchlist]");
    if (!button) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const id = String(button.dataset.removeWatchlist);
    const position = getWatchlist().findIndex(movie => String(movie.id) === id);
    const movie = position < 0 ? null : getWatchlist()[position];

    if (!movie) return;

    button.disabled = true;

    removeFromWatchlist(id)
        .then(() => {
            showWatchlistToast("Removed from Watchlist", {
                undo: { movie, position }
            });
        })
        .catch(error => {
            console.error("Unable to remove movie:", error);
            showWatchlistToast(
                error.message || "Unable to update your watchlist. Please try again.",
                { isError: true }
            );
            if (button.isConnected) button.disabled = false;
        });
}, true);

/* FIRST PAINT + LOAD FAILURE */

renderWatchlist();

window.setTimeout(() => {
    const container = $("watchlist-movies");

    if (watchlistLoaded || !container) return;

    container.innerHTML = `
        <p class="no-results watchlist-loading">
            Your watchlist could not be loaded.
            <button type="button" class="watchlist-retry" data-retry-watchlist>Try again</button>
        </p>
    `;
}, 8000);

document.addEventListener("click", event => {
    if (!(event.target instanceof Element)) return;
    if (!event.target.closest("[data-retry-watchlist]")) return;

    renderWatchlist();
    loadWatchlist().catch(error => {
        console.error("Unable to load your watchlist:", error);
    });
});