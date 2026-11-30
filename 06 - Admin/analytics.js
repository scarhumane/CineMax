const ANALYTICS_API = "admin_analytics_api.php";

function when(iso) {
    const date = new Date(iso);
    return isNaN(date) ? "" : date.toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });
}

function renderChart(daily, types) {
    const chart = document.getElementById("activity-chart");
    const total = daily.reduce((sum, day) => sum + day.count, 0);

    if (!total) {
        chart.innerHTML = '<p class="empty">No member activity recorded yet. It appears here as members log in, review, and save movies.</p>';
    } else {
        const max = Math.max(1, ...daily.map(day => day.count));

        chart.innerHTML = daily.map(day => `
            <div class="bar-row bar-row-compact" title="${esc(day.date)}: ${day.count}">
                <span class="muted">${esc(new Date(day.date + "T12:00:00").toLocaleDateString("en-PH", { month: "short", day: "numeric" }))}</span>
                <progress class="bar-progress" max="${max}" value="${day.count}"></progress>
                <span class="bar-count">${day.count}</span>
            </div>`).join("");
    }

    document.getElementById("type-list").innerHTML = types.length
        ? types.map(item => `<p class="type-line"><strong>${item.count}</strong> <span class="muted">${esc(item.label)}</span></p>`).join("")
        : "";
}

function renderRecent(recent) {
    const feed = document.getElementById("recent-feed");

    if (!recent.length) {
        feed.innerHTML = '<p class="empty">Nothing yet.</p>';
        return;
    }

    feed.innerHTML = `
        <ul class="feed">
            ${recent.map(item => `
                <li>
                    <strong>${esc(item.user || "A member")}</strong> ${esc(item.action)}
                    <time datetime="${esc(item.t)}">${esc(when(item.t))}</time>
                </li>`).join("")}
        </ul>`;
}

function renderPopular(popular) {
    const table = document.getElementById("popular-table");

    if (!popular.length) {
        table.innerHTML = '<p class="empty empty-pad">No reviews or watchlist saves yet.</p>';
        return;
    }

    table.innerHTML = `
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">#</th>
                    <th scope="col">Movie</th>
                    <th scope="col">Reviews</th>
                    <th scope="col">Average</th>
                    <th scope="col">Watchlist saves</th>
                </tr>
            </thead>
            <tbody>
                ${popular.map((movie, index) => `
                    <tr>
                        <td class="muted">${index + 1}</td>
                        <td><strong>${esc(movie.title)}</strong></td>
                        <td>${movie.reviews}</td>
                        <td>${movie.reviews ? esc(movie.average) + " / 5" : '<span class="muted">—</span>'}</td>
                        <td>${movie.saved}</td>
                    </tr>`).join("")}
            </tbody>
        </table>`;
}

async function loadAnalytics() {
    try {
        const data = await adminApi(ANALYTICS_API);
        renderChart(data.daily, data.types);
        renderRecent(data.recent);
        renderPopular(data.popular);
    } catch (error) {
        toast(error.message, true);
        document.getElementById("activity-chart").innerHTML = `<p class="empty empty-error">${esc(error.message)}</p>`;
    }
}

/* ----- report ----- */

const fromInput = document.getElementById("report-from");
const toInput = document.getElementById("report-to");
const reportLink = document.getElementById("report-link");

function isoDate(date) {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function updateReportLink() {
    reportLink.href = `${ANALYTICS_API}?report=csv&from=${encodeURIComponent(fromInput.value)}&to=${encodeURIComponent(toInput.value)}`;
}

reportLink.addEventListener("click", event => {
    if (!fromInput.value || !toInput.value || fromInput.value > toInput.value) {
        event.preventDefault();
        toast("Choose a valid date range first.", true);
    }
});

const today = new Date();
const monthAgo = new Date(today.getTime() - 29 * 86400000);
fromInput.value = isoDate(monthAgo);
toInput.value = isoDate(today);
fromInput.addEventListener("input", updateReportLink);
toInput.addEventListener("input", updateReportLink);
updateReportLink();

loadAnalytics();