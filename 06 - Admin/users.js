const tableEl = document.getElementById("user-table");
const searchEl = document.getElementById("user-search");
const planFilter = document.getElementById("filter-plan");
const statusFilter = document.getElementById("filter-status");
const countEl = document.getElementById("user-count");

const editDialog = document.getElementById("edit-dialog");
const editForm = document.getElementById("edit-form");
const editSave = document.getElementById("edit-save");
const fields = {
    username: document.getElementById("edit-username"),
    email: document.getElementById("edit-email"),
    plan: document.getElementById("edit-plan"),
    period: document.getElementById("edit-period"),
    substatus: document.getElementById("edit-substatus")
};

let users = [];

function canonicalPlan(plan) {
    const key = String(plan || "").replace(/^CineMax\s*/i, "").trim().toLowerCase();
    return ({
        basic: "CineMax Basic",
        plus: "CineMax Plus",
        ultimate: "CineMax Ultimate"
    })[key] || "";
}

const planBadge = plan => {
    if (!plan) return '<span class="badge badge-basic">No plan</span>';
    const short = canonicalPlan(plan).replace("CineMax ", "") || plan;
    return `<span class="badge badge-${esc(short.toLowerCase())}">${esc(short)}</span>`;
};

const subscriptionBadge = status => {
    if (!status) return '<span class="muted">—</span>';
    const kind = status === "active" ? "ok" : "bad";
    return `<span class="badge badge-${kind}">${esc(status)}</span>`;
};

const accountBadge = status => {
    const kind = status === "active" ? "ok" : status === "suspended" ? "warn" : "bad";
    return `<span class="badge badge-${kind}">${esc(status)}</span>`;
};

function formatJoined(iso) {
    const date = iso ? new Date(iso) : null;
    return date && !Number.isNaN(date.getTime())
        ? date.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" })
        : "—";
}

function visibleUsers() {
    const query = searchEl.value.trim().toLowerCase();
    const plan = planFilter.value;
    const status = statusFilter.value;

    return users.filter(user => {
        if (query && !user.username.toLowerCase().includes(query) && !user.email.toLowerCase().includes(query)) {
            return false;
        }
        if (plan === "none" ? user.plan !== "" : plan && canonicalPlan(user.plan) !== canonicalPlan(plan)) return false;
        if (status && user.account_status !== status) return false;
        return true;
    });
}

function render() {
    const list = visibleUsers();
    countEl.textContent = `${list.length} of ${users.length} users`;

    if (!users.length) {
        tableEl.innerHTML = '<p class="empty" style="padding: 24px 20px">No one has registered yet.</p>';
        return;
    }

    if (!list.length) {
        tableEl.innerHTML = '<p class="empty" style="padding: 24px 20px">No users match these filters. Clear the search or choose "All".</p>';
        return;
    }

    tableEl.innerHTML = `
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">User</th>
                    <th scope="col">Plan</th>
                    <th scope="col">Plan status</th>
                    <th scope="col">Account status</th>
                    <th scope="col">Joined</th>
                    <th scope="col"><span style="display:block;text-align:right">Actions</span></th>
                </tr>
            </thead>
            <tbody>
                ${list.map(user => {
                    const active = user.account_status === "active";
                    return `
                    <tr>
                        <td>
                            <div class="person">
                                <span class="avatar">${user.profile_photo
                                    ? `<img src="${esc(user.profile_photo)}" alt="${esc(user.username)} profile photo">`
                                    : esc(user.username.charAt(0).toUpperCase() || "?")}</span>
                                <div><strong>${esc(user.username)}</strong><span>${esc(user.email)}</span></div>
                            </div>
                        </td>
                        <td>${planBadge(user.plan)}</td>
                        <td>${subscriptionBadge(user.subscription_status)}</td>
                        <td>${accountBadge(user.account_status)}</td>
                        <td>${esc(formatJoined(user.created_at))}</td>
                        <td>
                            <div class="actions">
                                <button type="button" class="button button-small" data-edit="${esc(user.username)}">Edit</button>
                                ${active
                                    ? `<button type="button" class="button button-small button-danger" data-status="suspended" data-user="${esc(user.username)}" title="Temporary block, for example for breaking the rules">Suspend</button>
                                       <button type="button" class="button button-small button-danger" data-status="deactivated" data-user="${esc(user.username)}" title="Close the account. Their data is kept">Deactivate</button>`
                                    : `<button type="button" class="button button-small" data-status="active" data-user="${esc(user.username)}" title="Let them sign in and use CineMax again">Reactivate</button>`}
                            </div>
                        </td>
                    </tr>`;
                }).join("")}
            </tbody>
        </table>`;
}

