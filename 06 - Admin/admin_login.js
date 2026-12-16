if (window.lucide) {
    lucide.createIcons();
}

const passwordInput = document.getElementById("password");
const toggleButton = document.getElementById("toggle-password");

if (passwordInput && toggleButton) {
    toggleButton.addEventListener("click", () => {
        const show = passwordInput.type === "password";

        passwordInput.type = show ? "text" : "password";
        toggleButton.setAttribute("aria-label", show ? "Hide password" : "Show password");
        toggleButton.setAttribute("aria-pressed", String(show));
        toggleButton.innerHTML = `<i data-lucide="${show ? "eye" : "eye-off"}"></i>`;

        if (window.lucide) {
            lucide.createIcons();
        }
    });
}