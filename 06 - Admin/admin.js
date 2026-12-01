if (window.lucide) lucide.createIcons();

const ADMIN_CSRF = document.querySelector('meta[name="csrf-token"]')?.content || "";

function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
}

/* Talks to an admin API. Sends the CSRF token on anything that isn't a GET. */
async function adminApi(url, payload = null, method = null) {
    const verb = method || (payload ? "POST" : "GET");
    const options = { method: verb, headers: { Accept: "application/json" } };

    if (verb !== "GET") {
        options.headers["Content-Type"] = "application/json";
        options.headers["X-CSRF-Token"] = ADMIN_CSRF;
        options.body = JSON.stringify(payload || {});
    }

    const response = await fetch(url, options);
    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("The server sent an unreadable response. Reload the page and try again.");
    }

    if (!response.ok || data.error) {
        throw new Error(data.error || "Something went wrong. Try again.");
    }

    return data;
}

function toast(message, isError = false) {
    const area = document.getElementById("toast-area");
    const item = document.createElement("div");

    item.className = "toast" + (isError ? " is-error" : "");
    item.textContent = message;
    area.appendChild(item);
    setTimeout(() => item.remove(), isError ? 7000 : 4000);
}

/* Resolves true if the admin confirms. */
function confirmAction({ title, body, confirmLabel = "Confirm", danger = false }) {
    const dialog = document.getElementById("confirm-dialog");
    const ok = document.getElementById("confirm-ok");
    const cancel = document.getElementById("confirm-cancel");

    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-body").textContent = body;
    ok.textContent = confirmLabel;
    ok.className = "button " + (danger ? "button-danger" : "button-primary");

    return new Promise(resolve => {
        const finish = result => {
            ok.removeEventListener("click", onOk);
            cancel.removeEventListener("click", onCancel);
            dialog.removeEventListener("close", onCancel);
            if (dialog.open) dialog.close();
            resolve(result);
        };
        const onOk = () => finish(true);
        const onCancel = () => finish(false);

        ok.addEventListener("click", onOk);
        cancel.addEventListener("click", onCancel);
        dialog.addEventListener("close", onCancel);
        dialog.showModal();
    });
}

/* Mobile sidebar */
(() => {
    const sidebar = document.getElementById("sidebar");
    const toggle = document.getElementById("menu-toggle");
    const scrim = document.getElementById("scrim");

    if (!sidebar || !toggle || !scrim) return;

    const setOpen = open => {
        sidebar.classList.toggle("is-open", open);
        scrim.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
    };

    toggle.addEventListener("click", () => setOpen(!sidebar.classList.contains("is-open")));
    scrim.addEventListener("click", () => setOpen(false));
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") setOpen(false);
    });
})();