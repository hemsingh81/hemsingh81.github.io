/* The 3D part of a moving picture (stage.js): servers, databases, queues and people made of simple shapes, and requests and
   responses that travel between them. Loaded only when a picture comes near the screen.
   Where everything is follows from the step and the time in it, so jumping, pausing and replaying always give the right picture */
import * as T from "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.min.js";

const C = { blue: 0x5a86cc, teal: 0x3b9c94, red: 0xd9715a, violet: 0x8a73c4, amber: 0xdc9f3e, orange: 0xd58a52, slate: 0x7b8b97, brown: 0xa0795a, dark: 0x2e3f4c, pale: 0xeaf1f3, skin: 0xd7a27a };
export const FLOW = { req: 0x2f74d0, res: 0x2b9a5e, err: 0xd64541, evt: 0xd98a1f, file: 0x8a63c9 };
const LAMP = { ok: 0x3cc47c, slow: 0xf0b13a, hot: 0xf08a2a, down: 0xe04a44 };

/* ---------- Shapes ---------- */
const kept = new Map(), once = (k, f) => { if (!kept.has(k)) kept.set(k, f()); return kept.get(k); };
const flat = (pts) => { const s = new T.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s; };
const rounded = (w, h, d, r = 0.09) => once(`r${w},${h},${d},${r}`, () => {
  const s = new T.Shape(), x = w / 2 - r, z = d / 2 - r, q = Math.min(0.045, h / 4);
  s.absarc(x, z, r, 0, Math.PI / 2); s.absarc(-x, z, r, Math.PI / 2, Math.PI); s.absarc(-x, -z, r, Math.PI, Math.PI * 1.5); s.absarc(x, -z, r, Math.PI * 1.5, Math.PI * 2);
  const g = new T.ExtrudeGeometry(s, { depth: h - 2 * q, bevelThickness: q, bevelSize: q, bevelOffset: -q, bevelSegments: 2, curveSegments: 5 });
  g.rotateX(-Math.PI / 2); g.translate(0, q, 0); return g;
});
const cyl = (r, h, n = 28, r2 = r) => once(`c${r},${h},${n},${r2}`, () => new T.CylinderGeometry(r2, r, h, n).translate(0, h / 2, 0));
const ball = (r) => once(`b${r}`, () => new T.SphereGeometry(r, 20, 14));
const plate2d = (key, pts, h) => once(key, () => new T.ExtrudeGeometry(flat(pts), { depth: h, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 }));
const BOLT = [[0.12, 0.62], [-0.3, -0.06], [-0.03, -0.06], [-0.12, -0.62], [0.3, 0.1], [0.03, 0.1]];

