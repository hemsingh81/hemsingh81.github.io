/* Learning Lab: short films. A film is a list of scenes; each scene is a drawing (SVG) and some lines. The reading player
   speaks the lines, so play, pause, the time bar, the speed and the voices are the same as for a page.
   Every moment can be drawn from nothing (show(k)), so jumping to any place in the film always gives the right picture. */
(() => {
  const films = {}, NS = "http://www.w3.org/2000/svg";
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- 1. Drawing ---------- */
  const g = (id, x, y, inner, { s = 1, c = "" } = {}) => `<g transform="translate(${x} ${y}) scale(${s})"><g data-id="${id}" class="${c}">${inner}</g></g>`;
  const text = (x, y, t, { size = 20, fill = "#22303c", w = 600, a = "middle", id = "", c = "" } = {}) =>
    `<text x="${x}" y="${y}" text-anchor="${a}" font-size="${size}" font-weight="${w}" fill="${fill}"${id ? ` data-id="${id}"` : ""} class="${c}">${esc(t)}</text>`;

  // Soft light: laid over skin, cloth, walls and tables, so flat colours get a little depth
  const DEFS = `<defs>
    <radialGradient id="fl-skin" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#3a1408" stop-opacity=".34"/></radialGradient>
    <linearGradient id="fl-cloth" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
    <linearGradient id="fl-down" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
    <radialGradient id="fl-room" cx=".84" cy=".12" r="1.1"><stop offset="0" stop-color="#fff6dc" stop-opacity=".62"/><stop offset=".45" stop-color="#fff6dc" stop-opacity=".08"/><stop offset="1" stop-color="#2a1a10" stop-opacity=".26"/></radialGradient>
    <radialGradient id="fl-board" cx=".5" cy=".42" r=".8"><stop offset="0" stop-color="#6f95c4" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity=".26"/></radialGradient></defs>`;
  const HAIR = {
    short: (h) => `<path d="M-33 -74C-38 -116 38 -116 33 -74C28 -90 14 -95 0 -94C-14 -95 -28 -90 -33 -74Z" fill="${h}"/>`,
    old: (h) => `<path d="M-33 -68C-42 -92 -28 -106 -20 -104C-26 -92 -30 -82 -30 -70ZM33 -68C42 -92 28 -106 20 -104C26 -92 30 -82 30 -70Z" fill="${h}"/>`,
    bun: (h) => `<circle cx="0" cy="-116" r="14" fill="${h}"/><path d="M-34 -66C-40 -116 40 -116 34 -66C30 -88 12 -96 0 -98C-12 -96 -30 -88 -34 -66Z" fill="${h}"/><path d="M-4 -101C-14 -99 -26 -90 -31 -76" stroke="#d9dbe0" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-24 -126L22 -108" stroke="#e8a33d" stroke-width="5" stroke-linecap="round"/><path d="M22 -108l6 2.4" stroke="#33302c" stroke-width="4" stroke-linecap="round"/>`,
    knot: (h) => `<circle cx="0" cy="-116" r="14" fill="${h}"/><path d="M-34 -66C-40 -116 40 -116 34 -66C30 -88 12 -96 0 -98C-12 -96 -30 -88 -34 -66Z" fill="${h}"/>`,
    curly: (h) => `<g fill="${h}"><circle cx="-27" cy="-88" r="11"/><circle cx="-17" cy="-102" r="13"/><circle cx="2" cy="-107" r="14"/><circle cx="19" cy="-101" r="13"/><circle cx="28" cy="-87" r="11"/><circle cx="0" cy="-96" r="14"/></g>`,
    plait: (h) => `<path d="M-34 -62C-42 -118 42 -118 34 -62C31 -88 10 -95 -4 -99C-14 -93 -30 -86 -34 -62Z" fill="${h}"/><path d="M31 -72C44 -54 40 -34 36 -20C32 -4 38 8 34 26" stroke="${h}" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M30 -40l14 5M29 -22l14 5M29 -4l13 4" stroke="#0003" stroke-width="2.5"/><circle cx="34" cy="28" r="5" fill="#e5484d"/>`,
    long: (h) => `<path d="M-37 -58C-46 -120 46 -120 37 -58C40 -34 40 -12 34 4L22 -8C30 -40 30 -66 24 -80C8 -84 -8 -92 -14 -98C-20 -88 -28 -78 -28 -60C-30 -36 -28 -20 -22 -8L-34 4C-40 -12 -40 -34 -37 -58Z" fill="${h}"/>`,
    bob: (h) => `<path d="M-37 -58C-46 -120 46 -120 37 -58C39 -46 38 -36 33 -30C26 -30 24 -38 27 -48C30 -62 28 -76 24 -80C8 -84 -8 -92 -14 -98C-20 -88 -28 -78 -28 -60C-28 -50 -27 -42 -25 -34C-30 -28 -36 -34 -37 -42C-38 -48 -38 -54 -37 -58Z" fill="${h}"/>`,
    side: (h) => `<path d="M-34 -70C-40 -114 30 -122 35 -78C36 -72 34 -70 33 -68C30 -84 20 -90 6 -90C-10 -90 -24 -94 -28 -90C-31 -84 -32 -78 -34 -70Z" fill="${h}"/>`,
    cap: (h) => `<path d="M-32 -62V-82M32 -62V-82" stroke="${h}" stroke-width="7" stroke-linecap="round"/><path d="M-35 -84C-36 -120 36 -120 35 -84C20 -90 -20 -90 -35 -84Z" fill="#7a4b2a"/><path d="M-35 -84C-20 -91 20 -91 35 -84L35 -79C20 -86 -20 -86 -35 -79Z" fill="#5f3820"/>`,
  };
  const person = (id, x, y, { skin = "#b97a4b", hair = "#1f1b1a", style = "short", cloth = "#3b6ea5", trim = "#fff5", moustache = "", beard = "", glasses = false, bindi = false, tired = false, shawl = "", tag = "", s = 1, c = "" }) => g(id, x, y, `
    <path d="M-66 70C-66 18 -52 -8 -20 -16L20 -16C52 -8 66 18 66 70Z" fill="${cloth}"/><path d="M-66 70C-66 18 -52 -8 -20 -16L20 -16C52 -8 66 18 66 70Z" fill="url(#fl-cloth)"/><path d="M-40 70C-42 48 -44 34 -40 20M42 70C43 50 45 36 41 20M8 70C6 52 10 38 6 24" stroke="#0002" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M-14 -18L0 8L14 -18Z" fill="${skin}"/><path d="M-16 -17L0 12L16 -17" fill="none" stroke="${trim}" stroke-width="4"/>
    ${shawl ? `<path d="M-60 30C-50 -4 -34 -14 -18 -16C-10 14 6 44 34 70L-10 70C-34 58 -50 46 -60 30Z" fill="${shawl}"/><path d="M-60 30C-50 -4 -34 -14 -18 -16C-10 14 6 44 34 70L-10 70C-34 58 -50 46 -60 30Z" fill="url(#fl-cloth)"/><path d="M-44 0C-34 28 -14 52 12 70M-32 -8C-22 22 -4 48 22 70" stroke="#0002" stroke-width="2" fill="none"/>` : ""}
    <rect x="-11" y="-44" width="22" height="32" rx="9" fill="${skin}"/><path d="M-11 -26C-5 -17 7 -17 11 -26L11 -38L-11 -38Z" fill="#3a140838"/>
    <g class="head">
      <circle cx="-32" cy="-68" r="7" fill="${skin}"/><circle cx="32" cy="-68" r="7" fill="${skin}"/>
      <path d="M-32 -76C-32 -112 32 -112 32 -76C32 -50 18 -32 0 -32C-18 -32 -32 -50 -32 -76Z" fill="${skin}"/><path d="M-34 -70q-3 4 0 7M34 -70q3 4 0 7" stroke="#3a14084d" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M-32 -76C-32 -112 32 -112 32 -76C32 -50 18 -32 0 -32C-18 -32 -32 -50 -32 -76Z" fill="url(#fl-skin)"/><ellipse cx="-19" cy="-57" rx="7" ry="4.5" fill="#d8453022"/><ellipse cx="19" cy="-57" rx="7" ry="4.5" fill="#d8453022"/>
      ${beard ? `<path d="M-32 -68C-31 -44 -18 -30 0 -30C18 -30 31 -44 32 -68C26 -56 16 -56 0 -57C-16 -56 -26 -56 -32 -68Z" fill="${beard}"/>` : ""}
      ${HAIR[style](hair)}${/old|cap|curly/.test(style) ? "" : `<path d="M-19 -98C-9 -104 8 -105 18 -99" stroke="#fff" stroke-opacity=".17" stroke-width="4" fill="none" stroke-linecap="round"/>`}
      <g class="eyes"><path d="M-19 -69Q-12 -77 -5 -69Q-12 -63.5 -19 -69ZM5 -69Q12 -77 19 -69Q12 -63.5 5 -69Z" fill="#fbf6f0"/><g class="gaze"><circle cx="-12" cy="-69.6" r="3.7" fill="#3b2416"/><circle cx="12" cy="-69.6" r="3.7" fill="#3b2416"/><circle cx="-10.8" cy="-71" r="1.1" fill="#fff"/><circle cx="13.2" cy="-71" r="1.1" fill="#fff"/></g><path d="M-19.5 -69Q-12 -78 -4.5 -69M4.5 -69Q12 -78 19.5 -69" stroke="#24140d" stroke-width="1.9" fill="none" stroke-linecap="round"/></g>
      ${tired ? `<path d="M-18 -74h12M6 -74h12" stroke="${skin}" stroke-width="5"/><path d="M-17 -72h11M6 -72h11" stroke="#0006" stroke-width="1.8"/><path d="M-17 -61q5 3 10 0M7 -61q5 3 10 0" stroke="#0003" stroke-width="2" fill="none"/>` : ""}
      <path class="brows" d="M-19 -81q7 -4 13 0M6 -81q6 -4 13 0" stroke="${style === "curly" ? hair : hair === "#e4e4e4" ? "#bbb" : hair}" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path d="M1.500 -69q4 8 .5 11q-3 2 -6 0" stroke="#3a140866" stroke-width="1.9" fill="none" stroke-linecap="round"/><path d="M-1 -70v8" stroke="#fff" stroke-opacity=".16" stroke-width="3" stroke-linecap="round"/>
      ${bindi ? `<circle cx="0" cy="-84" r="2.6" fill="#c8243b"/>` : ""}
      ${glasses ? `<g fill="#ffffff2e" stroke="#2b2b2b" stroke-width="2.4"><circle cx="-12" cy="-69" r="10"/><circle cx="12" cy="-69" r="10"/><path d="M-2 -70h4M-22 -71l-9 -2M22 -71l9 -2"/></g>` : ""}
      <g class="smile"><path d="M-9 -48.500q9 7 18 0q-9 2.500 -18 0Z" fill="#a4483c"/><path d="M-9.500 -48.700q9.500 4.400 19 0" stroke="#6b2a22" stroke-width="1.8" fill="none" stroke-linecap="round"/></g>
      <g class="mouth"><path d="M-9 -48Q0 -52 9 -48Q7 -39 0 -39Q-7 -39 -9 -48Z" fill="#571d1a"/><path d="M-6.500 -48.300Q0 -50.500 6.500 -48.300L6 -46.300H-6Z" fill="#fff"/><path d="M-9 -48Q0 -52 9 -48Q7 -39 0 -39Q-7 -39 -9 -48Z" fill="none" stroke="#a4483c" stroke-width="1.8" stroke-linejoin="round"/></g>
      ${moustache ? `<path d="M0 -55C-6 -60 -17 -58 -20 -50C-13 -52 -6 -50 0 -52C6 -50 13 -52 20 -50C17 -58 6 -60 0 -55Z" fill="${moustache}"/>` : ""}
    </g>
    ${tag ? `<g transform="translate(-34 26) rotate(-4)"><rect x="-2" width="46" height="24" rx="4" fill="#fff"/><rect x="-2" width="46" height="7" rx="3" fill="#e5484d"/><path d="M4 15h32M4 19h20" stroke="#8793a0" stroke-width="2"/></g>` : ""}`, { s, c: "person " + c });

  const parcel = (id, x, y, { s = 1, label = "SEALED", c = "" } = {}) => g(id, x, y, `
    <ellipse cx="0" cy="2" rx="62" ry="7" fill="#0003"/>
    <g class="box"><path d="M-55 -70L-38 -88L58 -88L55 -70Z" fill="#d8a566"/><rect x="-55" y="-70" width="110" height="70" rx="3" fill="#c48d4c"/><path d="M-8 -70L4 -88L22 -88L12 -70Z" fill="#efd9a7"/><rect x="-8" y="-70" width="20" height="26" fill="#e7cc92"/>
    <g transform="translate(-46 -36)"><rect width="66" height="27" rx="3" fill="#ffd54a"/><text x="33" y="19" font-size="14" font-weight="800" text-anchor="middle" fill="#3a2b08">${esc(label)}</text></g></g>`, { s, c });
  const crow = (id, x, y, t = "KUKDOO-KOO!", s = 1) => g(id, x, y, `<path d="M-104 0L-84 -13L-92 -32L-64 -29L-56 -48L-30 -36L-8 -54L10 -37L38 -49L48 -30L78 -34L74 -14L106 -4L82 9L92 28L62 27L50 44L24 32L0 48L-16 32L-46 43L-54 26L-84 28L-78 11Z" fill="#ffdf57" stroke="#d9891e" stroke-width="4" stroke-linejoin="round"/>${text(0, 6, t, { size: 22, w: 800, fill: "#7a2b10" })}`, { s, c: "h burst" });
  const rooster = (id, x, y, { s = 1, c = "" } = {}) => g(id, x, y, `
    <path d="M34 -40C62 -62 66 -20 44 -8ZM36 -48C54 -84 76 -46 48 -28Z" fill="#1f8a5b"/>
    <path d="M-14 0v12M14 0v12M-22 13h16M6 13h16" stroke="#e07b1a" stroke-width="5" stroke-linecap="round"/>
    <circle cx="4" cy="-36" r="38" fill="#2ba36c"/><g class="rhead"><path d="M-36 -100C-34 -116 -26 -112 -24 -104C-20 -118 -10 -114 -11 -103C-4 -112 4 -106 0 -94Z" fill="#e5484d"/><path d="M-38 -50C-44 -92 -8 -112 6 -84C12 -70 8 -54 4 -46Z" fill="#f08c2e"/><path d="M-36 -82L-54 -76L-36 -70Z" fill="#ffc531"/><path class="beak" d="M-36 -72L-50 -70L-35 -64Z" fill="#e6a817"/><circle cx="-20" cy="-84" r="5" fill="#fff"/><circle cx="-21" cy="-84" r="2.6" fill="#111"/><path d="M-34 -64q-3 12 4 14q6 -4 2 -14z" fill="#e5484d"/></g>
    <circle cx="6" cy="-30" r="25" fill="#fff" stroke="#155c3e" stroke-width="4"/><g stroke="#155c3e" stroke-width="3" stroke-linecap="round"><path d="M6 -50v4M6 -14v4M-14 -30h4M22 -30h4"/><path class="hand" d="M6 -30v-15"/><path d="M6 -30l10 6"/></g>`, { s, c });
  const clockFace = (x, y, r, col, k) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#fffaf0" stroke="${col}" stroke-width="${r / 5}"/><g class="hands" style="--d:${-k * 3.7}s"><path d="M0 0V${-r * 0.62}" stroke="#333" stroke-width="${r / 11}" stroke-linecap="round"/></g><path d="M0 0L${r * 0.36} ${r * 0.18}" stroke="#333" stroke-width="${r / 8}" stroke-linecap="round"/><circle r="${r / 11}" fill="#c0392b"/></g>`;
  const places = new Map();                              // boxes and people of the picture: id → [x, y, half width, half height]
  const drum = (id, x, y, label, { w = 124, h = 92, fill = "#dfe8f5", ink = "#1f2f45", c = "" } = {}) => { places.set(id, [x, y, w / 2, h / 2]); const a = w / 2, b = h / 2 - 12; return g(id, x, y, `<ellipse cx="2" cy="${b + 6}" rx="${a}" ry="13" fill="#0003"/><path d="M${-a} ${-b}V${b}C${-a} ${b + 16} ${a} ${b + 16} ${a} ${b}V${-b}Z" fill="${fill}"/><path d="M${-a} ${-b}V${b}C${-a} ${b + 16} ${a} ${b + 16} ${a} ${b}V${-b}Z" fill="url(#fl-down)" fill-opacity=".6"/><ellipse cy="${-b}" rx="${a}" ry="13" fill="#f7faff" stroke="#b9c8dd" stroke-width="2"/>${text(0, 14, label, { size: 18.5, w: 700, fill: ink })}`, { c: "node " + c }); };
  const wallClock = (x, y, h, m, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><circle r="30" fill="#fffaf0" stroke="#7a4b2a" stroke-width="6"/>${[0, 90, 180, 270].map((a) => `<path d="M0 -24v5" transform="rotate(${a})" stroke="#7a6a5c" stroke-width="3"/>`).join("")}<path d="M0 0V-13" transform="rotate(${(h % 12) * 30 + m / 2})" stroke="#333" stroke-width="4.500" stroke-linecap="round"/><path d="M0 0V-20" transform="rotate(${m * 6})" stroke="#333" stroke-width="3" stroke-linecap="round"/><circle r="3" fill="#c0392b"/></g>`;
  const node = (id, x, y, label, { w = 124, h = 54, fill = "#f4f7fb", ink = "#1f2f45", icon = "", c = "" } = {}) => (places.set(id, [x, y, w / 2, h / 2]), 0) || g(id, x, y, `<rect x="${-w / 2 + 2}" y="${-h / 2 + 5}" width="${w - 4}" height="${h}" rx="13" fill="#0003"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="12" fill="${fill}"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="12" fill="url(#fl-down)" fill-opacity=".6"/>${icon ? `<text x="${-w / 2 + 21}" y="7" font-size="20" text-anchor="middle">${icon}</text>` : ""}${text(icon ? 14 : 0, 7, label, { size: 18.5, w: 700, fill: ink })}<circle class="lamp" cx="${w / 2 - 4}" cy="${-h / 2 + 4}" r="8" fill="#35c46a" stroke="#0f2138" stroke-width="3"/>`, { c: "node " + c });
  const wire = (id, x1, y1, x2, y2, c = "") => `<path data-id="${id}" class="wire ${c}" d="M${x1} ${y1}L${x2} ${y2}"/>`;
  const bubble = (id, x, y, t, { fill = "#dff5e3", w = 0, c = "h" } = {}) => { const W = w || t.length * 9.6 + 26; return g(id, x, y, `<path d="M${-W / 2 + 10} -18H${W / 2 - 10}Q${W / 2} -18 ${W / 2} -8V8Q${W / 2} 18 ${W / 2 - 10} 18H${-W / 2 + 26}L${-W / 2 + 8} 28L${-W / 2 + 12} 18H${-W / 2 + 10}Q${-W / 2} 18 ${-W / 2} 8V-8Q${-W / 2} -18 ${-W / 2 + 10} -18Z" fill="${fill}" stroke="#0002"/>${text(0, 6, t, { size: 17, w: 600 })}`, { c }); };
  const bike = (id, x, y, s = 1) => g(id, x, y, `<circle cx="-26" cy="0" r="14" fill="none" stroke="#e8eef7" stroke-width="5"/><circle cx="28" cy="0" r="14" fill="none" stroke="#e8eef7" stroke-width="5"/><path d="M-26 0L-8 -22L16 -22L28 0M-8 -22L4 0L-26 0" stroke="#ff9f43" stroke-width="6" fill="none" stroke-linejoin="round"/><path d="M16 -22l-2 -14h10" stroke="#ff9f43" stroke-width="5" fill="none"/><path d="M-12 -26C-14 -50 0 -56 6 -46L14 -32" stroke="#ffd54a" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="6" cy="-64" r="11" fill="#b97a4b"/><path d="M-6 -66A12 12 0 0 1 18 -66Z" fill="#e5484d"/><rect x="-42" y="-44" width="24" height="22" rx="3" fill="#c48d4c"/>`, { s });

  // The people of the two story courses: always the same face and the same voice
  const M1 = /daniel|george|arthur/i, M2 = /rishi|aman|alex/i, W1 = /tessa|moira/i, W2 = /karen|samantha/i;
  const team = {
    gargi: { name: "Sunita, principal architect", color: "#7fe0d8", voice: "bf_emma", like: W1, pitch: 0.95, face: { style: "bun", hair: "#2a2422", cloth: "#12777a", shawl: "#e8a33d", bindi: true, skin: "#b27446" } },
    nachiket: { name: "Rohan, junior architect", color: "#ffb08a", voice: "am_fenrir", like: M2, pitch: 1.3, face: { style: "curly", hair: "#241c1a", cloth: "#e2703a", skin: "#c58a5a" } },
    lopamudra: { name: "Nisha, data architect", color: "#ff9fcb", voice: "af_bella", like: W2, pitch: 1.1, face: { style: "plait", hair: "#1d1716", cloth: "#a5366f", glasses: true, bindi: true, skin: "#bd8050" } },
    tukaram: { name: "Suresh, operations lead", color: "#b9dda9", voice: "bm_george", like: M1, pitch: 1, face: { style: "cap", hair: "#cfcfcf", beard: "#dcdcdc", cloth: "#4d6b45", skin: "#9a5f37" } },
    dhananjay: { name: "Manoj, performance and cost", color: "#ffd98a", voice: "bm_fable", like: M1, pitch: 0.9, face: { style: "side", hair: "#1f1a18", glasses: true, moustache: "#1f1a18", cloth: "#59616d", trim: "#ffd54a", skin: "#a8693c" } },
    maitreyi: { name: "Shweta, quality architect", color: "#c9b6ff", voice: "af_sarah", like: W1, pitch: 1.1, face: { style: "bob", hair: "#211a1c", cloth: "#5b4aa0", skin: "#c48a5b" } },
    falguni: { name: "Emma, head of the game studio", color: "#ffc98f", voice: "af_aoede", like: W2, pitch: 1, face: { style: "long", hair: "#2b1c18", cloth: "#d2452f", trim: "#ffd54a", bindi: true, skin: "#bb7b4a" } },
    harishchandra: { name: "David, head of the platform", color: "#9cc7ff", voice: "am_michael", like: M2, pitch: 0.9, face: { style: "old", hair: "#d9d9d9", moustache: "#e6e6e6", cloth: "#2f5d8c", skin: "#a96b3d" } },
    janardan: { name: "John, field head", color: "#c7e59a", voice: "am_michael", like: M2, pitch: 0.92, face: { style: "short", hair: "#8d8780", beard: "#9b958d", cloth: "#7a6a35", trim: "#e9dca8", skin: "#95592f" } },
    mandakini: { name: "Linda, head of finance", color: "#ffb3c7", voice: "bf_isabella", like: W1, pitch: 0.9, face: { style: "knot", hair: "#6b6460", cloth: "#7b2d52", shawl: "#d9b45a", glasses: true, bindi: true, skin: "#b87a4a" } },
    damayanti: { name: "Sunita, founder of Tala Chabi", color: "#ffd08a", voice: "bf_isabella", like: W1, pitch: 0.92, face: { style: "knot", hair: "#3a3432", cloth: "#8c3b2e", shawl: "#d8c08a", bindi: true, skin: "#b57748" } },
    trivikram: { name: "Sanjay, identity and access", color: "#b7d7ff", voice: "bm_george", like: M1, pitch: 1, face: { style: "short", hair: "#2a2523", beard: "#2f2a27", cloth: "#34586e", tag: "x", skin: "#94592f" } },
    kalindi: { name: "Shweta, application tester", color: "#a9ecc4", voice: "af_heart", like: W2, pitch: 1.12, face: { style: "plait", hair: "#1c1615", cloth: "#2f8f6b", bindi: true, skin: "#c08652" } },
    ratnakar: { name: "Suresh, incident lead", color: "#ffe08a", voice: "bm_fable", like: M1, pitch: 0.88, face: { style: "side", hair: "#77716c", moustache: "#77716c", glasses: true, cloth: "#6a5a3c", skin: "#a3683d" } },
    padmaja: { name: "Ritu, cloud engineer", color: "#d5b8ff", voice: "af_kore", like: W1, pitch: 1.12, face: { style: "bob", hair: "#1b1517", cloth: "#7a3fa0", skin: "#a96c40" } },
    somnath: { name: "Rohan, junior analyst", color: "#ff9f9f", voice: "am_puck", like: M2, pitch: 1.28, face: { style: "curly", hair: "#1f1816", glasses: true, cloth: "#c23b3b", skin: "#c18755" } },
    digambar: { name: "Gopal, who sells tea", color: "#e3d3b5", voice: "am_michael", like: M2, pitch: 0.92, face: { style: "cap", hair: "#5a5450", moustache: "#5a5450", cloth: "#e7e2d6", trim: "#b9a88a", skin: "#8f5630" } },
    kamakshi: { name: "Mary, head of operations", color: "#ffbf9f", voice: "af_sarah", like: W1, pitch: 1, face: { style: "long", hair: "#231a18", cloth: "#c2572b", bindi: true, skin: "#b47546" } },
    vaijayanti: { name: "Linda, head of finance", color: "#f3b6e2", voice: "af_aoede", like: W2, pitch: 0.95, face: { style: "knot", hair: "#241d1b", cloth: "#9c2f7a", shawl: "#f0c75e", bindi: true, skin: "#b97a4b" } },
    mandira: { name: "Lisa, director of services", color: "#a8dfff", voice: "bf_emma", like: W1, pitch: 0.95, face: { style: "bob", hair: "#4a4240", glasses: true, cloth: "#2a6f97", bindi: true, skin: "#c08757" } },
    narayani: { name: "Linda, managing director", color: "#ffd3a1", voice: "af_bella", like: W2, pitch: 0.92, face: { style: "knot", hair: "#8d8681", cloth: "#2e6b4a", shawl: "#e6d6ae", bindi: true, skin: "#ad6f42" } },
  };
  // Everybody else gets a face and a voice from the number behind their name in explain/cast.json ("w12", "m5"): always the same
  const CLOTH = ["#3d6f8e", "#a6583c", "#4f7a55", "#7d5a94", "#b0812f", "#2f7f7c", "#94485f", "#5c6f9e", "#7c7a3e", "#8a5b3f", "#46698a", "#a0567a"], SKIN = ["#b97a4b", "#a96b3d", "#c58a5a", "#94592f", "#bd8050"], INK = ["#1f1b1a", "#2a211d", "#241a18", "#3a302b", "#1c1817"];
  const fixed = new Set(Object.keys(team));
  const people = (list) => { Object.entries(list).forEach(([id, [code, name, more]]) => {
    if (fixed.has(id)) return;
    const w = code[0] === "w", n = +code.slice(1), old = n % 11 === 7;
    const face = more && more.style ? more : { style: (w ? ["plait", "long", "knot", "bob", "bun"] : ["short", "side", "curly", "short", "old"])[n % 5].replace("bun", "knot"), hair: old || (!w && n % 5 === 4) ? "#a8a29c" : INK[n % 5], cloth: CLOTH[(n * 5 + (w ? 3 : 0)) % 12], skin: SKIN[(n * 3 + 1) % 5], glasses: n % 4 === 1, ...(w ? { bindi: n % 3 !== 1, shawl: n % 5 === 2 ? "#dcc48c" : "" } : { moustache: n % 3 === 0 ? (n % 5 === 4 ? "#d9d5d0" : INK[n % 5]) : "", beard: n % 7 === 5 ? INK[n % 5] : "" }), ...more };
    team[id] = { name, color: ["#ffd08a", "#a8dfff", "#b9e3b0", "#ffbfa8", "#d8c2ff", "#f6c6dd", "#a6e6dc"][n % 7], voice: (w ? ["af_heart", "af_sarah", "bf_emma", "af_kore", "af_aoede", "bf_isabella", "af_bella"] : ["am_michael", "am_fenrir", "bm_george", "am_puck", "bm_fable"])[n % (w ? 7 : 5)], like: w ? [W1, W2][n % 2] : [M1, M2][n % 2], pitch: [1, 1.12, 0.92, 1.05][n % 4], face };
  }); return alike(); };
  // One name is one person: the same face and voice in every film. Customers with one name are different people, so they keep their own face
  const LOOK = {}, OWN = /^(Raju|Sonu|Babu|Shyam|Geeta|Radha|Asha|Lata|Usha|The|A|An)\b/, US = /^(Mary|Sarah|Emma|Linda|Lisa|Jennifer|Susan)\b/;
  const alike = () => { Object.values(team).forEach((p) => {
    const n = p.name.replace(/^Dr /, "").split(/[^A-Za-z]/)[0]; if (OWN.test(n)) return;
    const q = LOOK[n] = LOOK[n] || p; if (US.test(n)) q.face.bindi = false;
    if (q !== p) Object.assign(p, { color: q.color, voice: q.voice, like: q.like, pitch: q.pitch, face: q.face });
  }); return team; };
  people({      // the other courses: one face and one voice for each person, in every film
    saarthi: ["m2", "Saarthi, the assistant", {style: "short"}],
    tanvi: ["w5", "Nisha, database engineer", {style: "plait", glasses: 1, bindi: 1, hair: "#1f1b1a", cloth: "#2f8f6b", skin: "#bd8050"}],
    nikhil: ["m8", "Suresh, keeps the site running", {style: "short", hair: "#1f1b1a", beard: "#2a211d", cloth: "#2f5d8c", skin: "#a96b3d"}],
    kunal: ["m9", "Raju, a young customer", {style: "curly", hair: "#1f1b1a", cloth: "#d9a92f", skin: "#c98d5b"}],
    vasanth: ["m48", "Varun, a cooking creator", {style: "short", hair: "#1f1b1a", moustache: "#2a211d", cloth: "#c8912f", trim: "#fffaf0", skin: "#a96b3d"}],
    amma: ["w47", "Amma, Rajesh's mother", {style: "knot", hair: "#8d8681", bindi: 1, cloth: "#4f7a55", shawl: "#7ea37f", skin: "#b97a4b"}],
    rupali: ["w80", "Pooja, mobile developer", {style: "bob", hair: "#1f1b1a", bindi: 1, cloth: "#3f74a8", skin: "#bd8050"}],
    madhavi: ["w81", "Kavita, the interviewer", {style: "bun", hair: "#3b3331", glasses: true, cloth: "#5a6fa8", shawl: "#d9c7a3", skin: "#c08a5a"}],
    tanay: ["m86", "Rohan, who has an interview today", {style: "side", hair: "#1e1a19", cloth: "#3c8a78", skin: "#b67a4c"}],
    raghunandan: ["m92", "Arjun, who tells the stories", {style: "side", hair: "#a39d96", moustache: "#a39d96", glasses: true, cloth: "#5f7350", skin: "#b67a4c"}],
    jyotsna: ["w93", "Neha, new in the job", {style: "bob", hair: "#1f1a19", bindi: 1, cloth: "#d08a3a", skin: "#bd8050"}],
    phoolchand: ["m94", "Gopal, the tea seller", {style: "short", hair: "#3a322e", moustache: "#3a322e", cloth: "#8c4a52", trim: "#e8d9b8", skin: "#9c6238"}],
    chitralekha: ["w82", "Kiran, engineer on call", {style: "plait", hair: "#1d1716", bindi: 1, cloth: "#c96f4a", skin: "#a9713f"}],
    anasuya: ["w33", "Dr Sarah, medical lead", {cloth: "#e9eef0", trim: "#4f7a55", skin: "#b97a4b", style: "knot", hair: "#8d8681", glasses: 1}],
    urmila: ["w7", "Emma, the wedding planner", {cloth: "#7a3558", skin: "#b97a4b", style: "knot", hair: "#6b5a50", shawl: "#d9b45a", bindi: 1}],
    yashoda: ["w33", "Mary, chief librarian", {cloth: "#3d6f8e", skin: "#b97a4b", style: "plait", shawl: "#dcc48c", bindi: 1, hair: "#8d8681"}],
    pundalik: ["m28", "John, head of IT", {cloth: "#7d5a94", skin: "#c58a5a", style: "short", hair: "#a09891", moustache: "#a09891"}],
    bhargavi: ["w66", "Sarah, product head", {cloth: "#94485f", skin: "#bd8050", style: "long", shawl: "#c9b6d6", bindi: 1, hair: "#2a211d"}],
    sudama: ["m29", "James, head of the shop app", {cloth: "#8a5b3f", skin: "#a96b3d", style: "side", hair: "#2a211d", beard: "#2a211d", glasses: 1}],
    mrinalini: ["w61", "Emma, product owner", {cloth: "#4f7a55", skin: "#94592f", style: "knot", glasses: 1, hair: "#3a302b"}],
    devdutt: ["m74", "Robert, film producer", {cloth: "#2f7f7c", skin: "#b97a4b", style: "side", hair: "#a09891"}],
    vasundhara: ["w59", "Lisa, technology head", {cloth: "#7c7a3e", skin: "#c58a5a", style: "bob", bindi: 1, hair: "#1f1b1a"}],
    narottam: ["m73", "John, head of operations", {cloth: "#a6583c", skin: "#bd8050", style: "old", hair: "#a09891", moustache: "#a09891"}],
    kadambari: ["w59", "Jennifer, founder", {cloth: "#b0812f", skin: "#a96b3d", style: "plait", shawl: "#dcc48c", bindi: 1, hair: "#2a211d"}],
    madhusudan: ["m76", "David, head of IT", {cloth: "#5c6f9e", skin: "#94592f", style: "side", hair: "#2a211d", beard: "#2a211d"}],
    chitrangada: ["w66", "Sarah, product head", {cloth: "#3d6f8e", skin: "#b97a4b", style: "long", hair: "#3a302b"}],
    ambalika: ["w61", "Mary, head of the cold chain", {cloth: "#7d5a94", skin: "#c58a5a", style: "knot", bindi: 1, glasses: 1, hair: "#1f1b1a"}],
    shakuntala: ["w63", "Lisa, service head", {cloth: "#94485f", skin: "#bd8050", style: "bob", shawl: "#e0b58a", bindi: 1, hair: "#2a211d"}],
    lakshmikant: ["m31", "Robert, department secretary", {cloth: "#8a5b3f", skin: "#a96b3d", style: "side", hair: "#332a26", glasses: 1}],
    vikramaditya: ["m75", "John, the client", {cloth: "#4f7a55", skin: "#94592f", style: "short", hair: "#1f1b1a", moustache: "#1f1b1a"}],
    sharmistha: ["w34", "Sarah, product head", {cloth: "#7d5a94", skin: "#c58a5a", style: "bob", hair: "#2a211d", shawl: "", glasses: 1, bindi: 1}],
    gopinath: ["m72", "Robert, the founder", {cloth: "#7c7a3e", skin: "#c58a5a", style: "side", hair: "#332a26"}],
    urvashi: ["w34", "Emma, head of ticketing", {cloth: "#a6583c", skin: "#bd8050", style: "plait", bindi: 1, hair: "#1f1b1a"}],
    bhairav: ["m71", "David, platform lead", {cloth: "#b0812f", skin: "#a96b3d", style: "short", hair: "#1f1b1a", moustache: "#1f1b1a"}],
    shrinivas: ["m22", "Robert, the client", {cloth: "#5c6f9e", skin: "#94592f", style: "side", hair: "#2a211d", beard: "#2a211d"}],
    suvarna: ["w60", "Mary, head of operations", {cloth: "#3d6f8e", skin: "#b97a4b", style: "long", shawl: "#c9b6d6", bindi: 1, hair: "#2a211d"}],
    indumati: ["w34", "Emma, the client", {cloth: "#7d5a94", skin: "#c58a5a", style: "knot", glasses: 1, hair: "#3a302b"}],
    vaidehi: ["w1", "Sunita, founder", {cloth: "#94485f", skin: "#bd8050", style: "plait", bindi: 1, hair: "#1f1b1a"}],
    madhavan: ["m3", "Vikram, technology head", {cloth: "#46618a", skin: "#a96b3d", style: "side", hair: "#8d8681", moustache: "#8d8681"}],
    sulochana: ["w0", "Swati, head of AI quality", {cloth: "#4f7a55", skin: "#94592f", style: "long", shawl: "#c9b6d6", bindi: 1, hair: "#8d8681"}],
    sahadev: ["m6", "Nikhil, trains the models", {cloth: "#2f7f7c", skin: "#b97a4b", style: "side", hair: "#2a211d", beard: "#2a211d", glasses: 1}],
    arundhati: ["w4", "Shweta, head of AI safety", {cloth: "#7c7a3e", skin: "#c58a5a", style: "knot", glasses: 1, hair: "#3a302b"}],
    balram: ["m1", "Suresh, on call", {cloth: "#a6583c", skin: "#bd8050", style: "side", hair: "#332a26"}],
    abhimanyu: ["m0", "Rohan, junior AI engineer", {cloth: "#b0812f", skin: "#a96b3d", style: "curly", hair: "#1f1b1a"}],
    kamlesh: ["m14", "Ashok, finance", {cloth: "#5c6f9e", skin: "#94592f", style: "side", hair: "#a09891", beard: "#a09891"}],
    trilok: ["m24", "John, head of operations", {cloth: "#3d6f8e", skin: "#b97a4b", style: "old", hair: "#a09891", glasses: 1}],
    savitri: ["w23", "Lisa, head of field teams", {cloth: "#7d5a94", skin: "#c58a5a", style: "bob", bindi: 1, hair: "#1f1b1a"}],
    shivani: ["w18", "Jennifer, principal", {cloth: "#94485f", skin: "#bd8050", style: "plait", shawl: "#dcc48c", bindi: 1, hair: "#2a211d"}],
    jahnavi: ["w18", "Mary, control room", {cloth: "#8a5b3f", skin: "#a96b3d", style: "long", hair: "#3a302b"}],
    padmavati: ["w17", "Linda, head of branches", {cloth: "#4f7a55", skin: "#94592f", style: "knot", shawl: "#b9d2c0", bindi: 1, glasses: 1, hair: "#8d8681"}],
    indrani: ["w28", "Susan, head of trips", {cloth: "#2f7f7c", skin: "#b97a4b", style: "bob", shawl: "#e0b58a", bindi: 1, hair: "#2a211d"}],
    purushottam: ["m38", "Robert, record keeper", {cloth: "#7c7a3e", skin: "#c58a5a", style: "short", hair: "#a09891", moustache: "#a09891"}],
    chaabi4: ["w19", "Radha, resident", {cloth: "#e8e2d6", trim: "#7d5a94", skin: "#bd8050", style: "plait", bindi: 1, hair: "#1f1b1a"}],
    chaabi5: ["w21", "Lata, resident", {cloth: "#3d6f8e", trim: "#dcc48c", skin: "#a96b3d", style: "bob", bindi: 1, hair: "#1f1b1a"}],
    chaabi6: ["m25", "Shyam, resident", {cloth: "#5a8a5f", skin: "#b97a4b", style: "short", hair: "#2a211d"}],
    chaabi7: ["m20", "Sonu, resident", {cloth: "#46618a", skin: "#94592f", style: "side", hair: "#1f1b1a"}],
    chaabi8: ["w24", "Asha, resident", {cloth: "#a65a4a", trim: "#e3d3a6", skin: "#b97a4b", style: "long", bindi: 1, hair: "#1f1b1a"}],
    lajwanti: ["w48", "Radha, a customer", {cloth: "#a6583c", skin: "#bd8050", style: "plait", shawl: "#dcc48c", hair: "#8d8681"}],
    sunaina: ["w58", "Geeta, a tailor", {cloth: "#b0812f", skin: "#a96b3d", style: "long", bindi: 1, hair: "#1f1b1a"}],
    ganpat: ["m53", "Raju, volunteer", {cloth: "#5c6f9e", skin: "#94592f", style: "curly", hair: "#2a211d"}],
    kavita: ["w77", "Geeta, teacher", {cloth: "#3d6f8e", skin: "#b97a4b", style: "knot", bindi: 1, glasses: 1, hair: "#2a211d"}],
    harishankar: ["m44", "Raju, a customer", {cloth: "#7d5a94", skin: "#c58a5a", style: "side", hair: "#a09891"}],
    fufa: ["m28", "Fufa-ji, the guest", {cloth: "#94485f", skin: "#bd8050", style: "old", hair: "#a09891", moustache: "#a09891", glasses: 1}],
    prabhu: ["m16", "Arjun, staff engineer", {cloth: "#8a5b3f", skin: "#a96b3d", style: "short", hair: "#1f1b1a", moustache: "#1f1b1a"}],
    ajay: ["m18", "Rohan, junior developer", {cloth: "#4f7a55", skin: "#94592f", style: "curly", hair: "#2a211d", glasses: 1}],
    shyam: ["m20", "Rajesh, founder", {cloth: "#2f7f7c", skin: "#b97a4b", style: "side", hair: "#332a26"}],
    bhavani: ["w8", "Kiran, on call", {cloth: "#7c7a3e", skin: "#c58a5a", style: "plait", bindi: 1, hair: "#1f1b1a"}],
    sharada: ["w15", "Meera, technology head", {cloth: "#a6583c", skin: "#bd8050", style: "long", shawl: "#c9b6d6", bindi: 1, hair: "#2a211d"}],
    murali: ["m1", "Suresh, on call", {cloth: "#b0812f", skin: "#a96b3d", style: "short", hair: "#1f1b1a", moustache: "#1f1b1a"}],
    raghunath: ["m67", "Arjun, staff engineer", {cloth: "#5c6f9e", skin: "#94592f", style: "side", hair: "#a09891", beard: "#a09891"}],
    pavitra: ["w14", "Neha, junior developer", {cloth: "#3d6f8e", skin: "#b97a4b", style: "knot", glasses: 1, hair: "#3a302b"}],
    gokul: ["m19", "Rajesh, founder", {cloth: "#7d5a94", skin: "#c58a5a", style: "side", hair: "#332a26", glasses: 1}],
    damini: ["w71", "Divya, live events", {cloth: "#94485f", skin: "#bd8050", style: "bob", bindi: 1, hair: "#1f1b1a"}],
    keerthi: ["w6", "Kiran, on call", {cloth: "#8a5b3f", skin: "#a96b3d", style: "plait", shawl: "#dcc48c", bindi: 1, hair: "#2a211d"}],
    kalyani: ["w23", "Sunita, founder", {cloth: "#4f7a55", skin: "#94592f", style: "long", hair: "#3a302b"}],
    kishore: ["m15", "Rohan, junior developer", {cloth: "#2f7f7c", skin: "#b97a4b", style: "curly", hair: "#1f1b1a"}],
    ramesh: ["m17", "Vikram, technology head", {cloth: "#7c7a3e", skin: "#c58a5a", style: "side", hair: "#2a211d", beard: "#2a211d"}],
    lalita: ["w10", "Kavita, staff engineer", {cloth: "#a6583c", skin: "#bd8050", style: "knot", bindi: 1, glasses: 1, hair: "#1f1b1a"}],
    gauravi: ["w27", "Rekha, trust and safety", {cloth: "#b0812f", skin: "#a96b3d", style: "bob", shawl: "#e0b58a", bindi: 1, hair: "#2a211d"}],
    hari: ["m14", "Arjun, staff engineer", {cloth: "#5c6f9e", skin: "#94592f", style: "side", hair: "#a09891"}],
    shankar: ["m21", "Rajesh, founder", {cloth: "#3d6f8e", skin: "#b97a4b", style: "short", hair: "#1f1b1a", moustache: "#1f1b1a", glasses: 1}],
    sahana: ["w17", "Meera, technology head", {cloth: "#7d5a94", skin: "#c58a5a", style: "plait", hair: "#3a302b"}],
    kumud: ["w20", "Neha, junior developer", {cloth: "#94485f", skin: "#bd8050", style: "long", bindi: 1, hair: "#1f1b1a"}],
    naveen: ["m7", "Suresh, on call", {cloth: "#8a5b3f", skin: "#a96b3d", style: "side", hair: "#2a211d", beard: "#2a211d"}],
    bhavesh: ["m46", "John, a big client", {cloth: "#4f7a55", skin: "#94592f", style: "side", hair: "#332a26"}],
    nirmala: ["w26", "Rekha, head of rules", {cloth: "#2f7f7c", skin: "#b97a4b", style: "knot", shawl: "#b9d2c0", bindi: 1, glasses: 1, hair: "#8d8681"}],
    vimala: ["w11", "Kavita, staff engineer", {cloth: "#7c7a3e", skin: "#c58a5a", style: "bob", shawl: "#e0b58a", hair: "#8d8681"}],
    arvind: ["m68", "Vikram, technology head", {cloth: "#a6583c", skin: "#bd8050", style: "short", hair: "#1f1b1a", moustache: "#1f1b1a"}],
    padma: ["w22", "Sunita, founder", {cloth: "#b0812f", skin: "#a96b3d", style: "plait", bindi: 1, hair: "#1f1b1a"}],
    mallika: ["w10", "Kiran, on call", {cloth: "#5c6f9e", skin: "#94592f", style: "long", shawl: "#c9b6d6", bindi: 1, hair: "#2a211d"}],
    jaya: ["w64", "Seema, finance", {cloth: "#3d6f8e", skin: "#b97a4b", style: "knot", shawl: "#b9d2c0", glasses: 1, hair: "#8d8681"}],
    subhash: ["m22", "Rohan, junior developer", {cloth: "#7d5a94", skin: "#c58a5a", style: "curly", hair: "#2a211d", glasses: 1}],
    ketan: ["m70", "Prakash, fraud and risk", {cloth: "#94485f", skin: "#bd8050", style: "side", hair: "#332a26"}],
    ganesh: ["m51", "Amit, lead developer", {cloth: "#8a5b3f", skin: "#a96b3d", style: "short", hair: "#1f1b1a", moustache: "#1f1b1a"}],
    sudhir: ["m69", "Arjun, principal architect", {cloth: "#4f7a55", skin: "#94592f", style: "old", hair: "#a09891", beard: "#a09891", glasses: 1}],
    pournima: ["w24", "Neha, junior developer", {cloth: "#2f7f7c", skin: "#b97a4b", style: "plait", bindi: 1, hair: "#1f1b1a"}],
    milind: ["m43", "Mohan, product manager", {cloth: "#7c7a3e", skin: "#c58a5a", style: "side", hair: "#332a26"}],
    ujwala: ["w46", "Sunita, founder", {cloth: "#a6583c", skin: "#bd8050", style: "long", shawl: "#c9b6d6", bindi: 1, hair: "#2a211d"}],
    rajendra: ["m42", "Suresh, operations", {cloth: "#b0812f", skin: "#a96b3d", style: "short", hair: "#1f1b1a", moustache: "#1f1b1a"}],
    ishaan: ["m31", "Rajesh, founder", {cloth: "#5c6f9e", skin: "#94592f", style: "side", hair: "#2a211d", beard: "#2a211d"}],
    ira: ["w34", "Meera, technology head", {cloth: "#3d6f8e", skin: "#b97a4b", style: "knot", glasses: 1, hair: "#3a302b"}],
    grandpa: ["m47", "Shyam, a patient", {cloth: "#6b7f94", skin: "#b97a4b", style: "old", hair: "#b8b2ac", moustache: "#b8b2ac"}],
    ashaji: ["w45", "Asha, a patient", {cloth: "#b5647a", skin: "#bd8050", style: "long", hair: "#5a4a44", shawl: "#ecd9b0"}],
    sandeepji: ["m61", "Sandeep, head of sales", {cloth: "#35607f", skin: "#b67a4c", style: "side", hair: "#4a403b", moustache: "#4a403b"}],
    anitaji: ["w52", "Anita, head of delivery", {cloth: "#7b4a6b", skin: "#b97a4b", style: "bob", hair: "#5a4a44", shawl: "#e3cfa6", bindi: 1}],
    anjaliji: ["w36", "Anjali, senior developer", {cloth: "#3f7d6d", skin: "#bd8050", style: "plait", hair: "#1f1b1a", glasses: 1}],
    vivekji: ["m33", "Vivek, integration developer", {cloth: "#7a4a63", skin: "#b87a4b", style: "side", hair: "#3a2b22", glasses: 1}],
    karanji: ["m34", "Karan, frontend developer", {cloth: "#b5613f", skin: "#c58a5a", style: "curly", hair: "#2a211d"}],
    manojji: ["m35", "Manoj, cloud engineer", {cloth: "#4b5f8f", skin: "#94592f", style: "short", hair: "#1f1b1a", moustache: "#1f1b1a"}],
    rituji: ["w37", "Ritu, platform engineer", {cloth: "#a14d5c", skin: "#c58a5a", style: "bob", hair: "#1f1b1a", glasses: 1}],
    sanjayji: ["m36", "Sanjay, security lead", {cloth: "#3e4f5c", skin: "#a96b3d", style: "side", hair: "#332a26", beard: "#332a26", glasses: 1}],
    rahulji: ["m37", "Rahul, database engineer", {cloth: "#5f7d4a", skin: "#b97a4b", style: "side", hair: "#1f1b1a", glasses: 1}],
    deepakji: ["m39", "Deepak, tester", {cloth: "#8f6a3a", skin: "#bd8050", style: "curly", hair: "#1f1b1a", moustache: "#1f1b1a"}],
    pankajji: ["m41", "Pankaj, customer support", {cloth: "#3d8078", skin: "#c98d5b", style: "short", hair: "#2a211d"}],
    kavyaji: ["w38", "Kavya, customer support", {cloth: "#c0803a", skin: "#a9713f", style: "long", hair: "#1f1b1a", bindi: 1}],
    simranji: ["w39", "Simran, designer", {cloth: "#6b5aa0", skin: "#c58a5a", style: "knot", hair: "#2a211d"}],
    priyaji: ["w40", "Priya, a singer", {cloth: "#b84f7a", skin: "#bd8050", style: "long", hair: "#2a211d", shawl: "#f0d9a0"}],
    sonuji: ["m45", "Sonu, a customer", {cloth: "#5a8a5f", skin: "#94592f", style: "curly", hair: "#1f1b1a", beard: "#1f1b1a"}],
    babuji: ["m49", "Babu, a customer", {cloth: "#8a4f45", skin: "#9c6238", style: "old", hair: "#a09891"}],
    lataji: ["w41", "Lata, a customer", {cloth: "#4d7596", skin: "#a96b3d", style: "knot", hair: "#8d8681", bindi: 1, shawl: "#dcc48c"}],
    ushaji: ["w42", "Usha, a customer", {cloth: "#6f7f3f", skin: "#b97a4b", style: "plait", hair: "#8d8681", glasses: 1}],
    sid: ["m40", "Amit, backend engineer", {cloth: "#7d5a94", skin: "#c58a5a", style: "side", hair: "#332a26", glasses: 1}]
  });
  Object.keys(team).forEach((id) => fixed.add(id));
  const who = (id, x, y, s = 1.2, more = {}) => person(id, x, y, { ...team[id].face, s, ...more });

  /* Ready parts for scenes. T() measures a text roughly, so a sign is always wide enough */
  const T = (t, size) => t.length * size * 0.56;
  const grid = (fill = "#1d3550") => `<rect width="640" height="400" fill="${fill}"/><g stroke="#ffffff0a">${Array.from({ length: 16 }, (_, k) => `<path d="M${k * 42} 0V400M0 ${k * 42}H640"/>`).join("")}</g><rect width="640" height="400" fill="url(#fl-board)"/>`;
  const sign = (id, x, y, t, { fill = "#fff", ink = "#22303c", size = 20, c = "h" } = {}) => { const L = [].concat(t), W = Math.max(...L.map((l) => T(l, size))) + 34, H = L.length * size * 1.3 + 18; return g(id, x, y, `<rect x="${-W / 2}" y="${-H / 2}" width="${W}" height="${H}" rx="12" fill="${fill}" stroke="#0002" stroke-width="2"/>${L.map((l, k) => text(0, -H / 2 + 9 + size * 1.3 * (k + 0.77), l, { size, w: 750, fill: ink })).join("")}`, { c }); };
  const table = (y = 326, col = "#a8743f") => `<path d="M0 ${y}H640V400H0Z" fill="${col}"/><path d="M0 ${y}H640V400H0Z" fill="url(#fl-down)"/><path d="M0 ${y}H640V${y + 9}H0Z" fill="#fff3"/>`;
  const cups = (...xs) => xs.map((x) => `<path d="M${x} 340h22l-3 25h-16z" fill="#fff"/><path d="M${x + 2} 345h18l-1 7h-16z" fill="#a85f2c"/>`).join("");
  const windowOf = (x, y, sky) => `<rect x="${x}" y="${y}" width="112" height="96" rx="6" fill="${sky}" stroke="#7a4b2a" stroke-width="7"/><path d="M${x + 56} ${y}v96M${x} ${y + 48}h112" stroke="#7a4b2a" stroke-width="4"/>`;
  // Naksha House: the big paper book on the wall and the "it depends" jar. Tala Chabi: the board with the old keys
  const naksha = (sky = "#bfe0f2") => `<rect width="640" height="400" fill="#f3e2c4"/><path d="M0 250H640V400H0Z" fill="#dcc095"/>${windowOf(500, 24, sky)}<g transform="translate(66 28)"><path d="M0 4Q46 -8 92 4V88Q46 76 0 88ZM92 4Q138 -8 184 4V88Q138 76 92 88Z" fill="#fffdf6" stroke="#8a5a35" stroke-width="5"/><path d="M16 26h54M16 42h40M16 58h50M112 24l22 26l26 -20M116 62h50" stroke="#9fb3c4" stroke-width="4" fill="none"/></g><g transform="translate(412 112)"><path d="M-46 0H46" stroke="#8a5a35" stroke-width="7"/><path d="M-20 -46H20L23 -4H-23Z" fill="#cfe8efcc"/><path d="M-22 -18H22L23 -4H-23Z" fill="#e0a93a"/><rect x="-21" y="-52" width="42" height="8" rx="3" fill="#7a4b2a"/></g><rect width="640" height="400" fill="url(#fl-room)"/>`;
  const tala = (sky = "#bfe0f2") => `<rect width="640" height="400" fill="#e3d3cf"/><path d="M0 250H640V400H0Z" fill="#c4a9a1"/>${windowOf(500, 24, sky)}<g transform="translate(60 24)"><rect width="230" height="94" rx="6" fill="#7a4b2a"/><rect x="6" y="6" width="218" height="82" rx="3" fill="#96643c"/>${[0, 1, 2, 3, 4, 5].map((k) => `<g transform="translate(${26 + k * 35} 20)"><circle r="7" fill="none" stroke="#f1cf6a" stroke-width="4"/><path d="M0 7V38M0 30h7M0 37h7" stroke="#f1cf6a" stroke-width="4"/><rect x="-11" y="46" width="22" height="13" rx="2" fill="#fffdf6"/></g>`).join("")}</g><rect width="640" height="400" fill="url(#fl-room)"/>`;
  const night = () => `<rect width="640" height="400" fill="#1c2140"/><circle cx="540" cy="76" r="34" fill="#ffe9b0"/><circle cx="526" cy="68" r="30" fill="#1c2140"/><g fill="#fff">${[[60, 60], [130, 110], [24, 126], [250, 170], [420, 150], [600, 160], [40, 190], [470, 150]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${1.6 + (k % 3) * 0.6}" class="fl-lamp" style="--d:${k * 0.37}s"/>`).join("")}</g><path d="M0 330C120 300 240 320 360 312C480 304 560 322 640 308V400H0Z" fill="#2b3160"/>`;
  // The tea stall in the evening, where the war stories are told: people behind the counter (y 262, table 326), roof and kettle stay in the picture
  const stall = (extra = "") => `<rect width="640" height="400" fill="#39406b"/><rect y="150" width="640" height="176" fill="#6a5a7c"/><rect y="230" width="640" height="96" fill="#a8766f"/><g fill="#2c3157"><path d="M0 326V214h54v-26h46v52h40v-30h52v116zM640 326V206h-46v-24h-54v44h-44v-20h-48v120z"/></g><g fill="#ffd98a" opacity=".8"><path d="M14 236h12v14H14zM66 208h12v14H66zM156 232h12v14h-12zM604 226h12v14h-12zM556 202h12v14h-12zM508 246h12v14h-12z"/></g><circle cx="320" cy="150" r="190" fill="#ffcf7a" opacity=".16"/><path d="M22 60V400M618 60V400" stroke="#6b4329" stroke-width="12"/><path d="M0 0H640V52H0Z" fill="#b9543f"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<path d="M${k * 80} 0h40v52a20 14 0 0 1 -40 0z" fill="#f3e2c4"/><path d="M${k * 80 + 40} 0h40v52a20 14 0 0 1 -40 0z" fill="#c8614a"/>`).join("")}<path d="M320 60V84" stroke="#4a3020" stroke-width="3"/><path d="M306 84h28l6 30h-40z" fill="#ffe3a0" class="fl-lamp"/><path d="M302 114h36v6h-36zM310 80h20v5h-20z" fill="#4a3020"/>${extra}`;
  // Kettle and glasses for the counter: put it over the table
  const kettle = (id = "kettle", x = 590, y = 322) => g(id, x, y, `<path d="M-26 0Q-32 -34 0 -36Q32 -34 26 0Z" fill="#b9bfc6"/><path d="M-26 0Q-32 -34 0 -36Q-14 -18 -10 0Z" fill="#dfe4e8"/><path d="M-25 -14L-44 -30l6 -4L-22 -24Z" fill="#a5acb4"/><path d="M-16 -36Q0 -62 16 -36" fill="none" stroke="#4a3020" stroke-width="5"/><circle cy="-39" r="4" fill="#4a3020"/><path d="M-42 -38q-7 -9 0 -18t0 -18" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".55"/>`, { c: "" });
  const title = (l1, l2, y = 66) => text(320, y, l1, { size: 40, w: 800, fill: "#fff", id: "t1" }) + text(320, y + 46, l2, { size: 40, w: 800, fill: "#ffd54a", id: "t2" });
  // A screen (laptop) and a phone: inner is drawn from the middle; the laptop has 200 x 118 and the phone 92 x 160 of room
  const laptop = (id, x, y, inner = "", { s = 1, c = "", glass = "#20303f" } = {}) => g(id, x, y, `<rect x="-108" y="-68" width="216" height="134" rx="10" fill="#39434f"/><rect x="-100" y="-60" width="200" height="118" rx="4" fill="${glass}"/><path d="M-128 66H128L118 80H-118Z" fill="#aab4bf"/>${inner}`, { s, c });
  const phone = (id, x, y, inner = "", { s = 1, c = "", glass = "#eef4fa" } = {}) => g(id, x, y, `<rect x="-54" y="-94" width="108" height="188" rx="17" fill="#23282f"/><rect x="-46" y="-80" width="92" height="160" rx="6" fill="${glass}"/><rect x="-14" y="-89" width="28" height="5" rx="2.5" fill="#4d5661"/>${inner}`, { s, c });
  const lamp = (id, x, y, on = true, r = 11) => g(id, x, y, `<circle r="${r}" fill="${on ? "#35c46a" : "#e5484d"}" class="fl-lamp"/><circle r="${r}" fill="none" stroke="#0003" stroke-width="2"/>`);
  const page = (id, x, y, lines, { s = 1, c = "", head = "", col = "#3b6ea5" } = {}) => g(id, x, y, `<rect x="-60" y="-76" width="120" height="152" rx="6" fill="#fff" stroke="#0002" stroke-width="2"/><rect x="-60" y="-76" width="120" height="28" rx="6" fill="${col}"/>${text(0, -56, head, { size: 16, w: 800, fill: "#fff" })}${lines.map((l, k) => text(-48, -26 + k * 24, l, { size: 15, w: 600, a: "start" })).join("")}`, { s, c });
  const stopwatch = (h, m, t) => `<rect width="640" height="400" fill="#2a2350"/><circle cx="320" cy="196" r="180" fill="#352c66"/><g transform="translate(320 186)"><circle r="104" fill="#fffaf0" stroke="#ffd54a" stroke-width="13"/>${Array.from({ length: 12 }, (_, k) => `<path d="M0 -89v-11" transform="rotate(${k * 30})" stroke="#2a2350" stroke-width="5"/>`).join("")}<path d="M0 0V-54" transform="rotate(${(h % 12) * 30 + m / 2})" stroke="#2a2350" stroke-width="10" stroke-linecap="round"/><path d="M0 0V-80" transform="rotate(${m * 6})" stroke="#2a2350" stroke-width="7" stroke-linecap="round"/><circle r="9" fill="#e5484d"/></g>${text(320, 344, t, { size: 23, w: 700, fill: "#fff" })}`;
  // The cause in two lines over everything, and the last picture with the lesson: ids rule, l1, l2, l3
  const rule = (a, b) => g("rule", 320, 200, `<rect x="-330" y="-210" width="660" height="420" fill="#13263ff2"/>${text(0, -34, a, { size: 30, w: 800, fill: "#fff" })}${text(0, 22, b, { size: 30, w: 800, fill: "#ffd54a" })}`, { c: "h" });
  const fit = (l, size, w = 376) => Math.min(size, Math.round(w / (l.length * 0.53) * 2) / 2);   // a long line gets smaller letters
  const lesson = (head, l1, l2, l3, thing = "") => `<rect width="640" height="400" fill="#f6e7cf"/>${table(318)}${thing}<g transform="translate(408 172)"><rect x="-206" y="-138" width="412" height="262" rx="12" fill="#fffdf6" stroke="#e2cfa8" stroke-width="3"/>${text(0, -96, head, { size: 22, w: 700, fill: "#8a6a3a" })}<path d="M-170 -80H170" stroke="#e2cfa8" stroke-width="2"/>${g("l1", 0, -26, [].concat(l1).map((l, k, a) => text(0, (k - (a.length - 1) / 2) * 30, l, { size: fit(l, 24), w: 800 })).join(""), { c: "h" })}${g("l2", 0, 34, text(0, 0, l2, { size: fit(l2, 21), w: 700, fill: "#46586a" }), { c: "h" })}${g("l3", 0, 90, `<rect x="-190" y="-30" width="380" height="46" rx="10" fill="#ffd54a"/>${text(0, 0, l3, { size: fit(l3, 20, 360), w: 800 })}`, { c: "h" })}</g>`;
  // A room of the story: wall, floor, window, and what you add on the wall
  const room = (wall = "#dfe7ea", floor = "#b9c6cc", { sky = "#bfe0f2", extra = "" } = {}) => `<rect width="640" height="400" fill="${wall}"/><path d="M0 250H640V400H0Z" fill="${floor}"/>${sky ? windowOf(500, 24, sky) : ""}${extra}<rect width="640" height="400" fill="url(#fl-room)"/>`;
  // People behind a table; one to six names. more: { name: { tired: true } }
  const talk = (back, names, { more = {}, extra = "", tea = true, y = 326, col } = {}) => { const X = [[320], [210, 430], [130, 320, 510], [92, 244, 396, 548], [72, 196, 320, 444, 568], [58, 163, 268, 372, 477, 582]][names.length - 1], s = [1.36, 1.3, 1.22, 1.1, 0.92, 0.78][names.length - 1]; return `${back}${names.map((n, k) => who(n, X[k], y - 64 * Math.min(1, s), s, more[n])).join("")}${table(y, col)}${tea ? cups(...X.slice(1).map((x, k) => (x + X[k]) / 2 - 11)) : ""}${extra}`; };
  const link = (l, later) => { const [a, b] = l.split(">"), [x1, y1, w1, h1] = places.get(a), [x2, y2, w2, h2] = places.get(b), dx = x2 - x1, dy = y2 - y1, f = (w, h) => Math.min(dx ? w / Math.abs(dx) : 9, dy ? h / Math.abs(dy) : 9), p = f(w1, h1), q = f(w2, h2); return wire(`${a}-${b}`, x1 + dx * p, y1 + dy * p, x2 - dx * q, y2 - dy * q, [a, b].some(later) ? "h" : "").replace("<path", `<path data-auto="${l}"`); };
  // Boxes in 4 columns and 4 rows, and lines between them: system({ pay: [1, 2, "Payments", "💳"] }, ["pay>pickup"]); a line has the id "pay-pickup"
  const system = (boxes, lines = [], extra = "", back = grid()) => {
    const top = Object.entries(boxes).map(([id, [c, row, label, icon = "", o = {}]]) => (o.drum ? drum : node)(id, 92 + (c - 1) * 152, 70 + (row - 1) * 88, label, { icon, w: Math.min(146, Math.max(96, T(label, 18.5) + (icon ? 58 : 34))), ...o })).join("");
    const wires = lines.map((l) => link(l, (x) => ((boxes[x] || [])[4] || {}).c === "h")).join("");
    return back + wires + top + extra;
  };
  const num = (id, x, y, n, t, { fill = "#fffdf6", ink = "#22303c", c = "h" } = {}) => { const W = Math.max(T(n, 40), T(t, 18)) + 40; return g(id, x, y, `<rect x="${-W / 2 + 2}" y="-42" width="${W - 4}" height="92" rx="16" fill="#0003"/><rect x="${-W / 2}" y="-47" width="${W}" height="92" rx="15" fill="${fill}"/>${text(0, 0, n, { size: 40, w: 800, fill: ink })}${text(0, 29, t, { size: 18, w: 600, fill: ink })}`, { c }); };
  // Bars to compare: bars("b", 60, 120, 520, [["Wanted to play", 300, "300,000", "#8fc1ff"], …])
  const bars = (id, x, y, w, rows, { c = "h", ink = "#fff" } = {}) => { const m = Math.max(...rows.map((o) => o[1])); return g(id, x, y, rows.map(([l, v, t, fill], k) => { const W = Math.max(6, (v / m) * w); return `${text(0, k * 66, l, { size: 18, a: "start", fill: ink })}<rect x="0" y="${k * 66 + 10}" width="${W}" height="28" rx="8" fill="${fill}"/><rect x="0" y="${k * 66 + 10}" width="${W}" height="28" rx="8" fill="url(#fl-down)"/>${W > T(t, 19) + 20 ? text(W - 10, k * 66 + 31, t, { size: 19, w: 800, a: "end", fill: "#1b2733" }) : text(W + 10, k * 66 + 31, t, { size: 19, w: 800, a: "start", fill: ink })}`; }).join(""), { c }); };
  const then = (a, b, y = 352) => g("before", 170, y, `<rect x="-146" y="-26" width="292" height="52" rx="14" fill="#ffffff1c"/>${text(0, 7, a, { size: Math.min(22, 270 / (a.length * 0.56)), w: 800, fill: "#ffc4b8" })}`, { c: "h" }) + g("after", 470, y, `<rect x="-146" y="-26" width="292" height="52" rx="14" fill="#ffffff1c"/>${text(0, 7, b, { size: Math.min(22, 270 / (b.length * 0.56)), w: 800, fill: "#a9ecc4" })}`, { c: "h" });
  // Somebody without a face, for security stories
  const visitor = (id, x, y, s = 1.2, c = "h") => g(id, x, y, `<path d="M-66 70C-66 18 -52 -8 -20 -16C-40 -30 -40 -104 0 -106C40 -104 40 -30 20 -16C52 -8 66 18 66 70Z" fill="#56657a" fill-opacity=".55" stroke="#e8eef7" stroke-opacity=".7" stroke-width="3" stroke-dasharray="7 7"/>${text(0, -44, "?", { size: 42, w: 800, fill: "#f3f5fb" })}`, { s, c });
  const draw = { drum, wallClock, room, talk, system, num, bars, then, visitor, g, text, person, who, parcel, crow, rooster, clockFace, node, wire, bubble, bike, esc, grid, sign, table, cups, naksha, tala, night, stall, kettle, title, laptop, phone, lamp, page, stopwatch, rule, lesson };

  /* ---------- 2. The stage ---------- */
  let box = null, film = null, cur = -1, scene = null, live = false, runs = 0, chosen = null, before = null;
  const $ = (s) => box.querySelector(s), it = (id) => box && box.querySelector(`.fl-svg [data-id="${id}"]`);
  const speed = () => { try { return JSON.parse(localStorage.getItem("lab-reader")).speed || 1; } catch (e) { return 1; } };
  const api = {
    show: (...ids) => ids.forEach((id, k) => { const e = it(id); if (!e) return; e.style.transitionDelay = live ? `${k * 0.18}s` : ""; e.classList.remove("h"); lines(id); }),
    hide: (...ids) => ids.forEach((id) => { const e = it(id); if (e) { e.style.transitionDelay = ""; e.classList.add("h"); lines(id); } }),
    on: (id, c) => it(id) && it(id).classList.add(c),
    off: (id, c) => it(id) && it(id).classList.remove(c),
    set: (id, t) => { const e = it(id); if (e) e.textContent = t; },
    move: (id, x, y, s = 1) => { const e = it(id); if (e) e.style.transform = `translate(${x}px, ${y}px) scale(${s})`; },
    // The camera looks at a point, closer or further away
    cam: (x = 320, y = 200, z = 1) => { if (!box) return; x = Math.max(320 / z, Math.min(640 - 320 / z, x)); y = Math.max(200 / z, Math.min(400 - 200 / z, y)); $(".fl-cam").style.transform = `translate(${320 - x * z}px, ${200 - y * z}px) scale(${z})`; },
    // The camera goes to a box or a person; go("pay", "pickup") sends something from one box to another
    look: (id, z = 1.3) => { const p = spot(id); if (p) api.cam(p[0], p[1] - (p[2] ? 0 : 40), z); },
    go: (a, b, o = {}) => { const p = spot(a), q = spot(b); return p && q ? api.send([p, q].map((x) => x.slice(0, 2)), { ms: 1300, ...o }) : null; },
    // Something travels along a line of points. Only when the film really plays this moment
    send: async (points, { t = "", fill = "#ffd54a", wait = 0, ms = 750, stop = false, w = 0 } = {}) => {
      if (!box || !live || still.matches) return;
      const my = runs, e = document.createElementNS(NS, "g"), W = w || Math.max(34, t.length * 10 + 18);
      e.innerHTML = `<rect x="${-W / 2}" y="-14" width="${W}" height="28" rx="7" fill="${fill}" stroke="#0004" stroke-width="2"/>${t ? text(0, 6, t, { size: 16, w: 700 }) : `<path d="M${-W / 2 + 3} -11L0 3L${W / 2 - 3} -11" fill="none" stroke="#0006" stroke-width="2.5"/>`}`;
      e.style.opacity = 0; $(".fl-fx").append(e);
      const at = ([x, y]) => `translate(${x}px, ${y}px)`, n = points.length - 1;
      const a = e.animate([{ transform: at(points[0]), opacity: 0 }, ...points.slice(0, -1).flatMap((p, k) => [{ transform: at(p), opacity: 1, offset: (k + 0.08) / n }, { transform: at(points[k + 1]), opacity: 1, offset: Math.min(0.98, (k + 0.9) / n) }]), { transform: at(points[n]), opacity: stop ? 1 : 0 }], { duration: n * ms * 1.25, delay: wait, fill: "both", easing: n > 1 ? "linear" : "cubic-bezier(.45, .05, .35, 1)" });
      a.playbackRate = speed();
      try { await a.finished; } catch (x) { return; }
      if (stop && my === runs) { const b = e.animate([{ transform: at(points[n]) }, { transform: at([points[n][0] - 22, points[n][1] + 3]), offset: 0.3 }, { transform: at([points[n][0] - 30, points[n][1] + 70]) + " rotate(12deg)", opacity: 0 }], { duration: 2200, fill: "both", easing: "ease-in-out" }); b.playbackRate = speed(); try { await b.finished; } catch (x) { return; } }
      e.remove();
    },
  };

  const spot = (id) => { if (places.has(id)) return places.get(id); const e = it(id), m = e && (e.parentNode.getAttribute("transform") || "").match(/translate\(([-\d.]+) ([-\d.]+)/); return m ? [+m[1], +m[2]] : null; };
  // A line between two boxes ("pay-pickup") is there when both boxes are there
  const lines = (id) => { if (places.has(id)) box.querySelectorAll('.fl-svg:not(.fl-old) .wire[data-auto]').forEach((w) => { const ends = w.dataset.auto.split(">"); if (ends.includes(id)) w.classList.toggle("h", ends.some((x) => { const e = it(x); return !e || e.classList.contains("h"); })); }); };
  const steps = () => film.steps;
  const setScene = (s, soft) => {
    scene = s; runs++;
    const svg = $(".fl-svg"), was = $(".fl-old"); if (was) was.remove();
    if (soft && svg.innerHTML && !still.matches) {          // the old picture stays on top and fades away slowly
      const old = svg.cloneNode(true); old.classList.add("fl-old"); svg.after(old); setTimeout(() => old.remove(), 1400);
    }
    places.clear();
    svg.innerHTML = `${DEFS}<g class="fl-drift"><g class="fl-cam">${s.draw(draw)}<g class="fl-fx"></g></g></g>`;
  };
  const act = (k) => { const s = steps()[k]; if (s.do) s.do(api); else if (s.scene.auto) s.by && it(s.by) ? api.look(s.by, 1.2) : api.cam(); };
  const show = (k) => {
    const s = steps()[k], fresh = s.scene !== scene || k !== cur + 1;
    live = false; box.classList.add("jump");
    if (fresh) {
      const soft = s.scene !== scene;
      setScene(s.scene, soft);
      for (let j = steps().findIndex((x) => x.scene === s.scene); j < k; j++) act(j);
      void $(".fl-svg").getBoundingClientRect();
    } else { runs++; $(".fl-fx").innerHTML = ""; }
    box.classList.remove("jump"); live = true; cur = k; act(k);
    box.querySelectorAll(".person.talk").forEach((e) => e.classList.remove("talk"));
    const who = film.cast[s.by] || {}, e = it(s.by), at = e && spot(s.by); if (e) e.classList.add("talk");
    box.querySelectorAll(".fl-svg:not(.fl-old) .person").forEach((p) => { const q = spot(p.dataset.id); p.style.setProperty("--look", at && q && p !== e ? `${Math.sign(at[0] - q[0]) * 2.6}px` : "0px"); });     // the others look at the one who speaks
    $(".fl-who").textContent = who.name || ""; $(".fl-who").style.setProperty("--who", who.color || "#8fb7ff"); $(".fl-who").hidden = !who.name;
    $(".fl-say").textContent = s.cap || s.say;
    const ask = $(".fl-ask"); if (!ask) return; ask.hidden = !s.ask; $(".fl-end").hidden = true;
    if (s.ask) {
      ask.innerHTML = s.ask.map((o) => `<button type="button" data-pick="${o.l}"><b>${o.l}</b><span>${esc(o.t)}</span></button>`).join("");
      if (chosen) ask.querySelector(`[data-pick="${chosen}"]`).classList.add("mine");
    }
  };
  const lineOf = (k, l) => { const s = steps()[k]; if (!s.answers) return; const o = s.answers[l]; s.say = o.say || o; s.cap = o.cap || null; };

  /* ---------- 3. Opening and closing ---------- */
  const REST = ".lab-top, .lab-shell, .dock, .skip";
  const close = () => {
    if (!box) return;
    const b = box; box = null; film = null; cur = -1; scene = null; runs++;
    b.remove(); document.body.classList.remove("filming");
    document.querySelectorAll(REST).forEach((e) => { e.inert = false; });
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    removeEventListener("keydown", keys, true); removeEventListener("hashchange", leave);
    if (before && before.isConnected) before.focus({ preventScroll: true });
  };
  const leave = () => window.LabReader.close();
  const keys = (e) => {
    if (e.key === "Escape" && !document.fullscreenElement) { e.preventDefault(); leave(); }
    if (e.key === " " && !e.target.closest("button, select, input")) { e.preventDefault(); document.querySelector('.player [data-p="play"]').click(); }
  };
  const open = (slug, name) => {
    Object.assign(team, films[slug].cast);           // new people of this film, also when another film used the same short name
    const f = films[slug]; if (!f || box) return;
    before = document.querySelector(`.film-btn[data-slug="${slug}"]`); film = { ...f, steps: [] }; chosen = null;
    f.scenes.forEach((s) => s.lines.forEach((l) => film.steps.push({ ...l, gap: (l.gap || 0.4) + 0.12, scene: s, part: s.name })));
    film.steps.forEach((s, k) => { if (s.answers) lineOf(k, s.best); });
    box = document.createElement("section");
    box.className = "film jump"; box.setAttribute("role", "region"); box.setAttribute("aria-label", `Film: ${name || f.title}`);
    box.innerHTML = `<header><b>🎬 ${esc(name || f.title)}</b><button type="button" data-f="full" title="Full screen" aria-label="Full screen">⛶</button><button type="button" data-f="close" title="Close the film" aria-label="Close the film">✕</button></header>
      <div class="fl-mid"><div class="fl-stage"><svg class="fl-svg" viewBox="0 0 640 400" aria-hidden="true"></svg><i class="fl-light"></i></div>
      <div class="fl-cap"><p><span class="fl-who"></span><span class="fl-say"></span></p><div class="fl-ask" hidden></div>
      <div class="fl-end" hidden><button type="button" data-f="again">Watch again</button><button type="button" data-f="read" class="main">Read the ${/-q\d+$/.test(slug) ? "answer" : /-case\d+$/.test(slug) ? "case" : /-war\d+$/.test(slug) ? "story" : "chapter"}</button></div></div></div>`;
    document.body.append(box); document.body.classList.add("filming");
    document.querySelectorAll(REST).forEach((e) => { e.inert = true; });
    if (!document.documentElement.requestFullscreen) $('[data-f="full"]').hidden = true;
    let from = 0; try { const h = JSON.parse(localStorage.getItem("lab-film")); if (h && h.id === slug && h.k < film.steps.length) from = h.k; } catch (e) { /* from the start */ }
    show(from); live = false;
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const f1 = b.dataset.f, l = b.dataset.pick;
      if (l) { chosen = l; $(".fl-ask").hidden = true; const k = steps().findIndex((s) => s.answers); lineOf(k, l); window.LabReader.say(k, steps()[k].say); }
      else if (f1 === "full") { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
      else if (f1 === "again") window.LabReader.say(0);
      else leave();
    });
    addEventListener("keydown", keys, true); addEventListener("hashchange", leave);
    $('[data-f="close"]').focus({ preventScroll: true });
    window.LabReader.film({
      id: slug, from, steps: film.steps, cast: film.cast, show, closed: close,
      state: (s) => { if (!box) return; box.classList.toggle("quiet", s !== "play"); $(".fl-svg")[s === "play" && !still.matches ? "unpauseAnimations" : "pauseAnimations"](); $(".fl-svg").getAnimations({ subtree: true }).forEach((a) => { if (a.playState === "finished" || a instanceof CSSTransition) return; s === "play" ? a.play() : a.pause(); }); },
      ask: () => { const b = $(".fl-ask button"); if (b) b.focus({ preventScroll: true }); },
      end: () => { if (box) { $(".fl-end").hidden = false; $(".fl-end .main").focus({ preventScroll: true }); } },
    });
  };

  /* ---------- 4. The kit: a film written as a short text (chapter-film skill) ----------
     # slug | 🧳 | Title one / Title two       then scenes (@title, @stall, @place, @map, @compare, @decide, @lesson) with their lines:
     "- spoken by the storyteller" or "r: / j: / p: spoken at the tea stall", each with {what changes in the picture}. */
  /* Real places for @scene: "ward night" gives the ward with the light of the night. In front of the people stands a desk, a rail or a bed */
  const sky = (a = "#bfe0f2", b = "#e9f4f7") => `<rect width="640" height="400" fill="${a}"/><rect y="150" width="640" height="250" fill="${b}"/>`;
  const screen = (x, y, w, h, line, col = "#6fe0b0") => `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="5" fill="#0f1c2b" stroke="#5d7188" stroke-width="3"/><path d="${line}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round"/></g>`;
  const SETS = {
    control: [() => `<rect width="640" height="400" fill="#2c3f56"/><rect y="236" width="640" height="164" fill="#22324a"/>${[0, 1, 2, 3].map((k) => screen(18 + k * 154, 22, 142, 84, ["M10 58L36 40L60 50L88 28L112 36L132 24", "M10 30H44L60 62L84 62L98 34H132", "M10 64Q40 18 70 44T132 26", "M14 66V44M36 66V30M58 66V52M80 66V24M102 66V40M124 66V34"][k], ["#6fe0b0", "#ffd54a", "#8fc1ff", "#6fe0b0"][k])).join("")}${[0, 1, 2].map((k) => screen(60 + k * 184, 122, 152, 70, "M10 50L40 44L70 46L104 30L142 34", ["#8fc1ff", "#6fe0b0", "#ffd54a"][k])).join("")}`, "#3b4c63"],
    plant: [() => `${sky()}<path d="M0 262H640V400H0Z" fill="#b9b39f"/><g fill="#9fb0bd"><rect x="34" y="70" width="46" height="196" rx="20"/><rect x="560" y="96" width="40" height="170" rx="18"/><path d="M104 168H206V266H104Z"/><ellipse cx="155" cy="168" rx="51" ry="14" fill="#b4c3ce"/></g><path d="M34 118h46M34 172h46M560 150h40M560 200h40" stroke="#7e909e" stroke-width="4"/><path d="M80 210H560M80 230H560M250 210V266M390 210V266" stroke="#7b8d9a" stroke-width="9" fill="none"/><path d="M500 266V62" stroke="#74838f" stroke-width="8"/><path d="M500 60C480 40 498 28 496 10C514 24 522 44 500 60Z" fill="#f08c2e"/>`, "#8d8a78"],
    rig: [() => `${sky("#bcd9e8", "#dcebee")}<path d="M0 232H640V400H0Z" fill="#4f8ba3"/><path d="M0 252q40 -12 80 0t80 0t80 0t80 0t80 0t80 0t80 0t80 0" stroke="#ffffff66" stroke-width="4" fill="none"/><g stroke="#5f6d79" stroke-width="6" fill="none"><path d="M250 180L286 18H322L358 180M260 136H348M268 98H340M276 60H332M260 136L340 98M348 136L268 98"/></g><path d="M84 176H556V200H84Z" fill="#c9603f"/><path d="M112 200V300M528 200V300M112 40V176M528 40V176" stroke="#7a8793" stroke-width="13"/><rect x="408" y="128" width="92" height="48" fill="#e7e2d2"/><path d="M420 142h16M448 142h16M476 142h14" stroke="#4f6b80" stroke-width="10"/>`, "#8b949c"],
    site: [() => `${sky("#c7dfe9", "#eee7d6")}<path d="M0 258H640V400H0Z" fill="#cbb28a"/><path d="M470 262V28M470 40H250M470 40H560M470 28L300 40M470 28L556 40" stroke="#e0a02d" stroke-width="8" fill="none"/><path d="M286 44V128" stroke="#55606a" stroke-width="3"/><rect x="262" y="128" width="48" height="20" fill="#8a97a3"/><path d="M40 262V96H206V262M40 150H206M40 206H206M122 96V262M40 150L122 96M122 206L206 150" stroke="#a4553a" stroke-width="8" fill="none"/><path d="M560 262l18 -34h34l18 34z" fill="#8f8372"/>`, "#9c8462"],
    warehouse: [() => { const box = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${c}"/><path d="M${x + w / 2} ${y}v${h * 0.45}" stroke="#ffffff88" stroke-width="5"/>`, C = ["#c99a63", "#b98550", "#d8b07c", "#a9764a"]; return `<rect width="640" height="400" fill="#e3e6e4"/><rect y="256" width="640" height="144" fill="#c3c4bd"/><path d="M60 0V16M320 0V16M580 0V16" stroke="#98a29f" stroke-width="5"/><path d="M30 16h60v9h-60zM290 16h60v9h-60zM550 16h60v9h-60z" fill="#fff6d2"/>${[0, 1].map((s) => [0, 1, 2].map((r) => [0, 1, 2, 3].map((k) => (k + r + s) % 5 === 4 ? "" : box(18 + s * 372 + k * 58, 60 + r * 68 + ((k + r) % 2) * 10, 46, 40 - ((k + r) % 2) * 10, C[(k * 3 + r + s) % 4])).join("")).join("")).join("")}${[0, 1].map((s) => `<path d="M${8 + s * 372} 40V262M${252 + s * 372} 40V262" stroke="#3f6f96" stroke-width="9"/><path d="M${8 + s * 372} 103h244M${8 + s * 372} 171h244M${8 + s * 372} 239h244" stroke="#e0862d" stroke-width="7"/>`).join("")}`; }, "#9a8a6c"],
    station: [() => `${sky("#c4dff0", "#eef1ea")}<path d="M0 262H640V400H0Z" fill="#b8b2a6"/><path d="M0 262H640" stroke="#f0c93a" stroke-width="7"/><g><path d="M0 116H330q48 0 62 62l12 62H0Z" fill="#3f7fa6"/><path d="M0 204H398l4 18H0Z" fill="#f0c93a"/>${[0, 1, 2, 3].map((k) => `<rect x="${14 + k * 82}" y="136" width="58" height="42" rx="5" fill="#dff0f8"/>`).join("")}<path d="M344 138q28 4 36 40h-36z" fill="#dff0f8"/><path d="M0 240H404V252H0Z" fill="#39454f"/></g><path d="M0 0H640V30H0Z" fill="#8a5a4a"/><path d="M0 30H640l-14 14H0Z" fill="#6f463a"/><path d="M448 44V262M604 44V262" stroke="#7a8793" stroke-width="10"/>${wallClock(526, 104, 10, 10, 1)}`, "#8d8474"],
    harbour: [() => `${sky("#c4deea", "#e6f0f0")}<path d="M0 236H640V400H0Z" fill="#5c93a8"/><path d="M286 226H610L578 268H318Z" fill="#a5483a"/><path d="M306 226V200H470V226M500 226V168H576V226" fill="#e9e4d6" stroke="#8a8375" stroke-width="3"/><path d="M536 168V146h20v22" fill="#d9912e"/><g fill="#dfe5e8" stroke="#9fadb5" stroke-width="3"><rect x="22" y="132" width="104" height="126"/><rect x="142" y="154" width="92" height="104"/><ellipse cx="74" cy="132" rx="52" ry="12"/><ellipse cx="188" cy="154" rx="46" ry="11"/></g><path d="M0 258H252V400H0Z" fill="#a9a698"/>`, "#87826f"],
    office: [() => `${room("#dfe7ea", "#b9c6cc", { sky: "#bfe0f2" })}${screen(48, 26, 250, 132, "M20 108V74M58 108V54M96 108V82M134 108V40M172 108V62M210 108V30", "#8fc1ff")}<path d="M348 120q-22 -40 6 -64q26 24 6 64z" fill="#6f9d6a"/><path d="M336 120h34l-5 34h-24z" fill="#b8643f"/>`, "#a8743f"],
    ward: [() => `<rect width="640" height="400" fill="#dcebe6"/><rect y="262" width="640" height="138" fill="#b9cfc8"/><path d="M0 22H640" stroke="#97aaa4" stroke-width="6"/><path d="M0 24H118Q108 130 120 262H0Z" fill="#8fc0b7"/><path d="M26 26Q20 140 28 262M56 26Q50 140 58 262M88 26Q82 140 90 262" stroke="#77aaa0" stroke-width="4" fill="none"/>${screen(498, 44, 112, 74, "M8 44H34L42 20L52 60L60 44H104", "#6fe0b0")}<path d="M554 118V262" stroke="#8c9ba0" stroke-width="7"/><path d="M462 262V58H488" stroke="#8c9ba0" stroke-width="6" fill="none"/><path d="M476 62h26v36q-13 14 -26 0z" fill="#cfe6f5" stroke="#8fb2c6" stroke-width="3"/><rect x="156" y="52" width="104" height="76" rx="5" fill="#fff" stroke="#a9bab5" stroke-width="4"/><path d="M208 68v44M186 90h44" stroke="#d9605a" stroke-width="12"/>`, "#f2f6f8"],
    desk: [() => `<rect width="640" height="400" fill="#eadfce"/><rect y="250" width="640" height="150" fill="#cdbda5"/><g><rect x="36" y="26" width="232" height="128" rx="5" fill="#8a6a4a"/>${[0, 1].map((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => `<rect x="${46 + k * 27}" y="${34 + r * 60}" width="22" height="50" rx="2" fill="${["#5b84a8", "#c7694f", "#6f9d6a", "#d9a441", "#7d6aa0", "#5b84a8", "#c7694f", "#6f9d6a"][(k + r * 3) % 8]}"/>`).join("")).join("")}</g>${wallClock(330, 72, 10, 10, 1.1)}<rect x="408" y="30" width="196" height="118" rx="6" fill="#bfe0f2" stroke="#7a4b2a" stroke-width="7"/><path d="M506 30v118" stroke="#7a4b2a" stroke-width="5"/>`, "#8f6a45"],
    lab: [() => `<rect width="640" height="400" fill="#e2e8f2"/><rect y="254" width="640" height="146" fill="#bfc9da"/><path d="M30 74H300M30 148H300" stroke="#8d9ab0" stroke-width="8"/>${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M${50 + k * 42} 70v-26l-3 -8h20l-3 8v26q-7 6 -14 0z" fill="${["#d9605a", "#e0a02d", "#6fa8d8", "#d9605a", "#79b98a", "#a98bd0"][k]}"/><rect x="${46 + k * 42}" y="112" width="26" height="32" rx="3" fill="${["#9fc4e4", "#f0c9a0", "#b7dcbf", "#d3c1ea", "#9fc4e4", "#efb1ac"][k]}"/>`).join("")}${screen(410, 34, 190, 104, "M16 82L46 60L78 70L108 32L140 46L176 24", "#ffd54a")}`, "#93a1b8"],
    home: [() => `${room("#f0dfc6", "#d2b48c", { sky: "#bfe0f2" })}<rect x="52" y="34" width="110" height="80" rx="4" fill="#fff" stroke="#8a5a35" stroke-width="7"/><path d="M62 104l28 -36l20 22l14 -14l28 28z" fill="#7fa98a"/><circle cx="134" cy="58" r="9" fill="#f0b94a"/><path d="M262 250V92" stroke="#6b5a48" stroke-width="7"/><path d="M232 96L246 46H278L292 96Z" fill="#e8a33d"/><path d="M330 262V190q0 -22 24 -22h250q24 0 24 22v72z" fill="#a86a5a"/>`, "#8a5a35"],
  };
  const DESK = { ward: `<path d="M0 316Q320 300 640 316V400H0Z" fill="#f7fafb"/><path d="M0 344Q320 326 640 344V400H0Z" fill="#7fb0cf"/><path d="M0 316Q320 300 640 316" stroke="#c3d2d8" stroke-width="4" fill="none"/>`, rail: `<path d="M0 322H640M0 356H640" stroke="#f0b83a" stroke-width="9"/><path d="M40 322V400M200 322V400M360 322V400M520 322V400" stroke="#f0b83a" stroke-width="9"/>` };
  const TRIO = ["raghunandan", "jyotsna", "phoolchand"], BY = { r: TRIO[0], j: TRIO[1], p: TRIO[2] };
  const PAL = [["#e8e0ee", "#bcaec6"], ["#dfeae6", "#aec6bd"], ["#f0e3dc", "#cfae9f"], ["#e4e8f0", "#b6c0d2"], ["#efe8d8", "#c9b48f"], ["#e3ebe6", "#b9c9bf"], ["#f3e2c4", "#dcc095"], ["#e0e9ee", "#aabfcb"]];
  const DARK = ["#5a2f4a", "#2f4a5a", "#3d3a66", "#35543f", "#5a3d2a"];
  const emo = (e, x, y, size) => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle">${e}</text>`;
  const isEmo = (w) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(w || "") && !/[a-z]/i.test(w);
  const two = (s, n) => { if (s.length <= n || !s.includes(" ")) return [s]; const W = s.split(" "); let best = 1, d = 1e9; for (let k = 1; k < W.length; k++) { const x = Math.abs(W.slice(0, k).join(" ").length - W.slice(k).join(" ").length); if (x < d) { d = x; best = k; } } return [W.slice(0, best).join(" "), W.slice(best).join(" ")]; };
  const card = (id, x, y, t, o = {}) => { const L = two(t, o.n || 30), size = Math.min(o.size || 23, (o.max || 560) / (Math.max(...L.map((l) => l.length)) * 0.56)); return sign(id, x, y, L, { fill: "#ffe08a", ...o, size, c: "h" }); };
  // Somebody of the chapter: "Emma, head nurse". The same name has the same face and voice in every film
  // Customers share a few names (OWN), so the job tells them apart: "Radha, resident" is a student, "Radha, a customer" is old
  const actor = (n, job) => { const s = n.replace(/^Dr /, ""), same = Object.values(team).filter((p) => p.name.replace(/^Dr /, "").split(/[^A-Za-z]/)[0] === s); return LOOK[s] || same.find((p) => job && p.name === `${n}, ${job}`) || same[0]; };
  const KIT = {
    scene: (h, S) => {
      const [where, who1 = ""] = h.split("|").map((x) => x.trim()), [set, light] = where.split(/\s+/), R = SETS[set] || S.bad(`no such place: ${set} (${Object.keys(SETS).join(", ")})`) && SETS.office, ids = {};
      const cast = who1.split(";").map((x) => { const [n, ...job] = x.trim().split(/,\s*/), p = actor(n, job.join(", ")), id = "x-" + n.replace(/^Dr /, "").toLowerCase(); if (!p) { S.bad(`nobody is called ${n}`); return null; } S.cast[id] = { ...p, name: [n, ...job].join(", ") }; ids[n.replace(/^Dr /, "").toLowerCase()] = id; return id; }).filter(Boolean);
      if (cast.length < 1 || cast.length > 4) S.bad("1 to 4 people in a @scene");
      Object.assign(team, S.cast);
      const n = cast.length, X = [[320], [212, 428], [130, 320, 510], [92, 244, 396, 548]][n - 1] || [320], s = [1.36, 1.32, 1.2, 1.06][n - 1] || 1;
      return { ids, named: true, at: { y: 56 }, svg: () => { Object.assign(team, S.cast); return `${R[0]()}<rect width="640" height="400" fill="${light === "night" ? "#0c1640" : "#fff6e6"}" opacity="${light === "night" ? 0.46 : 0.12}"/>${cast.map((id, k) => who(id, X[k], 326 - 64 * Math.min(1, s), s)).join("")}${set === "ward" ? DESK.ward : /rig|plant/.test(set) ? DESK.rail : table(326, R[1])}<rect data-id="dark" class="h" x="-20" y="-20" width="680" height="440" fill="#060b20" opacity=".8"/><rect data-id="alarm" class="h fl-alarm" x="-20" y="-20" width="680" height="440" fill="#e5484d"/>`; } };
    },
    bars: (h, S) => {      // @bars Title | Before = 18000 = 18,000 | +After = 3600 = 3,600
      const [t, ...P] = h.split("|").map((x) => x.trim()), rows = P.map((x) => { const m = x.match(/^(\+?)(.*?)\s*=\s*([\d.]+)\s*=\s*(.*)$/); return m ? { c: m[1] ? "h" : "", l: m[2], v: +m[3], t: m[4] } : S.bad(`bar "${x}": Label = 94 = 94%`) && null; }).filter(Boolean), n = rows.length, most = Math.max(...rows.map((r) => r.v));
      if (n < 2 || n > 4) S.bad("2 to 4 bars"); if (n > 3 && /\{(sign|num)/.test(S.text)) S.bad("a sign lies on the 4th bar");
      const y0 = n === 2 ? 128 : 100, step = n === 2 ? 92 : 74;
      return { X: rows.map(() => 320), ids: {}, at: { y: 350 }, svg: () => `${grid()}${text(320, 48, t, { size: fit(t, 26, 580), w: 800, fill: "#fff" })}${rows.map((r, k) => { const W = Math.max(10, r.v / most * 430), y = y0 + k * step; return g(`p${k + 1}`, 60, y, `<rect data-id="hot-p${k + 1}" class="h" x="-16" y="-24" width="560" height="${step - 6}" rx="14" fill="#ffd54a33"/>${text(0, 0, r.l, { size: 20, a: "start", fill: "#fff", w: 700 })}<rect class="grow" y="10" width="${W}" height="30" rx="8" fill="${["#8fc1ff", "#ffd166", "#a9ecc4", "#ffb08a"][k]}"/>${text(W + 12, 32, r.t, { size: 23, a: "start", w: 800, fill: "#fff" })}`, { c: r.c }); }).join("")}` };
    },
    time: (h, S) => {      // @time 02:10 🔌 Dark | +03:20 🖨️ Lists
      const P = h.split("|").map((x) => { const m = x.trim().match(/^(\+?)(.+?)\s+(\S*\p{Extended_Pictographic}\S*)\s*(.*)$/u); return m ? { c: m[1] ? "h" : "", w: m[2], e: m[3], t: m[4] } : S.bad(`time "${x}": 02:10 🔌 Dark`) && null; }).filter(Boolean), n = P.length, X = [[320], [190, 450], [125, 320, 515], [92, 244, 396, 548]][n - 1] || [320], y = 300, size = 88;
      if (n < 3 || n > 4) S.bad("3 or 4 moments");
      return { X, y, size, gy: 172, at: { y: 62 }, svg: () => `${room(S.pal[0], S.pal[1], { sky: "" })}<path d="M30 172H610" stroke="${S.dark}" stroke-width="7" stroke-linecap="round"/><path d="M604 160l18 12l-18 12z" fill="${S.dark}"/>${things(P, X, y, size)}${P.map((p, k) => `<circle cx="${X[k]}" cy="172" r="9" fill="#ffd54a" stroke="${S.dark}" stroke-width="4"/>${text(X[k], 150, p.w, { size: fit(p.w, 22, 140), w: 800, fill: S.dark })}`).join("")}` };
    },
    title: (h, S) => { const E = h.split(/\s+/), n = E.length, size = [150, 128, 104, 88][n - 1] || 80, X = E.map((_, k) => 320 + (k - (n - 1) / 2) * (size + 34)); return { X, y: 326, size, svg: () => `<rect width="640" height="400" fill="${S.pal[0]}"/><path d="M0 286C160 262 300 296 440 280S600 270 640 284V400H0Z" fill="${S.pal[1]}"/><rect width="640" height="400" fill="url(#fl-room)"/><rect x="60" y="14" width="520" height="116" rx="18" fill="${S.dark}"/>${S.t.map((l, k) => text(320, 60 + k * 46, l, { size: fit(l, 38, 480), w: 800, fill: k ? "#ffd54a" : "#fff", id: "t" + (k + 1) })).join("")}${things(E.map((e) => ({ e })), X, 326, size)}` }; },
    stall: (h, S) => ({ svg: () => talk(stall(), TRIO, { extra: kettle() }), at: { y: 56 } }),
    place: (h, S) => { const P = h.split("|").filter((x, k) => k || !/^\s*\d?\s*$/.test(x)).map((x) => { const m = x.trim().match(/^(\+?)\s*(\S+)\s*(.*)$/); return { e: m[2], t: m[3], c: m[1] ? "h" : "" }; }), n = P.length, X = [[320], [190, 450], [125, 320, 515], [92, 244, 396, 548]][n - 1], size = [160, 150, 128, 108][n - 1]; if (n > 4) S.bad("at most 4 things"); return { X, y: 304, size, at: { y: 66 }, svg: () => room(S.pal[0], S.pal[1], { sky: "" }) + things(P, X, 304, size) }; },
    map: (h, S) => {
      const B = {}, W = []; h.split(";").forEach((ch) => { const ids = ch.split(">").map((x) => { const m = x.trim().match(/^(\+?)([a-z]\w*)\s*(\S*)\s*(.*)$/); if (!m) return S.bad(`box "${x}"`); if (!B[m[2]]) B[m[2]] = { e: isEmo(m[3]) ? m[3] : "", t: isEmo(m[3]) ? m[4] : `${m[3]} ${m[4]}`.trim(), c: m[1] ? "h" : "" }; return m[2]; }); ids.slice(1).forEach((b, k) => W.push(`${ids[k]}>${b}`)); });
      const reach = (a, b, seen = []) => a === b || W.some((w) => { const [x, y] = w.split(">"); return x === a && !seen.includes(y) && reach(y, b, [...seen, a]); }), order = Object.keys(B);
      const col = {}, ins = (id) => W.filter((w) => w.endsWith(">" + id)).map((w) => w.split(">")[0]).filter((x) => order.indexOf(x) < order.indexOf(id) || !reach(id, x)), depth = (id, path = []) => { if (col[id] != null) return col[id]; const a = ins(id).filter((x) => !path.includes(x) && x !== id); const d = a.length ? Math.max(...a.map((x) => depth(x, [...path, id]))) + 1 : 0; if (!path.length) col[id] = d; return d; };
      const ids = Object.keys(B); ids.forEach((id) => depth(id)); const most = Math.max(...ids.map((id) => col[id])), at = {};
      if (most > 3) { if (ids.length > most + 1) S.bad("more than 4 boxes one after the other: only a simple chain can be so long"); ids.forEach((id) => { const d = col[id]; at[id] = [92 + (d < 4 ? d : 7 - d) * 152, d < 4 ? 104 : 232]; }); }
      else ids.forEach((id) => { const same = ids.filter((x) => col[x] === col[id]), k = same.indexOf(id), n = same.length; if (n > 3) S.bad("more than 3 boxes under each other"); at[id] = [320 + (col[id] - most / 2) * [0, 240, 200, 152][most], [[176], [104, 224], [52, 144, 236]][n - 1 > 2 ? 2 : n - 1][k]]; });
      return { ids: B, at: { y: 344 }, svg: () => { const w = most > 2 ? 136 : 156, bx = ids.map((id) => { const b = B[id], [x, y] = at[id], H = b.e ? 76 : 54; places.set(id, [x, y, w / 2, H / 2]); return g(id, x, y, `<rect data-id="hot-${id}" class="h" x="${-w / 2 - 7}" y="${-H / 2 - 7}" width="${w + 14}" height="${H + 14}" rx="18" fill="#ffd54a"/><rect x="${-w / 2 + 2}" y="${-H / 2 + 5}" width="${w - 4}" height="${H}" rx="13" fill="#0003"/><rect x="${-w / 2}" y="${-H / 2}" width="${w}" height="${H}" rx="12" fill="#f4f7fb"/><rect x="${-w / 2}" y="${-H / 2}" width="${w}" height="${H}" rx="12" fill="url(#fl-down)" fill-opacity=".6"/>${b.e ? emo(b.e, 0, -2, 30) : ""}${text(0, b.e ? 26 : 7, b.t, { size: fit(b.t, 18.5, w - 14), w: 700, fill: "#1f2f45" })}${mark(id, w / 2 - 8, -H / 2 + 14, 30)}`, { c: b.c }); }).join(""); return grid() + W.map((l) => link(l, (x) => B[x].c === "h")).join("") + bx; } };
    },
    compare: (h, S) => { const P = h.split("|").map((x) => x.trim().match(/^(\S+)\s+(.*)$/) || S.bad("compare needs: 🧱 Left | 🧩 Right")), row = { left: 0, right: 0 }; return { ids: { left: 1, right: 1 }, row, at: { y: 358 }, svg: () => room(S.pal[0], S.pal[1], { sky: "" }) + ["left", "right"].map((id, k) => g(id, 165 + k * 310, 200, `<rect data-id="hot-${id}" class="h" x="-153" y="-189" width="306" height="378" rx="24" fill="#ffd54a"/><rect x="-145" y="-181" width="290" height="362" rx="18" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${emo(P[k][1], 0, -82, 84)}${text(0, -40, P[k][2], { size: fit(P[k][2], 25, 260), w: 800 })}<path d="M-110 -22H110" stroke="#e2cfa8" stroke-width="2"/>${mark(id, 108, -132, 46)}`)).join("") }; },
    decide: (h, S) => { const [t, e] = h.split("|").map((x) => x.trim()); return { svg: () => room("#4a4470", "#3a3357", { sky: "#2a2350" }) + table(300, "#6d5140") + `<circle cx="320" cy="252" r="92" fill="#fff" opacity=".2"/>` + emo(e || S.icon, 320, 296, 120) + sign("ds", 320, 128, two(t, 26), { size: Math.min(30, 520 / (Math.max(...two(t, 26).map((l) => l.length)) * 0.56)), c: "", fill: "#fffdf6" }) }; },
    lesson: (h, S) => { const [e, a, b, c] = h.split("|").map((x) => x.trim()); return { lesson: true, ids: { thing: 1 }, svg: () => lesson("Told at the tea stall", two(a, 25), b, c, g("thing", 102, 318, `<ellipse cy="4" rx="58" ry="9" fill="#0003"/>${emo(e, 0, -6, 120)}`)) }; },
  };
  const mark = (id, x, y, s) => `<g data-id="ok-${id}" class="h">${emo("✅", x, y + s * 0.35, s)}</g><g data-id="no-${id}" class="h">${emo("❌", x, y + s * 0.35, s)}</g>`;
  const things = (P, X, y, size) => P.map((p, k) => `${g(`p${k + 1}`, X[k], y, `<circle data-id="hot-p${k + 1}" class="h" cy="${-size * 0.42}" r="${size * 0.72}" fill="#fff3b8"/><ellipse cy="4" rx="${size * 0.46}" ry="${size * 0.08}" fill="#0002"/>${emo(p.e, 0, -size * 0.08, size)}${p.t ? `<rect x="${-Math.min(146, T(p.t, 19) + 26) / 2}" y="24" width="${Math.min(146, T(p.t, 19) + 26)}" height="34" rx="10" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${text(0, 48, p.t, { size: fit(p.t, 19, 132), w: 750 })}` : ""}${mark(`p${k + 1}`, size * 0.45, -size * 0.8, 44)}`, { c: p.c || "" })}`).join("");
  const kit = (slug, src) => {
    const problems = [], rows = src.trim().split("\n").map((x) => x.trim()).filter(Boolean), [id, icon, tt] = rows[0].replace(/^#\s*/, "").split("|").map((x) => x.trim()), code = [...slug.split("-")[0]].reduce((a, c) => a + c.charCodeAt(0), 0);
    const say = (x) => { const v = window.LabReader && window.LabReader.speak ? window.LabReader.speak(x) : x; return v === x ? { say: x } : { say: v, cap: x }; };
    const scenes = []; let sc = null;
    rows.slice(1).forEach((l) => { const m = l.match(/^@(\w+)\s*(.*)$/); if (m) return scenes.push(sc = { type: m[1], head: m[2], rows: [] }); if (sc) sc.rows.push(l); });
    const NAMES = { title: tt.replace(/ \/ /, " "), stall: "At the tea stall", place: "The story", map: "How it works", compare: "Side by side", decide: "You decide", lesson: "The lesson", scene: "On the spot", bars: "The numbers", time: "Step by step" };
    const cast = { ...team };
    films[slug] = { title: tt.replace(/ \/ /, " "), kit: true, problems, cast, scenes: scenes.map((q, si) => {
      const S = { cast, t: tt.split(" / "), icon, text: q.rows.join(" "), few: ["left", "right"].every((x) => q.rows.join(" ").split(`{${x} `).length <= 3), pal: PAL[(code + si) % PAL.length], dark: DARK[code % DARK.length], bad: (m) => { problems.push(`scene ${si + 1} @${q.type}: ${m}`); return []; } };
      if (!KIT[q.type]) { S.bad("unknown kind of scene"); return null; }
      const K = KIT[q.type](q.head, S), over = [], slot = {}, known = (x) => K.named ? K.ids[x.toLowerCase()] || S.bad(`"${x}" is not in this scene`) && null : /^\d$/.test(x) ? (K.X && +x <= K.X.length ? "p" + x : S.bad(`{${x}}: no such thing`) && null) : K.ids && K.ids[x] ? x : S.bad(`"${x}": no such box`) && null;
      const put = (kind, svg) => { const oid = `o${over.length}`; over.push(svg(oid)); const was = [kind, ...({ top: ["before", "after"], before: ["top"], after: ["top"] }[kind] || [])].map((x) => slot[x]).filter(Boolean); slot[kind] = oid; return (s) => { s.hide(...was); s.show(oid); }; };
      const act1 = (tok, li) => {
        let m = tok.match(/^(\w+)>(\w+)\s*(.*)$/); const mid = (K.at || {}).y || 60;
        if (m) { const a = known(m[1]), b = known(m[2]), t = m[3]; return a && b ? (s) => K.X ? s.send([a, b].map((x) => [K.X[+x.slice(1) - 1], K.gy || 250]), { t, ms: 1300 }) : s.go(a, b, { t }) : null; }
        const [k, ...r] = tok.split(/\s+/), rest = r.join(" ");
        if (k === "sign" || k === "think") { const e = isEmo(r[0]) ? r[0] : "", t = e ? r.slice(1).join(" ") : rest; if (!e) return put("top", (o) => card(o, 320, mid, t)); const L = [...new Intl.Segmenter().segment(e)].map((x) => x.segment), w = Math.max(L.length * 62, T(t, 18)) + 40, H = t ? 98 : 74, y = Math.max(H / 2 + 6, mid > 200 ? mid - 6 : mid); return put("top", (o) => g(o, 320, y, `<rect x="${-w / 2}" y="${-H / 2}" width="${w}" height="${H}" rx="16" fill="#fffdf6" stroke="#0002" stroke-width="2"/>${L.map((x, n) => emo(x, (n - (L.length - 1) / 2) * 62, t ? 10 : 18, 50)).join("")}${t ? text(0, H / 2 - 13, t, { size: 18, w: 700 }) : ""}`, { c: "h" })); }
        if (k === "num") { const [a, b] = rest.split("|").map((x) => x.trim()); return put("top", (o) => num(o, 320, mid > 200 ? 340 : 62, a, b || "")); }
        if (k === "before" || k === "after") return put(k, (o) => then(rest, rest, K.at && mid > 200 ? 346 : 56).split('<g transform').filter(Boolean)[k === "before" ? 0 : 1].replace(/^/, "<g transform").replace(/data-id="\w+"/, `data-id="${o}"`).replace("#ffffff1c", "#22303ce0"));
        if (k === "bubble") { const x = K.X && K.X[+r[0] - 1]; if (!x) return S.bad(`{${tok}}: which thing speaks? 1 to 4`) && null; slot.of = "p" + r[0]; const t = r.slice(1).join(" "), W = t.length * 9.6 + 26; return put("bub", (o) => bubble(o, Math.max(W / 2 + 8, Math.min(632 - W / 2, x + 20)), K.y - K.size - 26, t, { fill: "#fffdf6" })); }
        if (k === "table") { const L = [...new Intl.Segmenter().segment(rest.replace(/\s/g, ""))].map((x) => x.segment); return put("tab", (o) => g(o, 320, 386, L.map((x, n) => emo(x, (n - (L.length - 1) / 2) * 58, 0, 50)).join(""), { c: "h" })); }
        if (k === "left" || k === "right") { const n = K.row ? K.row[k]++ : S.bad(`{${k}} only in @compare`) && 9; if (n > 3) return S.bad(`more than 4 {${k}}`) && null; if (n > 2 && /\{(sign|num)/.test(S.text)) S.bad("a sign lies on the 4th row"); return put(k + n, (o) => g(o, k === "left" ? 165 : 475, S.few ? 226 + n * 72 : 206 + n * 46, S.few ? `<rect x="-130" y="-30" width="260" height="60" rx="13" fill="#efe6d2"/>${text(0, 8, rest, { size: fit(rest, 24, 240), w: 700 })}` : `<rect x="-130" y="-19" width="260" height="38" rx="10" fill="#efe6d2"/>${text(0, 6, rest, { size: fit(rest, 19, 244), w: 700 })}`, { c: "h" })); }
        if (k === "dark" || k === "alarm") return K.named ? (s) => (rest === "off" ? s.hide : s.show)(k) : S.bad(`{${k}} only in @scene`) && null;
        if (k === "clear") { const all = Object.keys(slot).filter((x) => x !== "of").map((x) => slot[x]); return (s) => s.hide(...all); }
        if (k === "rule") { const [a, b] = rest.split("|").map((x) => x.trim()); over.push(rule(a, b || "").replace(/font-size="30"/g, `font-size="${Math.min(30, 580 / (Math.max(a.length, (b || "").length) * 0.54))}"`)); return (s) => s.show("rule"); }
        if (k === "cut") { const w = rest.replace(/\s/g, "").split(">"); return w.length === 2 && w.map(known).every(Boolean) ? (s) => { s.show(w.join("-")); s.on(w.join("-"), "dead"); } : null; }
        const ids = r.map(known).filter(Boolean);
        if (!ids.length) return S.bad(`{${tok}}: I don't know this`) && null;
        if (k === "show") return (s) => s.show(...ids); if (k === "hide") { const b = slot.bub && ids.includes(slot.of) ? [slot.bub] : []; return (s) => s.hide(...ids, ...b); }
        if (k === "ok" || k === "no") return (s) => { ids.forEach((x) => s.hide(`${k === "ok" ? "no" : "ok"}-${x}`)); s.show(...ids.map((x) => `${k}-${x}`)); };
        if (k === "hot") return (s) => s.show(...ids.map((x) => "hot-" + x)); if (k === "cool") return (s) => s.hide(...ids.map((x) => "hot-" + x));
        if (k === "hop" || k === "shake") return (s) => ids.forEach((x) => s.on(x, k)); if (k === "still") return (s) => ids.forEach((x) => { s.off(x, "hop"); s.off(x, "shake"); });
        if (k === "big") return (s) => ids.forEach((x) => s.move(x, 0, 0, 1.22)); if (k === "small") return (s) => ids.forEach((x) => s.move(x, 0, 0, 0.6));
        if (k === "look") { const o = K.named && slot.top; return (s) => { if (o) s.hide(o); s.look(ids[0], 1.35); }; }      // close to a face, a sign would be cut
        return S.bad(`{${tok}}: I don't know this`) && null;
      };
      const lines = [], ask = [], answers = {}; let best = "", nth = 0;
      q.rows.forEach((l, li) => {
        const o = l.match(/^([ABC])(\*?)[.:)]?\s+(.*?)\s*=\s*(.*)$/); if (q.type === "decide" && o) { ask.push({ l: o[1], t: o[3] }); const v = say(o[4]); answers[o[1]] = v.cap ? v : v.say; if (o[2]) best = o[1]; return; }
        const m = l.match(q.type === "scene" ? /^(-|[A-Z][A-Za-z ]*:)\s*(.*)$/ : /^(-|[rjp]:)\s*(.*)$/); if (!m) return S.bad(`line not understood: ${l.slice(0, 50)}`);
        const by = K.named ? m[1] !== "-" && known(m[1].slice(0, -1).replace(/^Dr /, "")) : BY[m[1][0]], toks = [...m[2].matchAll(/\{([^}]*)\}/g)].map((x) => x[1].trim()), acts = toks.map((t) => act1(t, li)).filter(Boolean), words = m[2].replace(/\{[^}]*\}/g, "").replace(/\s+/g, " ").trim(), n = ++nth, seen = Object.keys(slot).some((x) => x !== "of"), looks = toks.some((t) => /^look/.test(t));
        if (by && !/stall|lesson|scene/.test(q.type)) S.bad("people speak only in @stall and @lesson");
        lines.push({ ...(by ? { by } : {}), ...say(words), gap: toks.some((t) => /^rule/.test(t)) ? 1.1 : /[?!]$/.test(words) ? 0.75 : 0.45, do: (s) => { if (!looks) /stall|scene/.test(q.type) && by && !toks.length && !seen ? s.look(by, 1.2) : s.cam(); if (K.lesson && n < 4) s.show("l" + n); acts.forEach((f) => f(s)); } });
      });
      if (q.type === "decide") { if (ask.length !== 3 || !best) S.bad("needs a question, then A, B, C, with * at the best one"); lines[lines.length - 1].ask = ask; lines[lines.length - 1].gap = 0.2; lines.push({ best, say: "", gap: 0.7, answers }); }
      return { name: NAMES[q.type], draw: () => K.svg() + over.join(""), lines };
    }).filter(Boolean) };
  };
  /* One @scene on a small stage inside a page (js/app/scenes.js). host holds .fl-svg, .fl-who and .fl-say. → { show(line), problems, cast }
     The big film and a small stage never play at the same time, so they share the drawing functions: the stage is borrowed for each step */
  const inPage = (host, head, rows) => {
    const id = "in-page"; kit(id, `# ${id} | 🎬 | Scene\n@scene ${head}\n${rows.join("\n")}`); const f = films[id]; delete films[id];
    const mine = { ...f, steps: f.scenes.flatMap((s) => s.lines.map((l) => ({ ...l, scene: s }))) }; let at = -1, sc = null;
    const borrow = (fn) => { if (box) return; Object.assign(team, f.cast); [box, film, cur, scene] = [host, mine, at, sc]; try { fn(); } finally { at = cur; sc = scene; box = null; film = null; cur = -1; scene = null; } };
    return { problems: f.problems, cast: f.cast, show: (k) => borrow(() => show(k)), quiet: () => host.querySelectorAll(".person.talk").forEach((e) => e.classList.remove("talk")) };
  };
  window.LabFilm = { films, team, people, open, kit, inPage };
})();
