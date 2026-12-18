(() => {
  "use strict";

  const config = window.SITE_CONFIG || {};

  /* ---------- Footer year ---------- */
  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });

  /* ---------- Contact links (config.js) ---------- */
  document.querySelectorAll('[data-contact="email"]').forEach((link) => {
    if (!config.email) return;
    const subject = encodeURIComponent(config.emailSubject || "Traffic Analytics");
    link.setAttribute("href", `mailto:${config.email}?subject=${subject}`);
  });
  document.querySelectorAll('[data-contact-label="email"]').forEach((label) => {
    if (config.email) label.textContent = config.email;
  });
  const phoneLabel = config.phoneDisplay || "";
  document.querySelectorAll('[data-contact-label="whatsapp"]').forEach((label) => {
    if (phoneLabel) label.textContent = phoneLabel;
  });
  document.querySelectorAll('[data-contact="whatsapp"]').forEach((link) => {
    if (!config.whatsapp) return;
    const message = encodeURIComponent(
      config.whatsappMessage || "Hola, me interesa conocer más sobre Traffic Analytics.",
    );
    const digits = String(config.whatsapp).replace(/[^\d]/g, "");
    link.setAttribute("href", `https://wa.me/${digits}?text=${message}`);
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener");
    if (link.classList.contains("btn") && phoneLabel) {
      link.setAttribute("aria-label", `Hablar con el equipo por WhatsApp al ${phoneLabel}`);
    }
  });

  /* ---------- Header state ---------- */
  const header = document.querySelector("[data-header]");
  const updateHeader = () => {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 24);
  };
  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  /* ---------- Hero reveal ---------- */
  const revealItems = Array.from(document.querySelectorAll(".reveal"));
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion || !("IntersectionObserver" in window)) {
    revealItems.forEach((item) => item.classList.add("is-visible"));
  } else {
    const revealInViewport = () => {
      const limit = window.innerHeight * 0.96;
      revealItems.forEach((item) => {
        const rect = item.getBoundingClientRect();
        if (rect.top < limit && rect.bottom > 0) item.classList.add("is-visible");
      });
    };
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -30px 0px" },
    );
    revealItems.forEach((item) => observer.observe(item));
    revealInViewport();
    window.addEventListener("load", revealInViewport, { once: true });
  }
})();