// Every kind: (add) => height. add(shape, colour, x, y, z) puts one piece there
const KINDS = {
  service: (a) => { a(rounded(1.35, 0.82, 1.1), C.blue); a(rounded(1.05, 0.05, 0.8), 0x86aae0, 0, 0.82); [0.24, 0.46].forEach((y) => a(rounded(0.95, 0.1, 0.05, 0.02), C.dark, 0, y, 0.54)); return 0.9; },
  part: (a) => { a(rounded(1.3, 0.5, 0.95), 0x6f9ad6); a(rounded(0.9, 0.05, 0.6), 0xa7c4ec, 0, 0.5); return 0.58; },
  server: (a) => { a(rounded(1.5, 2, 1.25), C.dark); for (let k = 0; k < 5; k++) { a(rounded(1.24, 0.25, 0.08, 0.03), 0x52718c, 0, 0.18 + k * 0.35, 0.62); a(ball(0.045), 0x7be0b0, 0.48, 0.3 + k * 0.35, 0.69); } return 2.05; },
  db: (a) => { for (let k = 0; k < 3; k++) { a(cyl(0.66, 0.36), C.teal, 0, 0.02 + k * 0.42); a(cyl(0.6, 0.07), 0x8ed0c9, 0, 0.37 + k * 0.42); } return 1.3; },
  cache: (a) => { a(cyl(0.62, 0.34, 6), C.red); const b = a(plate2d("bolt", BOLT, 0.1), 0xffd77a, 0, 1, -0.05); b.scale.setScalar(0.85); return 1.6; },
  func: (a) => { a(cyl(0.6, 0.12), 0x5b4a2a); const b = a(plate2d("bolt", BOLT, 0.1), C.amber, 0, 0.86, -0.05); b.scale.setScalar(1.1); return 1.6; },
  gate: (a) => { [-0.72, 0.72].forEach((z) => a(rounded(0.36, 1.55, 0.36), C.violet, 0, 0, z)); a(rounded(0.46, 0.34, 1.95), 0xa794da, 0, 1.5); a(rounded(0.1, 0.08, 1.1, 0.03), 0xf4d28a, 0, 0.55); return 1.9; },
  globe: (a) => { a(cyl(0.5, 0.1), C.dark); a(ball(0.68), 0x4f8fc9, 0, 0.85); const w = a(once("net", () => new T.TorusGeometry(0.7, 0.018, 6, 40)), 0xd9ecff, 0, 0.85); w.rotation.x = Math.PI / 2; [0, 1, 2].forEach((k) => { a(once("net", () => 0), 0xd9ecff, 0, 0.85).rotation.y = k * Math.PI / 3; }); return 1.6; },
  topic: (a) => { a(cyl(0.72, 0.5, 6), C.orange); a(cyl(0.6, 0.06, 6), 0xf0bd92, 0, 0.5); [-0.5, 0, 0.5].forEach((z) => { a(once("cone", () => new T.ConeGeometry(0.13, 0.3, 14).rotateZ(-Math.PI / 2)), 0xf0bd92, 0.92, 0.3, z); }); return 0.7; },
  queue: (a) => { a(rounded(2.3, 0.14, 0.86), C.orange); [-0.4, 0.4].forEach((z) => a(rounded(2.3, 0.42, 0.08, 0.03), 0xe5aa7c, 0, 0.1, z)); for (let k = 0; k < 5; k++) a(rounded(0.26, 0.28, 0.46, 0.04), 0xfff1dc, -0.84 + k * 0.42, 0.14); return 0.65; },
  bank: (a) => { a(rounded(1.6, 0.16, 1.1), C.slate); [-0.55, -0.18, 0.18, 0.55].forEach((x) => a(cyl(0.09, 0.7, 12), C.pale, x, 0.16, 0.35)); a(rounded(1.35, 0.7, 0.55), 0x93a3ae, 0, 0.16, -0.15); const r = a(plate2d("roof", [[-0.9, 0], [0.9, 0], [0, 0.5]], 1), C.slate, 0, 0.88, -0.5); r.scale.z = 1; return 1.45; },
  shop: (a) => { a(rounded(1.5, 0.95, 1), C.brown); a(rounded(0.4, 0.6, 0.05, 0.02), 0x5b4232, 0.35, 0, 0.5); a(rounded(0.5, 0.36, 0.05, 0.02), 0xf2dfb8, -0.35, 0.3, 0.5); for (let k = 0; k < 6; k++) a(rounded(0.25, 0.08, 0.55, 0.02), k % 2 ? 0xf5ead9 : 0xb8584a, -0.63 + k * 0.252, 0.92, 0.42); return 1.1; },
  store: (a) => { for (let k = 0; k < 3; k++) { a(rounded(1.25, 0.36, 0.95), k % 2 ? 0x9b86cf : C.violet, 0, k * 0.4); a(rounded(0.34, 0.08, 0.05, 0.02), C.pale, 0, 0.14 + k * 0.4, 0.48); } return 1.25; },
  phone: (a) => { const g = [a(rounded(0.62, 1.2, 0.12, 0.05), C.dark), a(rounded(0.52, 1, 0.03, 0.03), 0x9fd0f0, 0, 0.1, 0.06), a(rounded(0.36, 0.14, 0.03, 0.02), 0x2b9a5e, 0, 0.2, 0.08)]; g.forEach((m) => { m.rotation.x = -0.12; }); return 1.3; },
  laptop: (a) => { a(rounded(1.3, 0.09, 0.85), C.slate, 0, 0, 0.15); const s = a(rounded(1.3, 0.85, 0.08, 0.04), C.dark, 0, 0.06, -0.3), t = a(rounded(1.14, 0.7, 0.03, 0.03), 0x9fd0f0, 0, 0.13, -0.24); s.rotation.x = t.rotation.x = -0.16; return 1; },
  scanner: (a) => { const h = a(rounded(0.3, 0.75, 0.34), C.dark, -0.1, 0, 0); h.rotation.z = -0.2; a(rounded(0.95, 0.36, 0.5), 0xe0a63a, 0.1, 0.7); a(rounded(0.05, 0.16, 0.34, 0.02), 0xe04a44, 0.58, 0.8); return 1.15; },
  seat: (a) => { a(rounded(0.95, 0.18, 0.85), 0xb8474f, 0, 0.45); a(rounded(0.95, 0.95, 0.18), 0xc9565e, 0, 0.55, -0.38); [-0.38, 0.38].forEach((x) => a(rounded(0.12, 0.5, 0.7, 0.04), C.dark, x, 0, 0)); return 1.55; },
  switch: (a) => { a(rounded(1.1, 0.2, 0.8), C.dark); [-0.38, 0.38].forEach((x) => a(cyl(0.11, 0.4, 14), 0xf4d28a, x, 0.2)); const l = a(rounded(0.9, 0.1, 0.14, 0.03), LAMP.down, 0, 0.6); l.geometry = l.geometry.clone().translate(0.4, 0, 0); l.position.x = -0.38; l.userData.lever = true; return 1.3; },
  wall: (a) => { a(rounded(6, 1.15, 0.2, 0.05), 0x90a0a8); for (let k = 0; k < 7; k++) a(ball(0.05), 0x5c6b74, -2.7 + k * 0.9, 0.95, 0.11); return 1.2; },
  ai: (a) => { a(cyl(0.6, 0.12), C.dark); a(once("ico", () => new T.IcosahedronGeometry(0.6, 0)), 0x9c7fe0, 0, 0.92).userData.spin = true; return 1.6; },
  ledger: (a) => { a(rounded(1.9, 1.9, 0.14, 0.05), 0xf3ead6).rotation.x = -0.2; for (let k = 0; k < 5; k++) { const m = a(rounded(1.5 - (k % 3) * 0.2, 0.16, 0.06, 0.02), k % 2 ? 0x6f8fb8 : 0x4f74a6, -0.1 + (k % 3) * -0.0, 1.5 - k * 0.32, 0.1 - (1.5 - k * 0.32) * 0.2 + 0.02); m.rotation.x = -0.2; m.userData.line = k; } return 1.95; },
  gauge: (a) => { a(rounded(0.62, 0.1, 0.62), C.dark); const f = a(rounded(0.4, 1, 0.4), 0x3cc47c, 0, 0.1); f.userData.fill = true; const g = a(rounded(0.52, 1.7, 0.52), 0xffffff, 0, 0.1); g.material.transparent = true; g.material.opacity = 0.22; g.material.depthWrite = false; g.castShadow = false; g.userData.glass = true; return 1.9; },
  choice: (a) => { a(cyl(0.5, 0.1), 0x5b4a2a); a(once("rhomb", () => new T.OctahedronGeometry(0.62).scale(1, 1, 0.55)), 0xe3b04b, 0, 0.78); return 1.45; },
  safe: (a) => { a(rounded(1.1, 1.15, 0.95), 0x4d6472); a(rounded(0.86, 0.88, 0.06, 0.03), 0x6d8796, 0, 0.13, 0.48); a(once("dial", () => new T.TorusGeometry(0.17, 0.04, 8, 24)), 0xf4d28a, 0, 0.58, 0.55); a(rounded(0.42, 0.06, 0.04, 0.02), 0xf4d28a, 0, 0.55, 0.56); return 1.25; },
  screen: (a) => { a(cyl(0.34, 0.08), C.dark); a(rounded(0.12, 0.4, 0.12, 0.03), C.dark); a(rounded(1.5, 0.95, 0.1, 0.05), C.dark, 0, 0.34); a(rounded(1.34, 0.8, 0.03, 0.03), 0xdff0ee, 0, 0.41, 0.05); [0.22, 0.42, 0.32, 0.58].forEach((h, k) => a(rounded(0.17, h, 0.03, 0.01), [0x3b9c94, 0x5a86cc, 0xdc9f3e, 0xd9715a][k], -0.42 + k * 0.28, 0.47, 0.08)); return 1.35; },
  card: (a) => { a(rounded(1.25, 1.05, 0.14, 0.05), 0xf3ead6).rotation.x = -0.15; [0.75, 0.5, 0.25].forEach((y, k) => { a(rounded(k ? 0.85 : 0.95, 0.09, 0.04, 0.02), 0x8aa0b8, 0, y, 0.12 - y * 0.15).rotation.x = -0.15; }); return 1.1; },
  plate: (a, w, d) => { a(rounded(w, 0.12, d, 0.25), 0xc9d8e6); return 0.2; },
};
const PACK = {
  req: () => ball(0.17), res: () => rounded(0.34, 0.24, 0.26, 0.05), err: () => once("oct", () => new T.OctahedronGeometry(0.22)),
  evt: () => once("star", () => new T.CylinderGeometry(0.19, 0.19, 0.12, 5).rotateX(Math.PI / 2)), file: () => rounded(0.42, 0.5, 0.08, 0.03),
};
const LAMPS = new Set(["service", "part", "server"]), BIG = 1.2;            // only boxes have a lamp; the others glow

