/* Interactive dotted globe for the hero.
   - Dots are generated on a Fibonacci sphere and kept where LAND_MASK says "land".
   - Hovering lights up the dots around the cursor and lists nearby data centers.
   - Drag to spin. Pure canvas, no dependencies. */
(function () {
  const canvas = document.getElementById("globe");
  if (!canvas || !window.LAND_MASK) return;
  const ctx = canvas.getContext("2d");
  const tip = document.getElementById("dc-tip");
  const hero = canvas.parentElement;
  const DCS = (window.DATA_CENTERS || []).map(d => ({
    op: d[0], site: d[1], country: d[2], lat: d[3], lon: d[4], v: toVec(d[3], d[4])
  }));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t = (k, fb) => (window.i18n && window.i18n.t(k)) || fb;

  // ---- Land mask (360x180 bits, 1° cells, row 0 = 89.5°N) ----
  const maskBytes = Uint8Array.from(atob(window.LAND_MASK), c => c.charCodeAt(0));
  function isLand(lat, lon) {
    let x = Math.floor(lon + 180); let y = Math.floor(90 - lat);
    x = ((x % 360) + 360) % 360; y = Math.min(179, Math.max(0, y));
    const i = y * 360 + x;
    return (maskBytes[i >> 3] >> (i & 7)) & 1;
  }
  function toVec(lat, lon) {
    const p = lat * Math.PI / 180, l = lon * Math.PI / 180;
    return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
  }

  // ---- State ----
  let W = 0, H = 0, DPR = 1, R = 300, cx = 0, cy = 0;
  let pts = [];               // land dots: {v:[x,y,z], glow}
  let rot = -1.2;             // longitude rotation (radians) — starts over Atlantic/Europe
  const tilt = 0.32;          // look slightly down onto the northern hemisphere
  let mouse = null;           // {x,y} in CSS px relative to canvas
  let hoverVec = null;        // rotated unit vector under cursor
  let drag = null; let vel = 0;
  let visible = true; let last = performance.now();
  let streaks = [];

  function buildPoints(n) {
    pts = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = golden * i;
      const x = Math.cos(th) * r, z = Math.sin(th) * r;
      const lat = Math.asin(y) * 180 / Math.PI;
      const lon = Math.atan2(x, z) * 180 / Math.PI;
      if (isLand(lat, lon)) pts.push({ v: [x, y, z], g: 0, s: 0.7 + Math.random() * 0.6 });
    }
  }

  function resize() {
    const rect = hero.getBoundingClientRect();
    W = rect.width; H = rect.height;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const mobile = W < 700;
    R = mobile ? Math.max(W * 0.72, Math.min(H * 0.4, W * 0.95)) : Math.min(W * 0.42, H * 0.82);
    R = Math.max(R, 220);
    cx = W / 2;
    cy = (mobile ? H * 0.16 : Math.max(110, H * 0.13)) + R;
    const n = R < 380 ? 22000 : 42000;
    if (!pts.length || pts._n !== n) { buildPoints(n); pts._n = n; }
    streaks = Array.from({ length: mobile ? 8 : 16 }, newStreak);
  }

  // ---- Projection ----
  function rotate(v) {
    const s = Math.sin(rot), c = Math.cos(rot);
    const x = v[0] * c + v[2] * s;
    const z0 = -v[0] * s + v[2] * c;
    const y = v[1];
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    return [x, y * ct - z0 * st, y * st + z0 * ct];
  }
  function unproject(mx, my) {
    const x = (mx - cx) / R, yp = (cy - my) / R;
    const d = x * x + yp * yp;
    if (d > 1) return null;
    const zp = Math.sqrt(1 - d);
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    const y = yp * ct + zp * st;
    const z0 = -yp * st + zp * ct;
    const lat = Math.asin(Math.max(-1, Math.min(1, y))) * 180 / Math.PI;
    let lon = (Math.atan2(x, z0) - rot) * 180 / Math.PI;
    lon = ((lon + 540) % 360) - 180;
    return { lat, lon, rv: [x, yp, zp] };
  }

  // ---- Network arcs between data centers ----
  const LINKS = [];
  (function pickLinks() {
    const pairs = [
      ["Ashburn", "Dublin"], ["Dublin", "Frankfurt"], ["Frankfurt", "Tashkent"], ["Tashkent", "Mumbai"],
      ["Tashkent", "Moscow"], ["Frankfurt", "Bahrain"], ["Mumbai", "Jurong"], ["Jurong", "Tokyo"],
      ["Tokyo", "Oregon"], ["Oregon", "Ashburn"], ["Ashburn", "São Paulo"], ["São Paulo", "Cape Town"],
      ["Cape Town", "Johannesburg"], ["Jurong", "Sydney"], ["Astana", "Tashkent"], ["Hamina", "Frankfurt"],
      ["Lagos", "Frankfurt"], ["Hangzhou", "Tokyo"]
    ];
    const find = s => DCS.find(d => d.site.includes(s));
    pairs.forEach(([a, b], i) => {
      const A = find(a), B = find(b);
      if (A && B) LINKS.push({ a: A.v, b: B.v, phase: i * 0.37, speed: 0.12 + (i % 5) * 0.03 });
    });
  })();
  function slerp(a, b, f) {
    const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
    const om = Math.acos(dot); const so = Math.sin(om) || 1;
    const k1 = Math.sin((1 - f) * om) / so, k2 = Math.sin(f * om) / so;
    return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2];
  }

  function newStreak() {
    return { ang: Math.random() * Math.PI * 2, d: Math.random(), sp: 0.08 + Math.random() * 0.12, len: 40 + Math.random() * 90 };
  }

  // ---- Draw ----
  function draw(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!drag) {
      const target = reduceMotion ? 0.01 : (mouse && hoverVec ? 0.012 : 0.07);
      vel += (target - vel) * Math.min(1, dt * 2.5);
      rot += vel * dt;
    }
    ctx.clearRect(0, 0, W, H);

    // Background rays + streaks ("data flow")
    ctx.save();
    ctx.lineWidth = 1;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + 0.06;
      const r0 = R * 1.02, r1 = Math.max(W, H) * 1.3;
      const g = ctx.createLinearGradient(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      g.addColorStop(0, "rgba(34,211,238,0.10)"); g.addColorStop(1, "rgba(34,211,238,0)");
      ctx.strokeStyle = g;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
    }
    streaks.forEach(s => {
      s.d += s.sp * dt; if (s.d > 1) Object.assign(s, newStreak(), { d: 0 });
      const span = Math.max(W, H) * 0.9;
      const r = R * 1.03 + s.d * span;
      const x1 = cx + Math.cos(s.ang) * r, y1 = cy + Math.sin(s.ang) * r;
      const x0 = cx + Math.cos(s.ang) * (r - s.len), y0 = cy + Math.sin(s.ang) * (r - s.len);
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      const a = 0.55 * Math.sin(Math.PI * s.d);
      g.addColorStop(0, "rgba(34,211,238,0)"); g.addColorStop(1, `rgba(140,230,255,${a})`);
      ctx.strokeStyle = g; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    });
    ctx.restore();

    // Atmosphere glow
    let g = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.32);
    g.addColorStop(0, "rgba(14,165,233,0.45)");
    g.addColorStop(0.25, "rgba(34,211,238,0.16)");
    g.addColorStop(1, "rgba(34,211,238,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.32, 0, Math.PI * 2); ctx.fill();

    // Globe body
    g = ctx.createRadialGradient(cx, cy - R * 0.2, R * 0.1, cx, cy, R);
    g.addColorStop(0, "#040a14"); g.addColorStop(0.7, "#050c18"); g.addColorStop(1, "#071427");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

    // Rim light (brightest at top)
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    g = ctx.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.0);
    g.addColorStop(0, "rgba(34,211,238,0)"); g.addColorStop(1, "rgba(56,189,248,0.30)");
    ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = "rgba(56,189,248,0.9)"; ctx.shadowBlur = 24;
    g = ctx.createLinearGradient(0, cy - R, 0, cy);
    g.addColorStop(0, "rgba(186,240,255,0.95)"); g.addColorStop(1, "rgba(34,211,238,0)");
    ctx.strokeStyle = g; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.restore();

    // Dots
    const cosR = Math.cos(0.20); // hover radius ≈ 11.5°
    const hot = [];
    ctx.fillStyle = "#5fb9ff";
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const v = rotate(p.v);
      let target = 0;
      if (hoverVec && v[2] > 0) {
        const d = v[0] * hoverVec[0] + v[1] * hoverVec[1] + v[2] * hoverVec[2];
        if (d > cosR) target = Math.pow((d - cosR) / (1 - cosR), 0.8);
      }
      p.g += (target - p.g) * Math.min(1, dt * (target > p.g ? 10 : 2.2));
      if (v[2] <= 0.02) continue;
      const sx = cx + v[0] * R, sy = cy - v[1] * R;
      if (sy > H + 4 || sx < -4 || sx > W + 4) continue;
      const depth = v[2];
      if (p.g > 0.04) { hot.push([sx, sy, depth, p.g, p.s]); continue; }
      ctx.globalAlpha = 0.08 + depth * 0.42 * p.s;
      const s = (0.9 + depth * 1.1) * (R / 600 + 0.55);
      ctx.fillRect(sx - s / 2, sy - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    // Highlighted dots pop up like the inspiration
    for (const [sx, sy, depth, gl, ps] of hot) {
      const base = (0.9 + depth * 1.1) * (R / 600 + 0.55);
      const r = base * 0.5 + gl * (1.6 + ps * 1.6) * (R / 600 + 0.5);
      ctx.globalAlpha = 0.3 + 0.6 * gl * depth;
      ctx.fillStyle = `rgb(${Math.round(95 + 80 * gl)},${Math.round(185 + 50 * gl)},255)`;
      ctx.beginPath(); ctx.arc(sx, sy - gl * 2, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Network arcs
    const time = now / 1000;
    LINKS.forEach(L => {
      const seg = 40; let prev = null;
      ctx.lineWidth = 1;
      for (let i = 0; i <= seg; i++) {
        const f = i / seg;
        const m = slerp(L.a, L.b, f);
        const lift = 1 + Math.sin(Math.PI * f) * 0.12;
        const v = rotate([m[0] * lift, m[1] * lift, m[2] * lift]);
        const vis = v[2] > -0.05 || (v[0] * v[0] + v[1] * v[1]) > 1;
        const pt = [cx + v[0] * R, cy - v[1] * R, vis];
        if (prev && prev[2] && vis) {
          ctx.strokeStyle = "rgba(34,211,238,0.22)";
          ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(pt[0], pt[1]); ctx.stroke();
        }
        prev = pt;
      }
      // traveling packet
      const f = ((time * L.speed + L.phase) % 1);
      const m = slerp(L.a, L.b, f); const lift = 1 + Math.sin(Math.PI * f) * 0.12;
      const v = rotate([m[0] * lift, m[1] * lift, m[2] * lift]);
      if (v[2] > -0.05 || (v[0] * v[0] + v[1] * v[1]) > 1) {
        ctx.save(); ctx.shadowColor = "#5eead4"; ctx.shadowBlur = 10; ctx.fillStyle = "#b5fff0";
        ctx.beginPath(); ctx.arc(cx + v[0] * R, cy - v[1] * R, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    });

    // Data center markers
    const pulse = (time % 2.4) / 2.4;
    DCS.forEach((d, i) => {
      const v = rotate(d.v);
      if (v[2] <= 0.05) { d.sx = null; return; }
      const sx = cx + v[0] * R, sy = cy - v[1] * R;
      d.sx = sx; d.sy = sy;
      const near = d._near;
      const a = 0.35 + v[2] * 0.65;
      ctx.save();
      ctx.globalAlpha = a;
      const pp = (pulse + i * 0.13) % 1;
      ctx.strokeStyle = `rgba(52,211,153,${(1 - pp) * 0.7})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(sx, sy, 3 + pp * (near ? 16 : 10), 0, Math.PI * 2); ctx.stroke();
      ctx.shadowColor = near ? "#a7f3d0" : "#34d399"; ctx.shadowBlur = near ? 16 : 8;
      ctx.fillStyle = near ? "#d1fae5" : "#34d399";
      ctx.beginPath(); ctx.arc(sx, sy, near ? 3.6 : 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    // Cursor reticle
    if (mouse && hoverVec) {
      ctx.save();
      ctx.strokeStyle = "rgba(186,240,255,0.55)"; ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 22, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      // connector lines to nearby DCs
      DCS.forEach(d => {
        if (!d._near || d.sx == null) return;
        ctx.strokeStyle = "rgba(52,211,153,0.35)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(mouse.x, mouse.y); ctx.lineTo(d.sx, d.sy); ctx.stroke();
      });
    }

    // Fade the bottom so the globe sinks into the page
    g = ctx.createLinearGradient(0, H * 0.72, 0, H);
    g.addColorStop(0, "rgba(4,7,13,0)"); g.addColorStop(1, "rgba(4,7,13,1)");
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.72, W, H * 0.28);
  }

  // ---- Hover info ----
  const NEAR_COS = Math.cos(16 * Math.PI / 180);
  function updateHover() {
    DCS.forEach(d => (d._near = false));
    if (!mouse) { hoverVec = null; hideTip(); return; }
    const hit = unproject(mouse.x, mouse.y);
    if (!hit) { hoverVec = null; hideTip(); return; }
    hoverVec = hit.rv;
    const cv = toVec(hit.lat, hit.lon);
    const scored = DCS.map(d => ({ d, dot: d.v[0] * cv[0] + d.v[1] * cv[1] + d.v[2] * cv[2] }))
      .sort((a, b) => b.dot - a.dot);
    const near = scored.filter(s => s.dot > NEAR_COS).slice(0, 5);
    near.forEach(s => (s.d._near = true));
    showTip(hit, near, scored[0]);
  }
  function km(dot) { return Math.round(Math.acos(Math.min(1, dot)) * 6371); }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  let tipKey = "";
  function showTip(hit, near, nearest) {
    if (!tip) return;
    const latS = `${Math.abs(hit.lat).toFixed(1)}°${hit.lat >= 0 ? "N" : "S"}`;
    const lonS = `${Math.abs(hit.lon).toFixed(1)}°${hit.lon >= 0 ? "E" : "W"}`;
    const key = near.map(n => n.d.site).join("|") + (near.length ? "" : nearest.d.site) + (window.i18n ? window.i18n.lang : "");
    if (key !== tipKey) {
      tipKey = key;
      let html;
      if (near.length) {
        html = `<div class="tip-head"><span class="tip-label">${esc(t("globe.nearby", "Data centers in this area"))}</span><span class="tip-coord" data-coord></span></div><ul>` +
          near.map(n => `<li><i></i><div><b>${esc(n.d.op)}</b><small>${esc(n.d.site)} · ${esc(n.d.country)}</small></div></li>`).join("") + "</ul>";
      } else {
        html = `<div class="tip-head"><span class="tip-label">${esc(t("globe.none", "No major facilities here"))}</span><span class="tip-coord" data-coord></span></div>` +
          `<div class="tip-empty">${esc(t("globe.nearest", "Nearest"))}: <b style="color:var(--text)">${esc(nearest.d.op)}</b> — ${esc(nearest.d.site)}, ${esc(nearest.d.country)} <span style="color:var(--dim)">(~${km(nearest.dot).toLocaleString()} km)</span></div>`;
      }
      tip.innerHTML = html;
    }
    const c = tip.querySelector("[data-coord]"); if (c) c.textContent = `${latS} ${lonS}`;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = mouse.x + 24, y = mouse.y + 24;
    if (x + tw > W - 12) x = mouse.x - tw - 24;
    if (x < 12) x = 12;
    if (y + th > H - 12) y = mouse.y - th - 24;
    tip.style.left = x + "px"; tip.style.top = y + "px";
    tip.classList.add("show");
  }
  function hideTip() { if (tip) tip.classList.remove("show"); tipKey = ""; }

  // ---- Input ----
  function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener("pointermove", e => {
    mouse = pos(e);
    if (drag) {
      const dx = mouse.x - drag.x; drag.x = mouse.x;
      rot += dx / R; vel = (dx / R) / Math.max(0.016, (performance.now() - drag.t) / 1000); drag.t = performance.now();
    }
  });
  // Touch fires pointerleave right after pointerup — keep the tapped point until the user taps elsewhere
  canvas.addEventListener("pointerleave", e => { if (!drag && e.pointerType === "mouse") mouse = null; });
  document.addEventListener("pointerdown", e => { if (e.target !== canvas) mouse = null; });
  canvas.addEventListener("pointerdown", e => {
    mouse = pos(e);
    drag = { x: mouse.x, t: performance.now() }; canvas.classList.add("dragging");
    canvas.setPointerCapture(e.pointerId);
  });
  const endDrag = e => {
    if (!drag) return; drag = null; canvas.classList.remove("dragging");
    vel = Math.max(-1.5, Math.min(1.5, vel));
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", e => { endDrag(e); mouse = null; }); // vertical scroll on touch
  window.addEventListener("resize", resize);
  document.addEventListener("langchange", () => { tipKey = ""; });

  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) { last = performance.now(); requestAnimationFrame(loop); } }).observe(hero);

  function loop(now) {
    if (!visible) return;
    updateHover();
    draw(now);
    requestAnimationFrame(loop);
  }
  resize();
  requestAnimationFrame(loop);
})();
