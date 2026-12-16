
(() => {
    const page = document.querySelector(".about-page");
    if (!page || !("IntersectionObserver" in window)) return;

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
        });
    }, { threshold: 0.12 });

    page.classList.add("js-reveal");
    page.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
})();