/* ---------- One renderer for all pictures of a page: a browser allows only a few ---------- */
let gl = null;
const renderer = () => {
  if (gl) return gl;
  gl = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false, powerPreference: "low-power" });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
  gl.domElement.setAttribute("aria-hidden", "true");
  gl.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
  return gl;
};
const mix = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (k) => k * k * (3 - 2 * k);
const tmp = new T.Vector3(), col = new T.Color(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3();

export const make = (box, layer, data) => {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(11, 1, 1, 400), nodes = new Map(), links = new Map(), fade = new T.Color(0xf3f6f5);
  const sun = new T.DirectionalLight(0xffffff, 2.3); sun.position.set(-5, 13, 8); sun.castShadow = true; sun.shadow.mapSize.setScalar(innerWidth < 700 ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 12, bottom: -12, near: 1, far: 40 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  scene.add(sun, sun.target, new T.HemisphereLight(0xffffff, 0xb9c6cc, 1.7));
  const floor = new T.Mesh(new T.PlaneGeometry(60, 40).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.16 })); floor.receiveShadow = true; scene.add(floor);
  const div = (c, text = "") => { const d = document.createElement("div"); d.className = c; d.textContent = text; layer.append(d); return d; };
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- People and things ---------- */
  const crowd = (n) => {
    const g = new T.Group(), body = new T.InstancedMesh(once("man", () => new T.CapsuleGeometry(0.16, 0.28, 3, 12).translate(0, 0.3, 0)), new T.MeshStandardMaterial({ roughness: 0.7 }), 60), head = new T.InstancedMesh(ball(0.145), new T.MeshStandardMaterial({ roughness: 0.7 }), 60);
    const CLOTH = [0x5a86cc, 0xd9715a, 0x3b9c94, 0xdc9f3e, 0x8a73c4, 0xc9648c, 0x5f9a63], SKIN = [0xd7a27a, 0xb97a4b, 0x8d5a34, 0xe3b48f];
    for (let k = 0; k < 60; k++) { body.setColorAt(k, col.setHex(CLOTH[k * 5 % 7])); head.setColorAt(k, col.setHex(SKIN[k * 3 % 4])); }
    [body, head].forEach((m) => { m.castShadow = true; m.frustumCulled = false; g.add(m); }); n.men = [body, head]; n.count = 0; n.h = 1; return g;
  };
  const man = (k) => { const r = 0.29 * Math.sqrt(k + 0.3), a = k * 2.399963; return [Math.cos(a) * r, Math.sin(a) * r]; };
  const thing = (n, w, d) => {
    const g = new T.Group();
    n.h = KINDS[n.kind]((shape, colour, x = 0, y = 0, z = 0) => {
      const m = new T.Mesh(shape, new T.MeshStandardMaterial({ color: colour, roughness: 0.62, metalness: 0.02 })); m.position.set(x, y, z); m.castShadow = n.kind !== "plate"; m.receiveShadow = true;
      m.userData.base = new T.Color(colour); g.add(m); return m;
    }, w, d * 1.1);
    if (LAMPS.has(n.kind)) { const l = new T.Mesh(ball(0.085), new T.MeshBasicMaterial()); l.position.set(0.5, n.kind === "part" ? 0.62 : n.kind === "service" ? 0.95 : n.h, 0.32); l.userData.lamp = true; g.add(l); }
    if (n.kind !== "plate" && n.kind !== "wall") n.h *= BIG; return g;
  };
  const node = (id, def) => {
    if (nodes.has(id)) return nodes.get(id);
    const [kind, x, z, name, sub, w, d, pic] = def, n = { id, kind, x, z: z * 1.1, w: w || 1.4, d: d || 1.1, home: [x, z * 1.1], root: new T.Group(), copies: [], seen: 0, dim: 0, bad: 0, mem: 0, big: 1, lines: 0, bump: 0, want: {} };
    if (kind === "crowd") n.root.add(crowd(n)); else { const g = thing(n, w, d); n.root.add(g); n.copies.push(g); }
    n.lab = div("lab"); n.lab.innerHTML = "<b></b><i></i>"; n.lab.firstChild.textContent = name || ""; n.lab.lastChild.textContent = sub || ""; if (pic) { const i = new Image(); i.src = pic; i.alt = ""; n.lab.prepend(i); } n.note = div("tag");
    n.root.position.set(x, 0, n.z); n.root.visible = false; scene.add(n.root); nodes.set(id, n); return n;
  };
  const copiesOf = (n, want) => { while (n.copies.length < want) { const g = thing(n, n.w, n.d); g.scale.setScalar(0.001); n.root.add(g); n.copies.push(g); } };
  // The place of copy k when there are "all": two rows, one behind the other
  const spot = (k, all) => { if (all < 2) return [0, 0, BIG]; const cols = Math.ceil(all / 2), row = k % 2, c = k >> 1; return [(c - (cols - 1) / 2) * 1.15, (row - 0.5) * 1.1, 0.72]; };

  /* ---------- Steps ---------- */
  const steps = data.steps, all = steps.map(() => null);
  const shownAt = (k) => {
    if (all[k]) return all[k]; const s = steps[k]; let list;
    if (s.nodes) list = Object.keys(s.nodes).map((i) => `${k}:${i}`);
    else if (!s.show) list = shownAt(k - 1);
    else if (/^[+-]/.test(s.show)) { const set = new Set(shownAt(k - 1)); s.show.split(" ").forEach((x) => (x[0] === "+" ? set.add(x.slice(1)) : set.delete(x.slice(1)))); list = [...set]; } else list = s.show.split(" ");
    return (all[k] = list);
  };
  const key = (k, id) => (steps[k].nodes ? `${k}:${id}` : id);
  const parse = (k) => (steps[k].run || []).map((g) => (Array.isArray(g) ? g : [g]).map((f) => { const [path, kind, label, many, stop] = f.split("|"), rest = [many, stop]; return { path: path.split(">").map((i) => key(k, i)), kind, label, n: +((rest.find((x) => /^x\d/.test(x || "")) || "x1").slice(1)), stop: rest.includes("stop") }; }));
  let cur = -1, t = 0, len = 1, flows = [], loops = 0;
  const strip = (a, b) => {
    const id = [a, b].sort().join("~"); if (links.has(id)) return links.get(id);
    const m = new T.Mesh(once("strip", () => new T.BoxGeometry(1, 0.03, 0.075)), new T.MeshBasicMaterial()); m.position.y = 0.14; scene.add(m); const l = { m, a: nodes.get(a), b: nodes.get(b), on: 0, want: 0 }; links.set(id, l); return l;
  };
  const clear = () => { flows.forEach((f) => { f.items.forEach((m) => scene.remove(m)); f.lab.remove(); }); flows = []; };
  const hopTime = (a, b) => 0.55 + Math.hypot(a.want.x - b.want.x, a.want.z - b.want.z) * 0.1;
  const show = (k, fast) => {
    cur = k; t = 0; loops = 0; clear(); const s = steps[k], defs = { ...(data.nodes || {}), ...(s.nodes || {}) }, here = shownAt(k), set = s.set || {};
    here.forEach((id) => node(id, defs[id.includes(":") ? id.split(":")[1] : id]));
    const groups = parse(k), used = new Set(groups.flat().flatMap((f) => f.path)), look = s.look ? new Set(s.look.split(" ")) : null;
    nodes.forEach((n, id) => {
      const on = here.includes(id), v = set[id.includes(":") ? id.split(":")[1] : id] || {};
      n.want = { on, x: v.at ? v.at[0] : n.home[0], z: v.at ? v.at[1] * 1.1 : n.home[1], state: v.s || "ok", n: v.n || 1, men: v.n || 9, mem: v.mem || 0, big: v.big || 1, dim: look && !look.has(id) && !used.has(id) ? 1 : 0 };
      if (on && n.kind !== "crowd" && n.kind !== "ledger") copiesOf(n, n.want.n);
      n.lines = n.kind === "ledger" ? 0 : n.lines; n.note.textContent = v.note || ""; n.note.dataset.s = v.s || "ok"; n.lab.classList.toggle("far", !!n.want.dim); n.size = null;
    });
    // The way between two things: strong in this step, thin when an earlier step used it. wires: all ways are there from the start
    links.forEach((l) => { l.want = 0; }); if (data.wires) data.edges.forEach((e) => { strip(e.from, e.to).want = 0.4; });
    if (!s.nodes && !data.wires) for (let j = 0; j < k; j++) parse(j).flat().forEach((f) => f.path.slice(1).forEach((b, i) => { const a = f.path[i]; if (here.includes(a) && here.includes(b)) strip(a, b).want = 0.35; }));
    let at = still.matches ? 0 : 0.35;
    groups.forEach((g) => {
      let last = 0;
      g.forEach((f) => {
        const ns = f.path.map((i) => nodes.get(i)), times = ns.slice(1).map((b, i) => hopTime(ns[i], b)), whole = times.reduce((x, y) => x + y, 0), gap = f.n > 1 ? Math.min(0.24, 2.2 / f.n) : 0;
        ns.slice(1).forEach((b, i) => { strip(ns[i].id, b.id).want = 1; });
        const mat = once("m" + f.kind, () => new T.MeshStandardMaterial({ color: FLOW[f.kind], emissive: FLOW[f.kind], emissiveIntensity: 0.35, roughness: 0.45 }));
        const items = Array.from({ length: f.n }, (_, j) => { const m = new T.Mesh(PACK[f.kind](), mat); m.castShadow = true; m.visible = false; m.userData.r = [((j * 37) % 11) / 11 - 0.5, ((j * 53) % 13) / 13 - 0.5, (j * 17) % 60]; scene.add(m); return m; });
        const lab = div("flow " + f.kind, f.label); lab.hidden = !f.label; flows.push({ ...f, ns, times, whole, gap, items, lab, at, end: at + whole + gap * (f.n - 1), hit: 0 }); last = Math.max(last, whole + gap * (f.n - 1));
      });
      at += last + (g.some((f) => f.stop) ? 1 : 0.2);
    });
    len = at + 1.1; sizes(); aim(fast); if (fast) settle();
    return len;
  };

  /* ---------- The camera: from the front and above, always near enough to see what matters ---------- */
  const goal = { c: new T.Vector3(), d: 60 }, now = { c: new T.Vector3(), d: 60, yaw: 0 }; let turn = 0, W = 1, H = 1;
  const UP = 0.76, SIDE = 0.1, DIR = (yaw) => tmp.set(Math.sin(yaw + SIDE) * Math.cos(UP), Math.sin(UP), Math.cos(yaw + SIDE) * Math.cos(UP));
  const place = (c, d, yaw) => { cam.position.copy(c).addScaledVector(DIR(yaw), d); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); };
  const foot = () => { const f = layer.getRootNode().querySelector(".foot"); return f ? f.offsetHeight : 54; };
  const corners = (list) => list.flatMap((n) => { const r = n.kind === "crowd" ? 0.3 + 0.29 * Math.sqrt(n.want.men) : 0, wide = n.want.n > 1 ? Math.ceil(n.want.n / 2) * 0.55 : 0, w = r || Math.max(n.w / 2, wide), d = r || n.d / 2, hi = (n.h || 1) * n.want.big + (n.note.textContent ? 0.75 : 0.25); return [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [0, hi].map((y) => new T.Vector3(n.want.x + a * w, y, n.want.z + b * d)))); });
  const fit = (pts) => {
    // The nearest place from which all the points are inside the picture, with room for the names
    const c = new T.Box3().setFromPoints(pts).getCenter(new T.Vector3()), mx = 1 - Math.min(0.3, 74 / W), top = 1 - 76 / H, low = -1 + (foot() + 28) * 2 / H; let a = 6, b = 260;
    const box2 = (d) => { place(c, d, 0); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; pts.forEach((p) => { tmp.copy(p).project(cam); x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x); y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y); }); return [x0, x1, y0, y1]; };
    for (let k = 0; k < 22; k++) { const d = (a + b) / 2, [x0, x1, y0, y1] = box2(d); if (x1 - x0 <= 2 * mx && y1 - y0 <= top - low) b = d; else a = d; }
    const [x0, x1, y0, y1] = box2(b), h = Math.tan(cam.fov * Math.PI / 360) * b;       // move sideways and up, so that it stands in the middle of the free room
    c.x += (x0 + x1) / 2 * h * cam.aspect * Math.cos(SIDE); c.z -= (x0 + x1) / 2 * h * cam.aspect * Math.sin(SIDE); c.y += ((y0 + y1) / 2 - (top + low) / 2) * h / Math.cos(UP); return { c, d: b };
  };
  const aim = (fast) => {
    if (cur < 0 || W < 2) return; cam.aspect = W / H; const here = shownAt(cur).map((i) => nodes.get(i)), near = here.filter((n) => !n.want.dim), busy = here.filter((n) => flows.some((f) => f.ns.includes(n)));
    const whole = fit(corners(here)); let f = whole;
    if (near.length < here.length || W < 620) f = fit(corners(W < 620 && busy.length && !steps[cur].nodes && !steps[cur].look ? busy : near));
    if (W >= 620) f.d = Math.max(f.d, whole.d * 0.62);
    f.d = Math.max(f.d, 26); goal.c.copy(f.c); goal.d = f.d; if (fast) { now.c.copy(goal.c); now.d = goal.d; }
  };

  /* ---------- Draw one moment ---------- */
  const point = (n, r, out) => { if (n.kind === "crowd") { const [x, z] = man(r[2] % Math.max(1, Math.round(n.want.men))); return out.set(n.x + x, 0.55, n.z + z); } return out.set(n.x, n.kind === "gate" ? 0.7 : Math.min(0.85, (n.h || 1) * 0.6) + 0.1, n.z); };
  const A = new T.Vector3(), B = new T.Vector3();
  const fly = (f, time) => {
    let on = false;
    f.items.forEach((m, j) => {
      let s = time - f.at - j * f.gap; const r = m.userData.r;
      if (still.matches) s = f.whole * (0.3 + 0.4 * (j + 0.5) / f.n); else if (s < 0) { m.visible = false; return; }
      let hop = 0; while (hop < f.times.length - 1 && s > f.times[hop]) s -= f.times[hop++];
      let k = clamp(s / f.times[hop]); const last = hop === f.times.length - 1, over = s - f.times[hop];
      if (f.stop && last) { const end = f.n > 1 ? 0.76 - (j % 8) * 0.07 : 0.62; if (k >= end) { k = end; } if (f.n === 1 && s > f.times[hop] * end + 0.7) { m.visible = false; return; } }
      else if (last && over > 0) { if (over > 0.02 && f.hit <= j && !still.matches) { f.hit = j + 1; land(f.ns[f.ns.length - 1]); } m.visible = false; return; }
      if (last || k < 1) on = true;
      const a = f.ns[hop], b = f.ns[hop + 1]; point(a, r, A); point(b, r, B); const e = f.stop ? k : ease(k), L = A.distanceTo(B), side = /res|err/.test(f.kind) ? 0.24 : -0.24, dx = (B.x - A.x) / (L || 1), dz = (B.z - A.z) / (L || 1), many = f.n > 3 ? 0.55 : 0, bend = Math.sin(e * Math.PI);
      const way = dx < 0 ? -1 : 1;                                                       // requests on one side of the way, answers on the other
      m.position.set(mix(A.x, B.x, e) - dz * bend * (side * way + r[0] * many), mix(A.y, B.y, e) + bend * (0.4 + L * 0.06), mix(A.z, B.z, e) + dx * bend * (side * way + r[0] * many) + (many ? r[1] * 0.3 : 0));
      if (f.stop && k >= (f.n > 1 ? 0.2 : 0.62)) m.position.y += Math.sin(time * 9 + j) * 0.03;
      m.rotation.set(f.kind === "file" ? -0.2 : 0, f.kind === "res" || f.kind === "file" ? 0.3 : time * 1.6 + j, 0); m.scale.setScalar(clamp(Math.min(k * 8 + (hop ? 1 : 0), 1), 0.01) * (f.n > 9 ? 0.8 : 1)); m.visible = true;
    });
    f.live = still.matches || on || (time > f.at && time < f.end + 0.5);
  };
  const land = (n) => { n.bump = 1; if (n.kind === "ledger") n.lines++; };
  const paint = (n, dt, time) => {
    const k = 1 - Math.exp(-dt * 6), w = n.want; n.seen = mix(n.seen, w.on ? 1 : 0, k); if (!w.on && n.seen < 0.02) n.seen = 0;
    n.root.visible = n.seen > 0.01; if (!n.root.visible) return;
    n.x = mix(n.x, w.x, k); n.z = mix(n.z, w.z, k); n.dim = mix(n.dim, w.dim, k); n.bad = mix(n.bad, w.state === "down" ? 1 : 0, k); n.mem = mix(n.mem, w.mem, k * 0.4); n.big = mix(n.big, w.big, k * 0.6); n.bump *= Math.exp(-dt * 7);
    n.root.position.set(n.x, 0, n.z); const pop = n.seen * (1 + n.bump * 0.07);
    if (n.men) {
      const to = w.men, was = n.count; n.count = Math.abs(n.count - to) < 0.05 ? to : mix(n.count, to, k * 0.5); const jump = w.state === "hot" && !still.matches;
      for (let j = 0; j < 60; j++) { const [x, z] = man(j), s = clamp(n.count - j) * n.seen, y = jump ? Math.max(0, Math.sin(time * 7 + j * 1.7)) * 0.09 : 0; M.compose(tmp.set(x, y, z), Q.identity(), S.setScalar(s || 0.0001)); n.men[0].setMatrixAt(j, M); M.setPosition(x, y + 0.75 * s, z); n.men[1].setMatrixAt(j, M); }
      n.men.forEach((m) => { m.instanceMatrix.needsUpdate = true; m.material.color.set(0xffffff).lerp(fade, n.dim * 0.4); }); return was;
    }
    n.copies.forEach((g, j) => {
      const [x, z, s] = j < w.n ? spot(j, w.n) : [0, 0, 0.0001], sc = g.userData.s = mix(g.userData.s || 0, s * pop / (n.kind === "plate" || n.kind === "wall" ? BIG : 1), k); g.scale.setScalar(Math.max(sc * (n.kind === "server" ? n.big : 1), 0.0001)); g.position.x = mix(g.position.x, x, k); g.position.z = mix(g.position.z, z, k); g.visible = sc > 0.01;
      const flatKind = n.kind === "plate"; g.rotation.z = flatKind ? 0 : -n.bad * 0.13; g.position.y = flatKind ? 0 : 0.12 - n.bad * 0.08;
      g.children.forEach((m) => {
        const u = m.userData;
        if (u.lamp) { const c = LAMP[w.state] || LAMP.ok, glow = w.state === "ok" ? 1 : 0.65 + 0.35 * Math.sin(time * 6); m.material.color.setHex(c).lerp(fade, n.dim * 0.7 + (1 - glow) * 0.4); m.scale.setScalar(w.state === "ok" ? 1 : 1.5); return; }
        if (u.spin && !still.matches) m.rotation.y = time * 0.8;
        if (u.lever) m.rotation.z = mix(m.rotation.z, w.state === "ok" ? 0 : 0.85, k);
        if (u.line != null) { const s = u.line < n.lines ? 1 : 0.001; m.scale.x = mix(m.scale.x, s, k); }
        if (u.glass) { m.scale.y = n.big; n.h = 2.2 * n.big; }
        if (u.fill) { m.scale.y = Math.max(0.02, n.mem * 1.62 * n.big); m.material.color.setHex(0x3cc47c).lerp(col.setHex(n.mem > 0.6 ? 0xe04a44 : 0xf0b13a), clamp(n.mem > 0.6 ? (n.mem - 0.45) * 2.6 : n.mem * 1.2)).lerp(fade, n.dim * 0.6); return; }
        if (u.base) { m.material.color.copy(u.base).lerp(col.setHex(0x9a6a66), n.bad * 0.72).lerp(fade, n.dim * 0.62); if (flatKind) m.material.color.lerp(fade, 0.35); m.material.emissive.setHex(w.state === "hot" || w.state === "slow" ? 0xd8641e : 0).multiplyScalar(w.state === "hot" ? 0.22 + 0.16 * Math.sin(time * 6) : w.state === "slow" ? 0.13 + 0.09 * Math.sin(time * 2.5) : 0); }
      });
    });
  };
  const put = (el, v, dy = 0) => { tmp.copy(v).project(cam); const x = (tmp.x + 1) / 2 * W, y = (1 - tmp.y) / 2 * H + dy; el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`; return [x, y]; };
  const sizes = () => { base = foot() + 2; layer.classList.toggle("small", W < 620); nodes.forEach((n) => { n.size = [n.lab.offsetWidth, n.lab.offsetHeight, n.note.offsetWidth, n.note.offsetHeight]; }); flows.forEach((f) => { f.size = [f.lab.offsetWidth, f.lab.offsetHeight]; }); };
  // Names: first what moves and the remarks, then the names. A name that would lie on another one is left out
  let base = 54;
  const names = () => {
    const taken = [], free = (x, y, w, h) => !taken.some(([a, b, c, d]) => Math.abs(a - x) < (c + w) / 2 - 2 && b < y + h - 2 && y < b + d - 2);
    const say = (el, v, size, dy, must) => { if (!size || !size[0]) return; let [x, y] = put(el, v, dy); const half = size[0] / 2 + 4, nx = clamp(x, half, W - half); let ny = clamp(y, 34, H - size[1] - base); if (nx !== x || ny !== y) el.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px) translate(-50%, 0)`; const y0 = ny; for (let j = 0; must && j < 6 && !free(nx, ny, ...size); j++) { ny = y0 + [-1, 1, -2, 2, -3, 3][j] * (size[1] + 2); if (ny < 30) continue; el.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px) translate(-50%, 0)`; } const ok = Math.abs(nx - x) < 60 && (must || Math.abs(ny - y) < 14) && (must || free(nx, ny, ...size)); el.style.opacity = ok ? 1 : 0; if (ok) taken.push([nx, ny, ...size]); };
    flows.forEach((f) => { f.lab.style.opacity = 0; if (!f.live || !f.label) return; let d = f.whole / 2, h = 0; while (h < f.times.length - 1 && d > f.times[h]) d -= f.times[h++]; const r = [0, 0, 0]; point(f.ns[h], r, A); point(f.ns[h + 1], r, B); if (f.ns.length % 2 && f.ns.length > 2) { A.lerp(B, 0.5); } else A.lerp(B, 0.5); A.y += 0.55 + B.distanceTo(A) * 0.12; say(f.lab, A.clone(), f.size, -(f.size ? f.size[1] : 0) - 6, true); });
    const list = [...nodes.values()].filter((n) => n.root.visible).sort((a, b) => a.want.dim - b.want.dim);
    nodes.forEach((n) => { if (!n.root.visible) n.lab.style.opacity = n.note.style.opacity = 0; });
    list.forEach((n) => { if (n.note.textContent && n.want.on) say(n.note, B.set(n.x, (n.h || 1) * 1.05 + 0.15, n.z), n.size && n.size.slice(2), -(n.size ? n.size[3] : 0), true); else n.note.style.opacity = 0; });
    list.forEach((n) => { if (!n.want.on) { n.lab.style.opacity = 0; return; } const d = n.kind === "crowd" ? 0.25 + 0.29 * Math.sqrt(n.want.men) : n.kind === "plate" ? n.d / 2 : n.want.n > 1 ? 1 : n.kind === "wall" ? 0.2 : n.kind === "gate" ? 1.15 : /ledger|phone/.test(n.kind) ? 0.35 : 0.75; say(n.lab, B.set(n.x, 0, n.z + d), n.size, 3); });
  };
  let clock = 0;
  const frame = (dt, run) => {
    if (cur < 0) return false; clock += run || !still.matches ? dt : 0; if (run && !still.matches) t += dt;
    if (t > len) { t = 0; loops++; flows.forEach((f) => { f.hit = 0; }); nodes.forEach((n) => { if (n.kind === "ledger") n.lines = 0; }); }
    nodes.forEach((n) => paint(n, dt, clock)); if (still.matches) nodes.forEach((n) => { if (n.kind === "ledger") n.lines = 4; });
    links.forEach((l) => { l.on = mix(l.on, l.want * Math.min(l.a.seen, l.b.seen), 1 - Math.exp(-dt * 6)); l.m.visible = l.on > 0.03; if (!l.m.visible) return; const dx = l.b.x - l.a.x, dz = l.b.z - l.a.z; l.m.position.set((l.a.x + l.b.x) / 2, 0.135, (l.a.z + l.b.z) / 2); l.m.scale.set(Math.hypot(dx, dz), 1, 0.5 + l.on); l.m.rotation.y = -Math.atan2(dz, dx); l.m.material.color.setHex(0x7c96a6).lerp(fade, 1 - l.on * 0.85); });
    flows.forEach((f) => fly(f, t));
    const k = still.matches ? 1 : 1 - Math.exp(-dt * 3.2); now.c.lerp(goal.c, k); now.d = mix(now.d, goal.d, k); now.yaw = mix(now.yaw, turn, 0.2);
    place(now.c, now.d, now.yaw); names(); gl.render(scene, cam); return true;
  };
  const settle = () => { nodes.forEach((n) => { n.seen = n.want.on ? 1 : 0; n.x = n.want.x; n.z = n.want.z; n.count = n.want.men; n.mem = n.want.mem; }); };
  const own = () => { const r = renderer(); if (r.domElement.parentNode !== box) box.prepend(r.domElement); size(); };
  const size = () => { W = box.clientWidth; H = box.clientHeight; if (!W || gl.domElement.parentNode !== box) return; gl.setPixelRatio(Math.min(devicePixelRatio || 1, W < 620 ? 2 : 1.75)); gl.setSize(W, H, true); sizes(); aim(true); };
  return {
    show, own, size, mark: (id) => nodes.forEach((n) => n.lab.classList.toggle("now", n.id === id)), frame, turn: (x) => { turn = clamp(x, -0.6, 0.6); }, yaw: () => turn, restart: () => { t = 0; loops = 0; flows.forEach((f) => { f.hit = 0; }); }, get loops() { return loops; }, get len() { return len; }, set time(x) { t = x; }, get time() { return t; },
    colour: (c, dark) => { fade.set(c); floor.material.opacity = dark ? 0.35 : 0.16; }, mine: () => gl && gl.domElement.parentNode === box,
    // A still picture is left behind when another picture of the page takes the renderer
    snap: () => { gl.render(scene, cam); return gl.domElement.toDataURL("image/webp", 0.8); },
    free: () => { clear(); scene.traverse((o) => { if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); layer.innerHTML = ""; if (gl && gl.domElement.parentNode === box) gl.domElement.remove(); },
  };
};
