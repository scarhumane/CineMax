const SETTINGS_API = "admin_settings_api.php";

let state = null;

const $ = id => document.getElementById(id);

/* ----- tabs ----- */

function showTab(name) {
    document.querySelectorAll("[data-tab]").forEach(button => {
        button.classList.toggle("button-primary", button.dataset.tab === name);
        button.setAttribute("aria-selected", String(button.dataset.tab === name));
    });
    document.querySelectorAll("[data-panel]").forEach(panel => {
        panel.hidden = panel.dataset.panel !== name;
    });

    if (name === "errors") refreshErrors();
}

document.querySelectorAll("[data-tab]").forEach(button =>
    button.addEventListener("click", () => showTab(button.dataset.tab))
);

/* ----- fill and render ----- */

function fillPlatform() {
    const { maintenance, signups_enabled, prices } = state.settings;

    $("maint-enabled").value = maintenance.enabled ? "on" : "off";
    $("maint-message").value = maintenance.message;
    $("signups").value = signups_enabled ? "open" : "closed";
    $("grace-days").value = state.settings.billing_grace_days;
    $("price-plus-monthly").value = prices["CineMax Plus"].monthly;
    $("price-plus-yearly").value = prices["CineMax Plus"].yearly;
    $("price-ultimate-monthly").value = prices["CineMax Ultimate"].monthly;
    $("price-ultimate-yearly").value = prices["CineMax Ultimate"].yearly;
}

function fillBanner() {
    $("banner-enabled").value = state.settings.banner.enabled ? "on" : "off";
    $("banner-text").value = state.settings.banner.text;
}

function renderErrors() {
    const errors = state.errors;
    const updated = new Date().toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", second: "2-digit" });
    $("error-count").textContent = errors.length
        ? `${errors.length} latest · updated ${updated}`
        : `Updated ${updated}`;

    if (!errors.length) {
        $("error-table").innerHTML = '<p class="empty empty-pad">No errors logged. Nice.</p>';
        return;
    }

    $("error-table").innerHTML = `
        <table class="table">
            <thead><tr><th scope="col">Time</th><th scope="col">Message</th></tr></thead>
            <tbody>
                ${errors.map(item => `
                    <tr>
                        <td class="mono log-time">${esc(item.time)}</td>
                        <td class="mono log-message">${esc(item.message)}</td>
                    </tr>`).join("")}
            </tbody>
        </table>`;
}

function renderPeople() {
    const people = state.people;
    const admins = people.filter(person => person.role === "admin").length;
    $("people-count").textContent = `${admins} admin${admins === 1 ? "" : "s"} · ${people.length} accounts`;

    $("people-table").innerHTML = `
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">Account</th>
                    <th scope="col">Role</th>
                    <th scope="col"><span class="th-right">Actions</span></th>
                </tr>
            </thead>
            <tbody>
                ${people.map(person => {
                    const isMe = person.username.toLowerCase() === state.me.toLowerCase();
                    const isAdmin = person.role === "admin";

                    return `
                    <tr>
                        <td>
                            <div class="person"><div>
                                <strong>${esc(person.username)}</strong>
                                <span>${esc(person.email)}</span>
                            </div></div>
                        </td>
                        <td><span class="badge ${isAdmin ? "badge-ultimate" : "badge-basic"}">${isAdmin ? "Admin" : "Member"}</span></td>
                        <td>
                            <div class="actions">
                                ${isMe
                                    ? '<span class="muted">You</span>'
                                    : `<button type="button" class="button button-small ${isAdmin ? "button-danger" : ""}"
                                               data-role="${isAdmin ? "user" : "admin"}" data-user="${esc(person.username)}">
                                           ${isAdmin ? "Make member" : "Make admin"}
                                       </button>`}
                            </div>
                        </td>
                    </tr>`;
                }).join("")}
            </tbody>
        </table>`;
}

function show(payload) {
    state = payload;
    fillPlatform();
    fillBanner();
    renderErrors();
    renderPeople();
}

async function load() {
    try {
        show(await adminApi(SETTINGS_API));
    } catch (error) {
        toast(error.message, true);
    }
}

let refreshingErrors = false;

async function refreshErrors() {
    if (!state || refreshingErrors) return false;
    refreshingErrors = true;

    try {
        const data = await adminApi(SETTINGS_API);
        state.errors = data.errors;
        renderErrors();
        return true;
    } catch (error) {
        return false;
    } finally {
        refreshingErrors = false;
    }
}

// Update the list by itself every 10 seconds while the System errors tab is open
setInterval(() => {
    const panel = document.querySelector('[data-panel="errors"]');

    if (panel && !panel.hidden && !document.hidden) refreshErrors();
}, 10000);

async function send(payload, button, message) {
    button.disabled = true;

    try {
        show(await adminApi(SETTINGS_API, payload));
        toast(message);
    } catch (error) {
        toast(error.message, true);
    } finally {
        button.disabled = false;
    }
}

/* ----- platform ----- */

$("platform-form").addEventListener("submit", event => {
    event.preventDefault();

    send({
        action: "save_platform",
        maintenance_enabled: $("maint-enabled").value === "on",
        maintenance_message: $("maint-message").value,
        signups_enabled: $("signups").value === "open",
        billing_grace_days: Number($("grace-days").value),
        prices: {
            "CineMax Plus": {
                monthly: Number($("price-plus-monthly").value),
                yearly: Number($("price-plus-yearly").value)
            },
            "CineMax Ultimate": {
                monthly: Number($("price-ultimate-monthly").value),
                yearly: Number($("price-ultimate-yearly").value)
            }
        }
    }, $("platform-save"), "Platform settings saved.");
});

/* ----- homepage ----- */

$("banner-form").addEventListener("submit", event => {
    event.preventDefault();

    send({
        action: "save_banner",
        enabled: $("banner-enabled").value === "on",
        text: $("banner-text").value
    }, $("banner-save"), "Announcement saved.");
});

/* ----- errors ----- */

$("errors-refresh").addEventListener("click", async () => {
    const ok = await refreshErrors();
    toast(ok ? "Error list refreshed." : "Couldn't refresh the error list.", !ok);
});

$("errors-clear").addEventListener("click", async () => {
    const clearButton = $("errors-clear");

    const confirmed = await confirmAction({
        title: "Clear the error log?",
        body: "All saved errors will be removed. This can't be undone.",
        confirmLabel: "Clear log",
        danger: true
    });
    if (!confirmed) return;

    send({ action: "clear_errors" }, clearButton, "Error log cleared.");
});

/* ----- access ----- */

$("people-table").addEventListener("click", async event => {
    const button = event.target.closest("[data-role]");
    if (!button || button.disabled) return;

    const makeAdmin = button.dataset.role === "admin";
    const user = button.dataset.user;

    const confirmed = await confirmAction({
        title: makeAdmin ? `Make ${user} an admin?` : `Remove admin access from ${user}?`,
        body: makeAdmin
            ? "Admins can open this dashboard and change anything in it."
            : "They will no longer be able to open the admin dashboard.",
        confirmLabel: makeAdmin ? "Make admin" : "Make member",
        danger: true
    });
    if (!confirmed) return;

    send({ action: "set_role", username: user, role: button.dataset.role }, button,
        makeAdmin ? `${user} is now an admin.` : `${user} is now a member.`);
});

load();