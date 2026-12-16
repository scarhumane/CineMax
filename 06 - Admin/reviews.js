const API = "admin_reviews_api.php";
let reviews = [];
let flags = { users: [], titles: [] };

const rows = document.getElementById("review-rows");
const search = document.getElementById("review-search");
const filter = document.getElementById("review-filter");
const count = document.getElementById("review-count");

function when(iso) {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });
}

function renderFlags() {
    const users = document.getElementById("flag-users");
    const titles = document.getElementById("flag-titles");

    if (!flags.users.length && !flags.titles.length) {
        users.innerHTML = '<p class="empty">Nothing suspicious right now.</p>';
        titles.innerHTML = "";
        return;
    }

    users.innerHTML = flags.users.map(u => `
        <div class="person flag-row">
            <div>
                <strong>${esc(u.username || u.name || "Unknown user")}</strong>
                <span>${u.reasons.map(esc).join(" · ")}</span>
            </div>
            <button class="button button-small button-danger" data-purge="${esc(u.user_key)}"
                    data-name="${esc(u.username || u.name || "this user")}">
                Delete all their reviews
            </button>
        </div>`).join("");

    titles.innerHTML = flags.titles.map(t => `
        <p class="flag-title">
            <span class="badge badge-warn">Spike</span>
            <strong>${esc(t.title)}</strong>
            <span class="muted">${t.count} one-star reviews in the last 24 hours</span>
        </p>`).join("");
}

function renderRows() {
    const q = search.value.trim().toLowerCase();
    const low = filter.value === "low";

    const list = reviews.filter(r =>
        (!low || r.rating <= 1) &&
        (!q || [r.title, r.username, r.name, r.text].some(v => String(v).toLowerCase().includes(q)))
    );

    count.textContent = `${list.length} shown`;

    if (!list.length) {
        rows.innerHTML = '<tr><td colspan="6" class="empty empty-slim">No reviews found.</td></tr>';
        return;
    }

    rows.innerHTML = list.map(r => `
        <tr>
            <td>${esc(r.title)}</td>
            <td>${renderReviewUser(r)}</td>
            <td><span class="badge ${r.rating <= 1 ? "badge-bad" : r.rating >= 4 ? "badge-ok" : "badge-warn"}">${r.rating} / 5</span></td>
            <td class="text-cell">${esc(r.text)}</td>
            <td class="mono">${esc(when(r.created))}</td>
            <td>
                <div class="actions">
                    <button class="button button-small button-danger"
                            data-del="${esc(r.id)}" data-kind="${esc(r.kind)}" data-title="${esc(r.title_id)}">
                        Delete
                    </button>
                </div>
            </td>
        </tr>`).join("");
}

function renderReviewUser(review) {
        const name = String(review.username || review.name || "Unknown");
        const initial = name.trim().charAt(0).toUpperCase() || "U";
        const avatar = review.profile_photo
            ? `<img class="review-user-avatar" src="${esc(review.profile_photo)}" alt="">`
            : `<span class="review-user-avatar review-user-avatar-fallback" aria-hidden="true">${esc(initial)}</span>`;

        return `<div class="review-user">${avatar}<span>${esc(name)}</span></div>`;
}

async function load() {
    try {
        const data = await adminApi(API);
        reviews = data.reviews;
        flags = data.flags;
        renderFlags();
        renderRows();
    } catch (error) {
        toast(error.message, true);
    }
}

document.addEventListener("click", async event => {
    const del = event.target.closest("[data-del]");
    const purge = event.target.closest("[data-purge]");

    if (del) {
        const ok = await confirmAction({
            title: "Delete this review?",
            body: "This cannot be undone.",
            confirmLabel: "Delete",
            danger: true,
        });
        if (!ok) return;

        try {
            await adminApi(API, {
                action: "delete",
                id: del.dataset.del,
                kind: del.dataset.kind,
                title_id: del.dataset.title,
            });
            toast("Review deleted.");
            load();
        } catch (error) {
            toast(error.message, true);
        }
    }

    if (purge) {
        const ok = await confirmAction({
            title: "Delete all reviews by " + purge.dataset.name + "?",
            body: "Every review this user wrote, on every movie, will be removed.",
            confirmLabel: "Delete all",
            danger: true,
        });
        if (!ok) return;

        try {
            const result = await adminApi(API, { action: "delete_user_reviews", user_key: purge.dataset.purge });
            toast(result.removed + " reviews deleted.");
            load();
        } catch (error) {
            toast(error.message, true);
        }
    }
});

search.addEventListener("input", renderRows);
filter.addEventListener("change", renderRows);

load();
