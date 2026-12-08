(() => {
  "use strict";
  const root = document.documentElement;
  root.classList.add("js");
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  let pageListeners;

  function savedTheme() {
    try { return localStorage.getItem("hq-theme"); } catch { return null; }
  }

  function bindPage() {
    pageListeners?.abort();
    pageListeners = new AbortController();
    const signal = pageListeners.signal;
    function on(target, name, listener, options = {}) {
      target.addEventListener?.(name, listener, {...options, signal});
    }

    const themeButton = document.querySelector("[data-theme-button]");
    function applyTheme(theme) {
      root.dataset.theme = theme;
      themeButton.setAttribute("aria-pressed", String(theme === "dark"));
      document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#20241e" : "#faf8f2";
    }
    applyTheme(savedTheme() || root.dataset.theme || (systemTheme.matches ? "dark" : "light"));
    on(themeButton, "click", () => {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      try { localStorage.setItem("hq-theme", next); } catch {}
    });
    on(systemTheme, "change", () => {
      if (!savedTheme()) applyTheme(systemTheme.matches ? "dark" : "light");
    });

    const menuButton = document.querySelector(".menu");
    const nav = document.getElementById("nav");
    function closeMenu() {
      nav.classList.remove("is-open");
      menuButton.setAttribute("aria-expanded", "false");
    }
    on(menuButton, "click", () => {
      menuButton.setAttribute("aria-expanded", String(nav.classList.toggle("is-open")));
    });
    on(nav, "click", closeMenu);
    on(document, "click", event => {
      if (!event.target.closest(".topbar")) closeMenu();
    });
    on(document, "keydown", event => {
      if (event.key === "Escape" && nav.classList.contains("is-open")) {
        closeMenu();
        menuButton.focus();
      }
    });
    on(window.matchMedia("(min-width: 701px)"), "change", closeMenu);

    const filters = document.querySelector("[data-filters]");
    const rows = [...filters.querySelectorAll("[data-filter-group]")].map(row => ({
      key: row.dataset.filterGroup,
      buttons: [...row.querySelectorAll("button[data-filter]")]
    }));
    const groups = [...document.querySelectorAll(".paper-group")];
    const papers = groups.flatMap(group => [...group.querySelectorAll("[data-status]")].map(element => ({
      element, status: element.dataset.status, field: group.dataset.field
    })));
    const countText = document.querySelector("[data-result-count]");
    function applyFilters(url) {
      const selected = {};
      for (const {key, buttons} of rows) {
        const value = url.searchParams.get(key);
        selected[key] = buttons.some(button => button.dataset.filter === value) ? value : "all";
        if (selected[key] === "all") url.searchParams.delete(key);
      }
      const matches = (paper, key) => selected[key] === "all" || paper[key] === selected[key];
      let visibleCount = 0;
      for (const paper of papers) {
        paper.element.hidden = !matches(paper, "status") || !matches(paper, "field");
        if (!paper.element.hidden) visibleCount++;
      }
      for (const group of groups) group.hidden = !group.querySelector(".paper:not([hidden])");
      for (const {key, buttons} of rows) {
        const other = key === "status" ? "field" : "status";
        const candidates = papers.filter(paper => matches(paper, other));
        for (const button of buttons) {
          const value = button.dataset.filter;
          const count = value === "all" ? candidates.length : candidates.filter(paper => paper[key] === value).length;
          const active = value === selected[key];
          button.setAttribute("aria-pressed", String(active));
          button.disabled = !active && value !== "all" && count === 0;
          button.querySelector(".tab-count").textContent = String(count);
        }
      }
      countText.classList.toggle("sr-only", visibleCount > 0);
      countText.textContent = visibleCount ? countText.dataset.template.replace("{n}", String(visibleCount)) : countText.dataset.empty;
      if (url.href !== location.href) history.replaceState(history.state, "", url);
    }
    filters.hidden = false;
    for (const {key, buttons} of rows) {
      for (const button of buttons) on(button, "click", () => {
        const url = new URL(location.href);
        url.searchParams.set(key, button.dataset.filter);
        applyFilters(url);
      });
    }
    applyFilters(new URL(location.href));
    on(window, "popstate", () => applyFilters(new URL(location.href)));

    const navItems = [...nav.querySelectorAll("[data-nav]")];
    const sections = navItems.map(a => document.getElementById(a.dataset.nav));
    let scheduled = false;
    function setCurrent() {
      if (signal.aborted) return;
      const y = window.innerHeight * .26 + 30;
      let current = sections[0];
      for (const section of sections) if (section.getBoundingClientRect().top <= y) current = section;
      for (const a of navItems) {
        if (a.dataset.nav === current.id) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      }
      scheduled = false;
    }
    function scheduleCurrent() {
      if (!scheduled) { scheduled = true; requestAnimationFrame(setCurrent); }
    }
    on(window, "scroll", scheduleCurrent, {passive:true});
    on(window, "resize", scheduleCurrent);
    setCurrent();

    const viewer = document.querySelector(".figure-viewer");
    if (typeof viewer.showModal !== "function") return;
    const viewerImage = viewer.querySelector(".viewer-image");
    const closeButton = viewer.querySelector("[data-close]");
    let opener;
    for (const link of document.querySelectorAll("[data-figure]")) {
      on(link, "click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        opener = link;
        const figure = link.closest("figure");
        const caption = figure.querySelector(".figure-caption").textContent;
        viewer.querySelector("#viewer-title").textContent = figure.querySelector(".figure-number").textContent;
        const frame = link.querySelector(".figure-frame").cloneNode(true);
        frame.querySelector("img").loading = "eager";
        viewer.style.setProperty("--figure-ratio", figure.style.getPropertyValue("--figure-ratio"));
        viewerImage.replaceChildren(frame);
        viewer.querySelector(".viewer-caption").textContent = caption;
        const credit = viewer.querySelector(".viewer-credit");
        credit.textContent = link.dataset.credit;
        if (link.dataset.license) {
          const license = document.createElement("a");
          license.href = link.dataset.license;
          license.target = "_blank";
          license.rel = "noopener noreferrer";
          license.textContent = link.dataset.credit + " ↗";
          credit.replaceChildren(license);
        }
        viewer.querySelector("[data-full]").href = link.href;
        viewer.querySelector("[data-source]").href = figure.querySelector(".figure-source").href;
        viewer.showModal();
        closeButton.focus({preventScroll:true});
      });
    }
    on(closeButton, "click", () => viewer.close());
    on(viewer, "click", event => {
      if (event.target !== viewer) return;
      const rect = viewer.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) viewer.close();
    });
    on(viewer, "close", () => {
      viewerImage.replaceChildren();
      opener?.focus({preventScroll:true});
    });
  }

  bindPage();
  document.addEventListener("site:localechange", bindPage);
})();
