if (typeof lucide !== "undefined") {
    lucide.createIcons();
}

function setupPasswordToggle(inputId, buttonId) {
    const passwordInput = document.getElementById(inputId);
    const toggleButton = document.getElementById(buttonId);

    if (!passwordInput || !toggleButton) return;

    toggleButton.addEventListener("click", () => {
        const isHidden = passwordInput.type === "password";

        passwordInput.type = isHidden ? "text" : "password";

        toggleButton.innerHTML = isHidden
            ? '<i data-lucide="eye"></i>'
            : '<i data-lucide="eye-off"></i>';

        toggleButton.setAttribute("aria-label",
            isHidden ? "Hide password" : "Show password");

        toggleButton.setAttribute("aria-pressed", String(isHidden));

        lucide.createIcons();
    });
}

setupPasswordToggle("password", "toggle-password");
setupPasswordToggle("confirm_password", "toggle-confirm-password");

const pageParams = new URLSearchParams(window.location.search);
const loginError = document.getElementById("login-error");

if (loginError) {
    if (pageParams.get("error") === "invalid") {
        loginError.textContent =
            "Account not found or incorrect password.\nPlease check your details or sign up.";
    } else if (pageParams.get("error") === "session_expired") {
        loginError.textContent =
            "Your session expired.\nPlease log in to continue.";
    }

    // SUSPENDED OR DEACTIVATED ACCOUNT
    const accountStatus = pageParams.get("account");

    if (accountStatus === "suspended" || accountStatus === "deactivated") {
        loginError.textContent =
            `Your account has been ${accountStatus}.\nPlease contact CineMax support.`;
    }
}

// NOTICE AFTER CHECKOUT
async function showLoginNotice() {
    try {
        const response = await fetch("login_notice.php", {
            credentials: "same-origin",
            cache: "no-store"
        });

        if (!response.ok) {
            console.error("login_notice.php failed:", response.status);
            return;
        }

        const data = await response.json();

        if (!data.notice) return;

        let noticeBox = document.getElementById("login-notice");

        // Create the box if login_page.html doesn't have one
        if (!noticeBox) {
            noticeBox = document.createElement("div");
            noticeBox.id = "login-notice";

            const heading = document.querySelector(".cinema-login-heading");

            if (!heading) {
                console.error("Can't find .cinema-login-heading");
                return;
            }

            heading.insertAdjacentElement("afterend", noticeBox);
        }

        noticeBox.setAttribute("role", "status");

        const title = document.createElement("strong");
        title.textContent = data.notice.type === "payment_received"
            ? "Payment successful"
            : "Plan activated";

        const text = document.createElement("span");
        text.textContent = data.notice.message;

        noticeBox.replaceChildren(title, text);
    } catch (error) {
        console.error("Could not load login notice:", error);
    }
}

showLoginNotice();