async function loadUsers() {
    try {
        const data = await adminApi("users_api.php");
        users = data.users;
        render();
    } catch (error) {
        tableEl.innerHTML = `<p class="empty" style="padding: 24px 20px; color: var(--danger)">${esc(error.message)}</p>`;
    }
}

/* ----- edit dialog ----- */

function syncPlanFields() {
    const plan = fields.plan.value;
    const free = plan === "CineMax Basic";

    fields.period.disabled = plan === "" || free;
    fields.substatus.disabled = plan === "";

    if (free) fields.period.value = "forever";
    if (plan !== "" && !free && fields.period.value === "forever") fields.period.value = "monthly";
}

function openEdit(username) {
    const user = users.find(item => item.username === username);
    if (!user) return;

    document.getElementById("edit-subtitle").textContent =
        user.payment_reference ? `Last payment: ${user.payment_reference}` : "No payment on file.";

    fields.username.value = user.username;
    fields.email.value = user.email;
    fields.plan.value = canonicalPlan(user.plan);
    fields.period.value = user.billing_period || "monthly";
    fields.substatus.value = user.subscription_status || "active";
    syncPlanFields();
    editDialog.showModal();
    fields.email.focus();
}

fields.plan.addEventListener("change", syncPlanFields);
document.getElementById("edit-cancel").addEventListener("click", () => editDialog.close());

editForm.addEventListener("submit", async event => {
    event.preventDefault();
    editSave.disabled = true;

    try {
        const data = await adminApi("users_api.php", {
            action: "update",
            username: fields.username.value,
            email: fields.email.value,
            plan: fields.plan.value,
            billing_period: fields.period.value,
            subscription_status: fields.substatus.value
        });

        users = data.users;
        render();
        editDialog.close();
        toast(`Saved changes for ${fields.username.value}.`);
    } catch (error) {
        toast(error.message, true);
    } finally {
        editSave.disabled = false;
    }
});

/* ----- row actions ----- */

const statusCopy = {
    suspended: {
        title: "Suspend this account?",
        body: "They'll be signed out and blocked from CineMax until you reactivate them. Their reviews and watchlist are kept.",
        label: "Suspend",
        done: "suspended"
    },
    deactivated: {
        title: "Deactivate this account?",
        body: "They'll be signed out and blocked from CineMax. Their data is kept, and you can reactivate the account later.",
        label: "Deactivate",
        done: "deactivated"
    },
    active: {
        title: "Reactivate this account?",
        body: "They'll be able to sign in and use CineMax again.",
        label: "Reactivate",
        done: "reactivated"
    }
};

tableEl.addEventListener("click", async event => {
    const editButton = event.target.closest("[data-edit]");
    if (editButton) {
        openEdit(editButton.dataset.edit);
        return;
    }

    const button = event.target.closest("[data-status]");
    if (!button || button.disabled) return;

    const username = button.dataset.user;
    const copy = statusCopy[button.dataset.status];

    const confirmed = await confirmAction({
        title: `${copy.title.replace("this account", username)}`,
        body: copy.body,
        confirmLabel: copy.label,
        danger: button.dataset.status !== "active"
    });
    if (!confirmed) return;

    button.disabled = true;

    try {
        const data = await adminApi("users_api.php", {
            action: "set_status",
            username,
            account_status: button.dataset.status
        });

        users = data.users;
        render();
        toast(`${username} was ${copy.done}.`);
    } catch (error) {
        button.disabled = false;
        toast(error.message, true);
    }
});

[searchEl, planFilter, statusFilter].forEach(control => control.addEventListener("input", render));

loadUsers();
