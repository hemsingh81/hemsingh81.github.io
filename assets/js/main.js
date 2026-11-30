(() => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Particle network background ---------- */
  const canvas = document.getElementById("bg-canvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, dpr = 1, lastWidth = 0, points = [], running = false, frame = 0;
    const mouse = { x: -9999, y: -9999 };
    const colors = ["56,189,248", "167,139,250", "244,114,182"];
    const small = () => innerWidth < 768;

    const build = () => {
      // Fewer points on phones: the pair check below is O(n²).
      const count = Math.min(small() ? 32 : 70, Math.floor((innerWidth * innerHeight) / 16000));
      points = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35 * dpr,
        vy: (Math.random() - 0.5) * 0.35 * dpr,
        r: (Math.random() * 1.6 + 0.6) * dpr,
        c: colors[Math.floor(Math.random() * colors.length)],
      }));
    };

    const resize = () => {
      const oldW = w, oldH = h;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.width = innerWidth * dpr;
      h = canvas.height = innerHeight * dpr;
      // Mobile address bars change only the height: rescale instead of re-scattering.
      if (!points.length || Math.abs(innerWidth - lastWidth) > 40) build();
      else if (oldW && oldH) points.forEach((p) => { p.x *= w / oldW; p.y *= h / oldH; });
      lastWidth = innerWidth;
      if (!running) render();
    };

    const step = (p) => {
      p.x += p.vx; p.y += p.vy;
      const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
      if (d > 0 && d < 140 * dpr) { p.x += (dx / d) * 0.8; p.y += (dy / d) * 0.8; }
      // Bounce by sign, and clamp, so a particle pushed past an edge can't get stuck.
      if (p.x <= 0) { p.x = 0; p.vx = Math.abs(p.vx); } else if (p.x >= w) { p.x = w; p.vx = -Math.abs(p.vx); }
      if (p.y <= 0) { p.y = 0; p.vy = Math.abs(p.vy); } else if (p.y >= h) { p.y = h; p.vy = -Math.abs(p.vy); }
    };

    const render = () => {
      ctx.clearRect(0, 0, w, h);
      const max = 130 * dpr, max2 = max * max;
      ctx.lineWidth = dpr * 0.7;
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        for (let j = i + 1; j < points.length; j++) {
          const q = points[j], dx = p.x - q.x, dy = p.y - q.y, d2 = dx * dx + dy * dy;
          if (d2 < max2) {
            ctx.strokeStyle = `rgba(${p.c},${(1 - Math.sqrt(d2) / max) * 0.22})`;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          }
        }
        ctx.fillStyle = `rgba(${p.c},0.8)`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    };

    const loop = () => {
      if (!running) return;
      // ~30 fps is plenty for slow drift and halves the work.
      if (++frame % 2 === 0) { points.forEach(step); render(); }
      requestAnimationFrame(loop);
    };
    const start = () => { if (!running && !reduceMotion && !document.hidden) { running = true; requestAnimationFrame(loop); } };
    const stop = () => { running = false; };

    addEventListener("resize", resize);
    addEventListener("mousemove", (e) => { mouse.x = e.clientX * dpr; mouse.y = e.clientY * dpr; });
    addEventListener("mouseout", () => { mouse.x = mouse.y = -9999; });
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
    resize();
    // Animate only after the page has loaded, so it never competes with first paint.
    const kickoff = () => ("requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 1500 }) : setTimeout(start, 300));
    if (document.readyState === "complete") kickoff(); else addEventListener("load", kickoff);
  }

  /* ---------- Typed roles ---------- */
  const typed = document.getElementById("typed");
  if (typed && !reduceMotion) {
    const words = [
      "enterprise web platforms",
      "Azure & .NET solutions",
      "data pipelines that land pre-market",
      "RAG & LLM applications",
      "microservices & Web APIs",
    ];
    let wi = 0, ci = words[0].length, deleting = true;
    const tick = () => {
      const word = words[wi];
      ci += deleting ? -1 : 1;
      typed.textContent = word.slice(0, ci);
      let delay = deleting ? 35 : 70;
      if (!deleting && ci === word.length) { deleting = true; delay = 1800; }
      else if (deleting && ci === 0) { deleting = false; wi = (wi + 1) % words.length; delay = 300; }
      setTimeout(tick, delay);
    };
    setTimeout(tick, 2200);
  }

  /* ---------- Reveal on scroll + counters ---------- */
  const countUp = (el) => {
    const target = +el.dataset.count, suffix = el.dataset.suffix || "";
    if (reduceMotion) { el.textContent = target + suffix; return; }
    const start = performance.now(), dur = 1600;
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur);
      el.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))) + suffix;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      e.target.querySelectorAll("[data-count]").forEach(countUp);
      io.unobserve(e.target);
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  /* ---------- Nav: scrolled state, progress bar, active link, mobile menu ---------- */
  const nav = document.getElementById("nav");
  const bar = document.querySelector(".scroll-progress");
  const links = [...document.querySelectorAll(".nav-links a[href^='#']")];
  const onScroll = () => {
    const y = scrollY;
    nav && nav.classList.toggle("scrolled", y > 30);
    if (bar) bar.style.width = (y / (document.documentElement.scrollHeight - innerHeight)) * 100 + "%";
    let current = "";
    links.forEach((a) => {
      const s = document.querySelector(a.getAttribute("href"));
      if (s && s.getBoundingClientRect().top < innerHeight * 0.4) current = a.getAttribute("href");
    });
    links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === current && !a.classList.contains("nav-cta")));
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const toggle = document.querySelector(".nav-toggle");
  const menu = document.querySelector(".nav-links");
  if (toggle && menu) {
    toggle.addEventListener("click", () => {
      const open = menu.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open);
    });
    const close = () => { menu.classList.remove("open"); toggle.setAttribute("aria-expanded", false); };
    menu.addEventListener("click", (e) => { if (e.target.tagName === "A") close(); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.classList.contains("open")) { close(); toggle.focus(); }
    });
    document.addEventListener("click", (e) => {
      if (menu.classList.contains("open") && !menu.contains(e.target) && !toggle.contains(e.target)) close();
    });
  }

  /* ---------- Card spotlight + tilt ---------- */
  document.querySelectorAll(".card").forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const r = card.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      card.style.setProperty("--mx", x + "px");
      card.style.setProperty("--my", y + "px");
      if (card.classList.contains("tilt") && !reduceMotion) {
        const rx = ((y / r.height) - 0.5) * -8, ry = ((x / r.width) - 0.5) * 8;
        card.style.transform = `perspective(800px) rotateX(${rx}deg) rotateY(${ry}deg)`;
      }
    });
    card.addEventListener("mouseleave", () => { card.style.transform = ""; });
  });

  /* ---------- Dotted world map + arcs from India ---------- */
  const map = document.querySelector(".worldmap");
  if (map) {
    const NS = "http://www.w3.org/2000/svg";
    const land = [
      [92, 72, 58, 34], [128, 150, 24, 44], [205, 64, 24, 17], [212, 128, 30, 44],
      [292, 66, 72, 30], [286, 104, 12, 15], [322, 110, 20, 14], [345, 162, 26, 15], [150, 30, 18, 10],
    ];
    const isLand = (x, y) => land.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1);
    const g = map.querySelector(".grid-dots");
    for (let x = 6; x < 400; x += 7) for (let y = 6; y < 220; y += 7) {
      if (!isLand(x, y)) continue;
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", x); c.setAttribute("cy", y); c.setAttribute("r", 1.5);
      g.appendChild(c);
    }
    const defs = document.createElementNS(NS, "defs");
    defs.innerHTML = '<linearGradient id="arcg" x1="0" x2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#f472b6"/></linearGradient>';
    map.prepend(defs);
    const home = [284, 104];
    const targets = [[70, 92], [98, 104], [122, 80], [100, 58], [196, 62], [272, 72]];
    const arcs = document.createElementNS(NS, "g");
    targets.forEach(([x, y]) => {
      const mx = (x + home[0]) / 2, my = Math.min(y, home[1]) - Math.abs(home[0] - x) * 0.35;
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", `M${home[0]} ${home[1]} Q${mx} ${my} ${x} ${y}`);
      p.setAttribute("class", "arc");
      arcs.appendChild(p);
    });
    map.insertBefore(arcs, map.querySelector(".pins"));
  }

  /* ---------- Signature work tabs ---------- */
  const tabList = document.querySelector(".case-tabs");
  if (tabList) {
    const tabs = [...tabList.querySelectorAll("[role=tab]")];
    const select = (tab) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle("on", on);
        t.setAttribute("aria-selected", on);
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => select(t));
      t.addEventListener("keydown", (e) => {
        const n = tabs.length;
        const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        tabs[to].focus(); select(tabs[to]);
      });
    });
  }

  /* ---------- Light / dark theme ---------- */
  const root = document.documentElement;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const themeBtns = document.querySelectorAll(".theme-btn");
  const syncTheme = () => {
    const light = root.dataset.theme === "light";
    themeBtns.forEach((b) => {
      b.setAttribute("aria-pressed", light);
      b.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
    });
    if (themeMeta) themeMeta.content = light ? "#f5f7fc" : "#070b16";
  };
  themeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = root.dataset.theme === "light" ? "dark" : "light";
      root.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch (e) {}
      syncTheme();
    });
  });
  syncTheme();

  /* ---------- Visitor counter (GoatCounter, no cookies) ----------
   * Sign up free at https://www.goatcounter.com, then put your site code here,
   * e.g. "thehemsingh" for https://thehemsingh.goatcounter.com. Empty = off. */
  const GOATCOUNTER_CODE = "";
  if (GOATCOUNTER_CODE && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    const gc = document.createElement("script");
    gc.async = true;
    gc.src = "https://gc.zgo.at/count.js";
    gc.dataset.goatcounter = `https://${GOATCOUNTER_CODE}.goatcounter.com/count`;
    document.head.appendChild(gc);
  }

  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
})();
