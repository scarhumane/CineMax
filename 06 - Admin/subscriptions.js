const SUBS_API = "admin_subscriptions_api.php";

let members = [];
let payments = [];
let stats = null;

const statStrip = document.getElementById("stat-strip");
const planTable = document.getElementById("plan-table");
const memberTable = document.getElementById("member-table");
const memberCount = document.getElementById("member-count");
const paymentTable = document.getElementById("payment-table");
const paymentCount = document.getElementById("payment-count");

const memberSearch = document.getElementById("member-search");
const filterPlan = document.getElementById("filter-plan");
const filterStatus = document.getElementById("filter-status");
const paymentSearch = document.getElementById("payment-search");

const planDialog = document.getElementById("plan-dialog");
const planForm = document.getElementById("plan-form");
const planUsername = document.getElementById("plan-username");
const planPlan = document.getElementById("plan-plan");
const planPeriod = document.getElementById("plan-period");
const planStatus = document.getElementById("plan-status");
const planSave = document.getElementById("plan-save");

const peso = amount => "₱" + Number(amount || 0).toLocaleString("en-PH", { maximumFractionDigits: 0 });

function shortPlan(plan) {
    return plan ? plan.replace("CineMax ", "") : "No plan";
}

function planBadge(plan) {
    if (!plan) return '<span class="badge badge-basic">No plan</span>';

    const kind = plan.toLowerCase().includes("ultimate") ? "ultimate" : plan.toLowerCase().includes("plus") ? "plus" : "basic";
    return `<span class="badge badge-${kind}">${esc(shortPlan(plan))}</span>`;
}

function statusBadge(status) {
    if (!status) return '<span class="muted">—</span>';

    const kind = status === "active" ? "ok" : status === "cancelled" ? "warn" : "bad";
    return `<span class="badge badge-${kind}">${esc(status.charAt(0).toUpperCase() + status.slice(1))}</span>`;
}

function dateText(iso, withTime = false) {
    const date = new Date(iso);
    if (!iso || isNaN(date)) return "—";

    return date.toLocaleString("en-PH", {
        timeZone: "Asia/Manila",
        dateStyle: "medium",
        ...(withTime ? { timeStyle: "short" } : {})
    });
}

/* ----- statistics ----- */

function renderStats() {
    const plans = Object.values(stats.plans);
    const active = plans.reduce((sum, plan) => sum + plan.active, 0);

    const cells = [
        [active, "Active subscriptions", "Across all plans"],
        [peso(stats.monthly_value), "Monthly value", "Estimate from active plans"],
        [peso(stats.revenue_month), "Revenue this month", "From payment records"],
        [peso(stats.revenue_total), "Total revenue", stats.payment_count + " payments"],
        [stats.new_this_month, "New this month", "First subscribed this month"]
    ];

    statStrip.innerHTML = cells.map(([value, label, note]) => `
        <div class="ticket-cell">
            <span class="ticket-value">${esc(value)}</span>
            <span class="ticket-label">${esc(label)}</span>
            <span class="ticket-note">${esc(note)}</span>
        </div>`).join("");

    planTable.innerHTML = `
        <table class="table">
            <thead>
                <tr><th scope="col">Plan</th><th scope="col">Active</th><th scope="col">Cancelled</th><th scope="col">Expired</th></tr>
            </thead>
            <tbody>
                ${Object.entries(stats.plans).map(([plan, count]) => `
                    <tr>
                        <td>${planBadge(plan)}</td>
                        <td>${count.active}</td>
                        <td>${count.cancelled}</td>
                        <td>${count.expired}</td>
                    </tr>`).join("")}
            </tbody>
        </table>`;
}

/* ----- subscribers ----- */

function dueCell(member) {
    if (!member.next_charge) return '<span class="muted">—</span>';

    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
    const overdue = member.subscription_status === "active" && member.next_charge < today;

    return esc(dateText(member.next_charge)) + (overdue ? ' <span class="badge badge-warn">Overdue</span>' : "");
}

