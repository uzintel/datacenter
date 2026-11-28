/* Shared layout, language switching and page behaviour. */
(function () {
  const LANGS = [
    { code: "en", label: "English", short: "EN" },
    { code: "uz", label: "O‘zbekcha", short: "UZ" },
    { code: "ru", label: "Русский", short: "RU" }
  ];
  const LOCALES = { en: "en-GB", uz: "uz-Latn-UZ", ru: "ru-RU" };
  const page = document.body.dataset.page || "home";

  // ---------- i18n ----------
  function getStoredLang() {
    try { const q = new URLSearchParams(location.search).get("lang"); if (q && window.I18N[q]) return q; } catch (e) {}
    try { const s = localStorage.getItem("cg-lang"); if (s && window.I18N[s]) return s; } catch (e) {}
    const nav = (navigator.language || "en").slice(0, 2);
    return window.I18N[nav] ? nav : "en";
  }
  const i18n = {
    lang: getStoredLang(),
    t(key) { return (window.I18N[this.lang] && window.I18N[this.lang][key]) || window.I18N.en[key] || ""; },
    set(lang) {
      if (!window.I18N[lang]) return;
      this.lang = lang;
      try { localStorage.setItem("cg-lang", lang); } catch (e) {}
      apply();
      document.dispatchEvent(new CustomEvent("langchange", { detail: lang }));
    }
  };
  window.i18n = i18n;

  function apply(root) {
    root = root || document;
    document.documentElement.lang = i18n.lang === "uz" ? "uz-Latn" : i18n.lang;
    root.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = i18n.t(el.dataset.i18n); });
    root.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = i18n.t(el.dataset.i18nPh); });
    root.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", i18n.t(el.dataset.i18nAria)); });
    const cur = LANGS.find(l => l.code === i18n.lang);
    document.querySelectorAll("[data-lang-current]").forEach(el => (el.textContent = cur.short));
    document.querySelectorAll(".lang-menu button").forEach(b => b.setAttribute("aria-current", b.dataset.lang === i18n.lang));
    renderNews();
  }

  // ---------- Layout ----------
  const icons = {
    logo: '<svg viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="3" width="16" height="5" rx="1.5"/><rect x="4" y="10" width="16" height="5" rx="1.5"/><rect x="4" y="17" width="16" height="4" rx="1.5" stroke="#34d399"/><path d="M8 5.5h.01M8 12.5h.01M8 19h.01" stroke-width="2.6"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    arrow: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  };
  window.CG_ICONS = icons;

  const header = document.getElementById("site-header");
  if (header) {
    header.className = "site-header";
    header.innerHTML = `
      <div class="container nav">
        <a class="brand" href="index.html"><span class="brand-mark">${icons.logo}</span><span>CoreGrid<small data-i18n="brand.sub"></small></span></a>
        <nav class="nav-links" id="nav-links">
          <a href="index.html" data-i18n="nav.home" ${page === "home" ? 'class="active" aria-current="page"' : ""}></a>
          <a href="newsroom.html" data-i18n="nav.news" ${page === "news" ? 'class="active" aria-current="page"' : ""}></a>
          <a href="about.html" data-i18n="nav.about" ${page === "about" ? 'class="active" aria-current="page"' : ""}></a>
          <a href="contact.html" class="mobile-join" data-i18n="nav.join"></a>
        </nav>
        <div class="nav-actions">
          <div class="lang" id="lang">
            <button class="lang-btn" type="button" aria-haspopup="true" aria-expanded="false" data-i18n-aria="nav.lang">${icons.globe}<span data-lang-current>EN</span></button>
            <ul class="lang-menu" role="menu">
              ${LANGS.map(l => `<li><button type="button" role="menuitem" data-lang="${l.code}">${l.label}<span>${l.short}</span></button></li>`).join("")}
            </ul>
          </div>
          <a href="contact.html" class="btn btn-primary" data-i18n="nav.join"></a>
          <button class="menu-toggle" type="button" aria-controls="nav-links" aria-expanded="false" data-i18n-aria="nav.menu"><span></span></button>
        </div>
      </div>`;
    const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 20);
    onScroll(); window.addEventListener("scroll", onScroll, { passive: true });

    const lang = header.querySelector("#lang");
    const lbtn = lang.querySelector(".lang-btn");
    lbtn.addEventListener("click", e => { e.stopPropagation(); const o = lang.classList.toggle("open"); lbtn.setAttribute("aria-expanded", o); });
    lang.querySelectorAll("[data-lang]").forEach(b => b.addEventListener("click", () => { i18n.set(b.dataset.lang); lang.classList.remove("open"); lbtn.setAttribute("aria-expanded", false); }));
    document.addEventListener("click", () => { lang.classList.remove("open"); lbtn.setAttribute("aria-expanded", false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") lang.classList.remove("open"); });

    const toggle = header.querySelector(".menu-toggle");
    toggle.addEventListener("click", () => { const o = document.body.classList.toggle("nav-open"); toggle.setAttribute("aria-expanded", o); });
  }

  const footer = document.getElementById("site-footer");
  if (footer) {
    footer.className = "site-footer";
    footer.innerHTML = `
      <div class="container">
        <div class="footer-grid">
          <div>
            <a class="brand" href="index.html"><span class="brand-mark">${icons.logo}</span><span>CoreGrid<small data-i18n="brand.sub"></small></span></a>
            <p data-i18n="footer.tag"></p>
          </div>
          <div><h4 data-i18n="footer.explore"></h4><ul>
            <li><a href="index.html" data-i18n="nav.home"></a></li>
            <li><a href="newsroom.html" data-i18n="nav.news"></a></li>
            <li><a href="about.html" data-i18n="nav.about"></a></li>
            <li><a href="contact.html" data-i18n="nav.join"></a></li>
          </ul></div>
          <div><h4 data-i18n="footer.community"></h4><ul>
            <li><a href="index.html#events" data-i18n="footer.events"></a></li>
            <li><a href="index.html#what" data-i18n="footer.mentors"></a></li>
            <li><a href="about.html#team" data-i18n="footer.partners"></a></li>
          </ul></div>
          <div><h4 data-i18n="footer.contact"></h4><ul>
            <li><a href="mailto:hello@coregrid.community">hello@coregrid.community</a></li>
            <li><a href="tel:+998712000000">+998 71 200 00 00</a></li>
            <li><a href="contact.html" data-i18n="info.addr"></a></li>
          </ul></div>
        </div>
        <div class="footer-bottom">
          <span data-i18n="footer.rights"></span>
          <span class="status"><i class="led"></i><span data-i18n="footer.status"></span></span>
        </div>
      </div>`;
  }

  // ---------- News rendering (home + newsroom) ----------
  let activeCat = "all";
  const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
  function fmtDate(iso) {
    if (i18n.lang === "uz") { const [y, mo, d] = iso.split("-").map(Number); return `${d}-${UZ_MONTHS[mo - 1]}, ${y}`; }
    try { return new Intl.DateTimeFormat(LOCALES[i18n.lang], { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso + "T12:00:00")); }
    catch (e) { return iso; }
  }
  function card(a, extra) {
    return `<button type="button" class="card news-card reveal in ${extra || ""}" data-article="${a.id}">
      <div class="thumb ${a.thumb}"><span class="tag">${i18n.t("cat." + a.cat)}</span></div>
      <div class="body">
        <time datetime="${a.date}">${fmtDate(a.date)}</time>
        <h3>${i18n.t(`art.${a.id}.title`)}</h3>
        <p>${i18n.t(`art.${a.id}.excerpt`)}</p>
        <span class="more">${i18n.t("news.read")} ${icons.arrow}</span>
      </div></button>`;
  }
  function renderNews() {
    const arts = window.ARTICLES || [];
    const latest = document.getElementById("latest-news");
    if (latest) latest.innerHTML = arts.slice(0, 3).map(a => card(a)).join("");

    const feat = document.getElementById("featured-news");
    const grid = document.getElementById("news-grid");
    if (feat) {
      const f = arts.find(a => a.featured);
      feat.innerHTML = (activeCat === "all" || activeCat === f.cat) ? card(f, "featured") : "";
      feat.querySelectorAll(".tag").forEach(t => (t.textContent = i18n.t("nr.featured") + " · " + i18n.t("cat." + f.cat)));
    }
    if (grid) {
      const list = arts.filter(a => !a.featured && (activeCat === "all" || a.cat === activeCat));
      grid.innerHTML = list.map(a => card(a)).join("");
      const empty = document.getElementById("news-empty");
      const hasFeat = feat && feat.innerHTML.trim();
      if (empty) empty.classList.toggle("hidden", list.length > 0 || !!hasFeat);
    }
  }
  document.querySelectorAll(".chip[data-cat]").forEach(ch => ch.addEventListener("click", () => {
    activeCat = ch.dataset.cat;
    document.querySelectorAll(".chip[data-cat]").forEach(c => c.classList.toggle("active", c === ch));
    renderNews();
  }));

  // Article modal
  const modal = document.getElementById("article-modal");
  if (modal) {
    const box = modal.querySelector(".modal-content");
    const open = id => {
      const a = window.ARTICLES.find(x => x.id === +id); if (!a) return;
      box.innerHTML = `<span class="tag">${i18n.t("cat." + a.cat)}</span><h3 id="modal-title">${i18n.t(`art.${a.id}.title`)}</h3><time>${fmtDate(a.date)}</time><p><strong>${i18n.t(`art.${a.id}.excerpt`)}</strong></p><p>${i18n.t(`art.${a.id}.body`)}</p>`;
      modal.classList.add("open"); modal.dataset.id = id;
      modal.querySelector(".modal-close").focus();
    };
    const close = () => { modal.classList.remove("open"); delete modal.dataset.id; };
    document.addEventListener("click", e => {
      const c = e.target.closest("[data-article]");
      if (c) open(c.dataset.article);
    });
    modal.addEventListener("click", e => { if (e.target === modal || e.target.closest(".modal-close")) close(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    document.addEventListener("langchange", () => { if (modal.dataset.id) open(modal.dataset.id); });
  } else {
    // On the home page, cards link to the newsroom
    document.addEventListener("click", e => {
      const c = e.target.closest("[data-article]");
      if (c) location.href = "newsroom.html#a" + c.dataset.article;
    });
  }

  // ---------- Forms (front-end only; wire to a backend later) ----------
  const cform = document.getElementById("contact-form");
  if (cform) {
    const wrap = cform.closest(".form");
    cform.addEventListener("submit", e => { e.preventDefault(); if (!cform.reportValidity()) return; wrap.classList.add("sent"); cform.reset(); wrap.scrollIntoView({ behavior: "smooth", block: "center" }); });
    const again = document.getElementById("form-again");
    if (again) again.addEventListener("click", () => wrap.classList.remove("sent"));
    const pre = new URLSearchParams(location.search).get("interest");
    if (pre && cform.interest) cform.interest.value = pre;
  }
  const nl = document.getElementById("newsletter");
  if (nl) nl.addEventListener("submit", e => {
    e.preventDefault(); if (!nl.reportValidity()) return;
    const ok = document.getElementById("nl-ok"); ok.classList.remove("hidden"); nl.reset();
  });

  // ---------- Effects ----------
  document.addEventListener("pointermove", e => {
    const c = e.target.closest && e.target.closest(".card"); if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty("--mx", (e.clientX - r.left) + "px"); c.style.setProperty("--my", (e.clientY - r.top) + "px");
  });

  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach(el => io.observe(el));

  // Count-up numbers: <span data-count="2400" data-decimals="0" data-suffix="+">
  const cio = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return; cio.unobserve(en.target);
    const el = en.target, end = parseFloat(el.dataset.count), dec = +(el.dataset.decimals || 0), suf = el.dataset.suffix || "";
    const t0 = performance.now(), dur = 1600;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), v = end * (1 - Math.pow(1 - p, 3));
      el.innerHTML = v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (suf ? `<em>${suf}</em>` : "");
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), { threshold: 0.4 });
  document.querySelectorAll("[data-count]").forEach(el => cio.observe(el));

  if (window.matchMedia("(hover: none)").matches) {
    document.querySelectorAll('[data-i18n="hero.hint"]').forEach(el => (el.dataset.i18n = "hero.hintTouch"));
  }
  apply();

  // Deep link to an article from the home page (newsroom.html#a3)
  const m = location.hash.match(/^#a(\d+)$/);
  if (m && modal) setTimeout(() => document.querySelector(`[data-article="${m[1]}"]`)?.click(), 100);
})();