function renderMembers() {
    const query = memberSearch.value.trim().toLowerCase();

    const list = members.filter(member => {
        if (query && !member.username.toLowerCase().includes(query) && !member.email.toLowerCase().includes(query)) return false;
        if (filterPlan.value === "none" && member.plan !== "") return false;
        if (filterPlan.value && filterPlan.value !== "none" && member.plan !== filterPlan.value) return false;
        if (filterStatus.value && member.subscription_status !== filterStatus.value) return false;
        return true;
    });

    memberCount.textContent = `${list.length} of ${members.length} members`;

    if (!list.length) {
        memberTable.innerHTML = '<p class="empty empty-pad">No members match these filters.</p>';
        return;
    }

    memberTable.innerHTML = `
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">Member</th>
                    <th scope="col">Plan</th>
                    <th scope="col">Billing</th>
                    <th scope="col">Status</th>
                    <th scope="col">Subscribed</th>
                    <th scope="col">Next payment</th>
                    <th scope="col"><span class="th-right">Actions</span></th>
                </tr>
            </thead>
            <tbody>
                ${list.map(member => `
                    <tr>
                        <td>
                            <div class="person">
                                <div>
                                    <strong>${esc(member.username)}</strong>
                                    <span>${esc(member.email)}</span>
                                </div>
                                ${member.account_status !== "active" ? `<span class="badge badge-bad">${esc(member.account_status)}</span>` : ""}
                            </div>
                        </td>
                        <td>${planBadge(member.plan)}</td>
                        <td>${esc(member.billing_period ? member.billing_period.charAt(0).toUpperCase() + member.billing_period.slice(1) : "—")}</td>
                        <td>${statusBadge(member.subscription_status)}</td>
                        <td class="muted">${esc(dateText(member.subscribed_at))}</td>
                        <td>${dueCell(member)}</td>
                        <td>
                            <div class="actions">
                                <button type="button" class="button button-small" data-edit="${esc(member.username)}">Change plan</button>
                            </div>
                        </td>
                    </tr>`).join("")}
            </tbody>
        </table>`;
}

/* ----- payments ----- */

function renderPayments() {
    const query = paymentSearch.value.trim().toLowerCase();

    const list = payments.filter(payment =>
        !query || [payment.username, payment.email, payment.reference, payment.customer]
            .some(value => String(value || "").toLowerCase().includes(query))
    );

    paymentCount.textContent = `${list.length} shown (latest ${payments.length})`;

    if (!list.length) {
        paymentTable.innerHTML = `<p class="empty empty-pad">${
            payments.length ? "No payments match your search." : "No payments yet. They appear here once members subscribe."
        }</p>`;
        return;
    }

    paymentTable.innerHTML = `
        <table class="table">
            <thead>
                <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Member</th>
                    <th scope="col">Plan</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Method</th>
                    <th scope="col">Reference</th>
                </tr>
            </thead>
            <tbody>
                ${list.map(payment => `
                    <tr>
                        <td class="muted">${esc(dateText(payment.t, true))}</td>
                        <td>
                            <div class="person"><div>
                                <strong>${esc(payment.username)}</strong>
                                <span>${esc(payment.email)}</span>
                            </div></div>
                        </td>
                        <td>${planBadge(payment.plan)} <span class="muted">${esc(payment.period)}</span></td>
                        <td><strong>${esc(peso(payment.amount))}</strong></td>
                        <td>${esc(payment.method || "—")}</td>
                        <td class="mono">${esc(payment.reference || "—")}</td>
                    </tr>`).join("")}
            </tbody>
        </table>`;
}

function showData(data) {
    members = data.members;
    payments = data.payments;
    stats = data.stats;

    renderStats();
    renderMembers();
    renderPayments();
}

async function loadAll() {
    try {
        showData(await adminApi(SUBS_API));
    } catch (error) {
        memberTable.innerHTML = `<p class="empty empty-pad empty-error">${esc(error.message)}</p>`;
        paymentTable.innerHTML = "";
    }
}

/* ----- change plan ----- */

// Basic is always free; Plus and Ultimate bill monthly or yearly; no plan has no billing.
function syncPlanFields() {
    const plan = planPlan.value;

    for (const option of planPeriod.options) {
        option.hidden = plan === "CineMax Basic" ? option.value !== "forever" : option.value === "forever";
    }

    if (plan === "CineMax Basic") {
        planPeriod.value = "forever";
    } else if (planPeriod.value === "forever") {
        planPeriod.value = "monthly";
    }

    planPeriod.disabled = plan === "";
    planStatus.disabled = plan === "";
}

memberTable.addEventListener("click", event => {
    const button = event.target.closest("[data-edit]");
    if (!button) return;

    const member = members.find(item => item.username === button.dataset.edit);
    if (!member) return;

    document.getElementById("plan-subtitle").textContent = member.email;
    planUsername.value = member.username;
    planPlan.value = member.plan;
    syncPlanFields();

    if (member.plan) {
        planPeriod.value = member.billing_period || (member.plan === "CineMax Basic" ? "forever" : "monthly");
        planStatus.value = member.subscription_status || "active";
    }

    planDialog.showModal();
});

planPlan.addEventListener("change", syncPlanFields);
document.getElementById("plan-cancel").addEventListener("click", () => planDialog.close());

planForm.addEventListener("submit", async event => {
    event.preventDefault();
    planSave.disabled = true;

    try {
        const data = await adminApi(SUBS_API, {
            action: "update",
            username: planUsername.value,
            plan: planPlan.value,
            billing_period: planPeriod.value,
            subscription_status: planStatus.value
        });

        showData(data);
        planDialog.close();
        toast(`${planUsername.value}'s subscription was updated.`);
    } catch (error) {
        toast(error.message, true);
    } finally {
        planSave.disabled = false;
    }
});

[memberSearch, filterPlan, filterStatus].forEach(control => control.addEventListener("input", renderMembers));
paymentSearch.addEventListener("input", renderPayments);

loadAll();