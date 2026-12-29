/* Reads a drawing (mermaid) and makes a moving 3D picture of it, when it shows a system: people, servers, databases, queues.
   Decision trees and processes stay flat: there the words matter, not the movement (drawing-move.js lets a light run along their arrows).
   Result: { title, nodes, steps } as in explain/stage/<page>.json */
const K = [
  ["crowd", /\b(users?|fans?|customers?|people|persons?|visitors?|shoppers?|staff|teams?|developers?|devs?|engineers?|operators?|admins?|buyers?|sellers?|callers?|patients?|clinicians?|doctors?|nurses?|drivers?|riders?|members?|employees?|organi[sz]ers?|analysts?|reviewers?|you|humans?|on-call|attackers?|passengers?|students?|merchants?|auditors?|architects?|commanders?|approvers?|managers?|counsel|lawyers?|owners?|leads?|cto|ceo|cfo|clerks?|agents? \(people\)|learners?|fans? \w)\b/],
  ["phone", /\b(mobile|phones?|ios|android|handheld|tablet)\b/],
  ["laptop", /\b(browsers?|web ?app|spa|frontend|front end|website|web ui|ui|portal|clients?|react|angular|blazor|page|laptop|ide|vs code|visual studio|cli|terminal|static web apps?|postman|kubectl)\b/],
  ["globe", /\b(front door|cdn|dns|internet|traffic manager|cloudfront|route 53|edge)\b/],
  ["gate", /\b(gateways?|apim|api management|load balancer|prox(y|ies)|ingress|waf|firewall|router|bff|envoy|nginx|yarp|alb|middleware|guardrails?|private endpoint|private link|bastion|content safety|rate limiter|pgbouncer)\b/],
  ["cache", /\b(caches?|redis|memcached|in-memory)\b/],
  ["queue", /\b(queues?|sqs|dlq|dead.?letter|buffer|backlog|channel|waiting room|outbox)\b/],
  ["topic", /\b(topics?|event ?hubs?|event ?grid|kafka|service bus|broker|event bus|pub\/?sub|(event|commit) logs?|eventbridge|sns|exchange|streams?|rabbitmq|message bus|signalr|change feed|debezium)\b/],
  ["func", /\b(functions?|lambda|durable|logic apps?)\b/],
  ["db", /\b(db|databases?|sql|cosmos( db)?|postgres(ql)?|mysql|mongo(db)?|dynamodb|tables?|replicas?|primary|secondary|warehouse|synapse|vector (store|db|index)|index(es)?|read model|ai search|elasticsearch|stores?|shards? ?\w*|partitions? ?\w*|etcd|catalog)\b/],
  ["store", /\b(blobs?|storage|buckets?|s3|files?|disks?|lake|adls|onelake|archive|registry|acr|repo(sitory)?|git ?hub|git|bronze|silver|gold|parquet|documents?|docs|pdfs?|images?|backups?|volumes?|artifacts?|azure repos)\b/],
  ["ai", /\b(llms?|models?|gpt\S*|claude|openai|foundry|embeddings?|ai|agents?|copilot|reranker|bot|classifier)\b/],
  ["safe", /\b(key ?vault|vault|secrets?|entra( id)?|identity|idp|auth\w*|token service|hsm|kms|oauth|oidc|active directory|credential\w*|azure policy)\b/],
  ["screen", /\b(monitor\w*|dashboards?|grafana|prometheus|app(lication)? insights|log analytics|sentinel|metrics?|alerts?|logs?|traces?|telemetry|otel|collector|power bi|reports?|defender( for cloud)?|jaeger|action group)\b/],
  ["bank", /\b(bank|payments? (partner|provider|processor)|psp|stripe|card (payment )?(partner|network|processor)|paygate|acquirer|issuer)\b/],
  ["service", /\b(services?|apis?|workers?|servers?|vms?|virtual machines?|pods?|nodes?|containers?( apps?)?|app service|aks|apps?|application|backend|orchestrator|scheduler|controller|systems?|engine|processors?|handlers?|consumers?|producers?|senders?|publishers?|subscribers?|jobs?|pipelines?|instances?|clusters?|sidecar|runner|erp|crm|sap|module|kubelet|kube-\w+|monolith|databricks|data factory|azure devops|resource manager|secrets manager|session manager|lock manager|transaction manager|relay|saga|ingestion|adapter|parser|thread( pool)?|process|kernel|runtime|compiler|\w+-(api|worker|svc|service|relay|job|seq))\b/],
].map(([k, r]) => [k, new RegExp(r.source, "gi")]);
// The last system word says what it is: "Orders database", "Redis cache in front of SQL"
export const kindOf = (label) => {
  const first = label.split("\n")[0].replace(/\b(for|in front of|with|by|from|of|to|in|on) .*$/i, "") || label; if (first.split(/\s+/).length > 7) return null;
  const box = /\b(cosmos|blob|storage|lake)\b.*\bcontainer$/i.exec(first); if (box) return /cosmos/i.test(box[1]) ? "db" : "store";      // here a container holds data, it is not a program
  let best = null; K.forEach(([k, r]) => { for (const m of first.matchAll(r)) { const at = m.index + m[0].length; if (!best || at > best.at || (at === best.at && m[0].length > best.len)) best = { k, at, len: m[0].length }; } });
  return best && best.k;
};
const SYSTEM = (kinds) => { const n = kinds.length, known = kinds.filter((k) => k && k !== "choice"); return n >= 3 && n <= 13 && known.length / n >= 0.55 && kinds.filter((k) => k === "choice").length <= 1 && new Set(known).size >= 2; };
// An answer like 429 or 503, not an amount ("reads 500.00") or a count ("up to 500 rows")
const CODE = /(?<![\d.,$£€#-]|\b(?:to|of|from|by|about|every|top|take|first|limit|versions?|quantity|qty|LastQty|CumQty|filled_qty|fill|build|cap|prefetch|buy|plus|STREAM|=) ?|= )\b(?:40[0-9]|41[0-3]|42[2-9]|50[0-4])\b(?![.,:-]?\d|\.json|\s?(?:%|of\b|at \d|is\b|new\b|[a-z]+s\b(?<!\btimes|\bfails|\berrors|\bresponses)|ms|rps|tps|gb|mb|kb|ru|k\b))/i;
const flowOf = (text, dashed, bad) => (bad || CODE.test(text) || /\b(fail\w*|error|refus\w*|reject\w*|denied|timeout|times? out|lost|drops?|crash\w*|too late|blocked)\b/i.test(text) ? "err" : /\b(event|publish\w*|messages?|enqueue\w*|notif\w*|emit\w*|subscribe\w*|stream\w*|\w+(Placed|Created|Paid|Changed|Updated))\b/i.test(text) ? "evt" : /\b(file|pdf|image|blob|upload\w*|download\w*|backup|document)\b/i.test(text) ? "file" : dashed || /^\W*(200|201|202|204|ok|response|result|rows?|answer|returns?|reply|ack)\b/i.test(text) ? "res" : "req");
const short = (t, n = 34) => { const s = t.replace(/\s+/g, " ").trim(); return s.length <= n ? s : s.slice(0, s.lastIndexOf(" ", n) > n / 2 ? s.lastIndexOf(" ", n) : n).replace(/[,;:(]$/, "") + "…"; };
const sizeOf = (kind) => (kind === "crowd" ? { n: 4 } : null);
const name = (label) => { const l = label.split("\n").map((x) => x.trim()).filter(Boolean); return [l[0] || "", l.slice(1).join(" ")]; };
const cap = (t) => { const s = t.replace(/\s+/g, " ").trim(); return s && s[0].toUpperCase() + s.slice(1); };

/* ---------- Where things stand ---------- */
// The stage is wide and low. A picture that goes down the page lies down here: what was below stands to the right
const spread = (list, aspect = 2.2) => {
  const near = (a, b, u, v, tol) => { let m = Infinity; list.forEach((p, i) => list.slice(i + 1).forEach((q) => { const d = Math.abs(p[u] - q[u]); if (Math.abs(p[v] - q[v]) < tol && d > 1) m = Math.min(m, d); })); return m; };
  const wide = (k) => Math.max(...list.map((p) => p[k])) - Math.min(...list.map((p) => p[k]));
  const scale = (u, v, want, most) => { const m = near(0, 0, u, v, 45); return Math.min(Math.max(m < Infinity ? want / m : 0.014, 0.011), 0.045, Math.max(0.011, most / (wide(u) || 1))); };
  let sx = scale("px", "py", 2.7, 19), sy = scale("py", "px", 2.3, 11), W = wide("px") * sx, D = wide("py") * sy, turn = D * 0.75 > W * 1.1 && D > 5;
  if (turn) { sy = scale("py", "px", 2.7, 19); sx = scale("px", "py", 2.3, 11); }
  const cx = (Math.max(...list.map((p) => p.px)) + Math.min(...list.map((p) => p.px))) / 2, cy = (Math.max(...list.map((p) => p.py)) + Math.min(...list.map((p) => p.py))) / 2;
  const at = (x, y) => (turn ? [(y - cy) * sy, (x - cx) * sx] : [(x - cx) * sx, (y - cy) * sy]);
  list.forEach((p) => { [p.x, p.z] = at(p.px, p.py); });
  // Two things on one place: move the second one a little
  for (let r = 0; r < 30; r++) { let moved = false; list.forEach((p, i) => list.slice(i + 1).forEach((q) => { const dx = q.x - p.x, dz = q.z - p.z; if (Math.abs(dx) < 2.25 && Math.abs(dz) < 2.35) { moved = true; if (Math.abs(dx) / 2.25 > Math.abs(dz) / 2.35) { const m = (2.3 - Math.abs(dx)) / 2 * (dx < 0 ? -1 : 1); p.x -= m; q.x += m; } else { const m = (2.4 - Math.abs(dz)) / 2 * (dz < 0 ? -1 : 1); p.z -= m; q.z += m; } } })); if (!moved) break; }
  return { at, turn, sx: turn ? sy : sx, sz: turn ? sx : sy };
};
const round = (x) => Math.round(x * 100) / 100;

/* ---------- Flowchart: read from the finished drawing, so that everything stands where the drawing has it ---------- */
const text = (el) => { const c = el.cloneNode(true); c.querySelectorAll("br, p + p").forEach((b) => b.before("\n")); c.querySelectorAll("img").forEach((i) => i.remove()); return c.textContent.replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").trim(); };
const labelNode = (g) => g.querySelector(".nodeLabel") || g.querySelector(".label") || g;
export const fromFlow = (svg) => {
  const box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, k = vb.width / (box.width || 1); if (!box.width) return null;
  const mid = (g) => { const r = (g.querySelector(".label-container, rect, polygon, circle, path") || g).getBoundingClientRect(); return [(r.left + r.width / 2 - box.left) * k, (r.top + r.height / 2 - box.top) * k, r.width * k, r.height * k]; };
  const list = [...svg.querySelectorAll(".node")].map((g) => {
    const label = text(labelNode(g)), [px, py, w, h] = mid(g), poly = g.querySelector(":scope > polygon.label-container"), icon = g.querySelector("img");
    const kind = poly && poly.points.length === 4 && Math.abs(w - h) < 3 ? "choice" : g.querySelector(":scope > path.label-container, :scope > path[d*='a']") ? "db" : kindOf(label);
    return { id: (g.dataset.id || g.id.replace(/^flowchart-|-\d+$/g, "")), g, label, px, py, w, h, kind, icon: icon && icon.getAttribute("src") };
  });
  if (!SYSTEM(list.map((n) => n.kind))) return null;
  list.forEach((n) => { n.kind = n.kind || (n.label.split("\n")[0].split(" ").length > 4 ? "card" : "service"); });
  const by = new Map(list.map((n) => [n.id, n])), { at, turn, sx, sz } = spread(list), nodes = {}, set = {};
  // Frames around a group: only the innermost ones, and only when they really hold something
  [...svg.querySelectorAll(".cluster")].slice(0, 6).forEach((c, j) => {
    const r = c.querySelector("rect"); if (!r) return; const b = r.getBoundingClientRect(), l = (b.left - box.left) * k, t = (b.top - box.top) * k, w = b.width * k, h = b.height * k, inside = list.filter((n) => n.px > l && n.px < l + w && n.py > t && n.py < t + h);
    if (!inside.length || inside.length === list.length) return;
    const X = inside.map((n) => n.x), Z = inside.map((n) => n.z), x0 = Math.min(...X) - 1.05, x1 = Math.max(...X) + 1.05, z0 = Math.min(...Z) - 0.85, z1 = Math.max(...Z) + 1.15;
    if (list.some((n) => !inside.includes(n) && n.x > x0 && n.x < x1 && n.z > z0 && n.z < z1)) return;
    nodes["frame" + j] = ["plate", round((x0 + x1) / 2), round((z0 + z1) / 2), text(c.querySelector(".cluster-label") || c).replace(/\n/g, " "), "", round(x1 - x0), round(z1 - z0)];
  });
  list.forEach((n, j) => { n.key = "n" + j; const [a, b] = name(n.label); nodes[n.key] = [n.kind, round(n.x), round(n.z), a, b, 0, 0, n.icon]; if (sizeOf(n.kind)) set[n.key] = sizeOf(n.kind); });
  const edges = [];
  [...svg.querySelectorAll(".edgePaths")].forEach((g) => {
    const labels = g.parentNode.querySelectorAll(":scope > .edgeLabels > .edgeLabel");
    [...g.querySelectorAll(":scope > path")].forEach((p, j) => {
      const c = [...p.classList], from = by.get((c.find((x) => x.startsWith("LS-")) || "").slice(3)), to = by.get((c.find((x) => x.startsWith("LE-")) || "").slice(3)); if (!from || !to || from === to) return;
      const t = labels[j] ? text(labels[j]).replace(/\n/g, " ") : "", back = !p.getAttribute("marker-end") && p.getAttribute("marker-start");
      edges.push({ el: t ? labels[j] : null, from: back ? to : from, to: back ? from : to, text: t, kind: flowOf(t || to.label.split("\n")[0], c.includes("edge-pattern-dotted") && /^\W*(yes|ok|result|answer|reply)/i.test(t)) });
    });
  });
  if (edges.length < 2) return null;
  // The order: from where nothing leads in, then on and on. All ways out of one thing are one step, unless they are different cases
  const left = new Set(edges), start = list.filter((n) => !edges.some((e) => e.to === n)), queue = (start.length ? start : [list[0]]).slice(), done = new Set(), steps = [];
  while (queue.length || left.size) {
    const n = queue.shift() || [...left][0].from; if (done.has(n) && queue.length) continue; done.add(n);
    const out = [...left].filter((e) => e.from === n); if (!out.length) { if (!queue.length && left.size) queue.push([...left][0].from), done.delete([...left][0].from); continue; }
    out.forEach((e) => { left.delete(e); if (!done.has(e.to)) queue.push(e.to); });
    const cases = n.kind === "choice" || (out.length > 1 && out.length < 5 && out.every((e) => e.text)) ? out.map((e) => [e]) : [out];
    cases.forEach((es) => steps.push(es));
  }
  return finish(nodes, set, steps.map((es) => ({
    cap: es.length === 1 && es[0].text ? `${name(es[0].from.label)[0]} → ${name(es[0].to.label)[0]}: ${es[0].text}` : `${name(es[0].from.label)[0]} → ${es.map((e) => name(e.to.label)[0]).join(", ")}`,
    es,
  })), list, edges);
};
const run = (es) => es.map((e) => `${e.from.key}>${e.to.key}|${e.kind}|${short(e.text || "").replace(/\|/g, "/")}${e.stop ? "||stop" : ""}`);
const finish = (nodes, set, steps, list, edges) => {
  steps.slice(0, 40).forEach((st, i) => st.es.forEach((e) => { e.step = i + 1; }));
  const many = list.length > 7, all = Object.keys(nodes).join(" ");
  const S = steps.slice(0, 40).map(({ cap: c, es }) => ({ cap: cap(c), show: all, set, run: [run(es)], ...(many ? { look: [...new Set(es.flatMap((e) => [e.from.key, e.to.key]))].join(" ") } : {}) }));
  // First the whole picture: everything runs once, group by group
  const over = []; steps.slice(0, 9).forEach(({ es }) => over.push(run(es.map((e) => ({ ...e, text: "" })))));
  return { nodes, wires: true, steps: [{ cap: "The whole picture. Go through it step by step with the arrows, or press play.", show: all, set, run: over }, ...S], parts: new Map(list.map((n) => [n.g || n.id, n.key])), edges: edges.map((e) => ({ from: e.from.key, to: e.to.key, text: e.text, kind: e.kind, stop: e.stop, step: e.step, el: e.el })), names: Object.fromEntries(list.map((n) => [n.key, name(n.label)[0]])) };
};

// A remark like "crashes here" or "waits for the lock" also shows on the thing itself
const mood = (t) => (/\b(crash\w*|dies|killed|is down|goes down|out of memory|unavailable|power (cut|loss))\b/i.test(t) && !/\b(no|not|never|without|after|before|if|survives?)\b/i.test(t) ? { s: "down" } : /\b(waits?|waiting|blocked|slow|locks?|locked|queues? up|overload\w*|saturated|throttled)\b/i.test(t) && !/\b(no|not|never|without)\b/i.test(t) ? { s: "slow" } : {});
/* ---------- Sequence: who talks to whom, one message after the other. The places are worked out here ---------- */
const plain = (s) => s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/#quot;|&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/#(\d+);/g, (_, n) => String.fromCharCode(n)).trim();
export const fromSequence = (src) => {
  const list = [], by = new Map(), msgs = []; let when = [];
  const who = (id, label, actor) => { if (!by.has(id)) { const n = { id, label: plain(label || id), actor }; by.set(id, n); list.push(n); } return by.get(id); };
  src.split("\n").forEach((raw) => {
    const l = raw.replace(/%%.*$/, "").trim(); let m;
    if ((m = l.match(/^(?:create\s+)?(participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/))) return void who(m[2], m[3], m[1] === "actor");
    if ((m = l.match(/^(alt|else|opt|loop|par|and|critical|option|break|rect)\b\s*(.*)$/))) { if (/^(else|and|option)$/.test(m[1])) when.pop(); when.push(m[1] === "rect" ? "" : m[1] === "loop" ? `Again and again (${plain(m[2])})` : plain(m[2])); return; }
    if (l === "end") return void when.pop();
    if ((m = l.match(/^Note\s+(?:over|left of|right of)\s+([^:]+):\s*(.+)$/i))) { const last = msgs[msgs.length - 1], n = by.get(m[1].split(",")[0].trim()); if (last && n) last.note = [n, plain(m[2]).replace(/\n/g, " ")]; return; }
    if ((m = l.match(/^([^\s:-][^:]*?)\s*(-->>|->>|-->|->|--x|-x|--\)|-\))\s*[+-]?\s*([^\s:][^:]*?)\s*:\s*(.*)$/))) { const a = who(m[1]), b = who(m[3]); msgs.push({ from: a, to: b, text: plain(m[4]).replace(/\n/g, " "), dashed: m[2].startsWith("--"), stop: /x$/.test(m[2]), when: [...when].reverse().find(Boolean) || "" }); }
  });
  if (msgs.length < 2) return null;
  list.forEach((n) => { n.kind = n.actor ? "crowd" : kindOf(n.label); }); if (!SYSTEM(list.map((n) => n.kind))) return null;
  list.forEach((n) => { n.kind = n.kind || "service"; });
  // How far from the start: one step to the right for each new partner
  const rank = new Map([[msgs[0].from, 0]]); for (let r = 0; r < list.length; r++) msgs.forEach((m) => { if (rank.has(m.from) && !rank.has(m.to)) rank.set(m.to, rank.get(m.from) + 1); else if (rank.has(m.to) && !rank.has(m.from)) rank.set(m.from, rank.get(m.to) + 1); }); list.forEach((n) => { if (!rank.has(n)) rank.set(n, 0); });
  const cols = []; list.forEach((n) => (cols[rank.get(n)] = cols[rank.get(n)] || []).push(n));
  // A column with many: two columns, so that the picture doesn't get deep
  const real = cols.filter(Boolean).flatMap((c) => (c.length > 3 ? [c.filter((_, i) => i % 2 === 0), c.filter((_, i) => i % 2)] : [c])), dx = real.length > 5 ? 2.8 : real.length > 3 ? 3.4 : 4.4;
  real.forEach((c, i) => c.forEach((n, j) => { n.x = (i - (real.length - 1) / 2) * dx; n.z = (j - (c.length - 1) / 2) * 2.75 + (real.length > 2 && c.length === 1 ? (i % 2 ? 0.55 : -0.55) : 0); }));
  const nodes = {}, set = {}; list.forEach((n, j) => { n.key = "n" + j; const [a, b] = name(n.label); nodes[n.key] = [n.kind, round(n.x), round(n.z), a, b]; if (sizeOf(n.kind)) set[n.key] = { n: n.actor ? 1 : 3 }; });
  const edges = msgs.map((m) => ({ ...m, kind: flowOf(m.text, m.dashed, m.stop) })), out = finish(nodes, set, edges.filter((e) => e.from !== e.to).map((e) => ({ cap: "", es: [e] })), list, edges.filter((e) => e.from !== e.to));
  // A message to itself is work that is done there: a remark over that thing
  out.steps = [out.steps[0], ...edges.slice(0, 40).map((e) => {
    const s = { ...set }, base = out.steps[0], c = `${e.when ? e.when + ": " : ""}${name(e.from.label)[0]}${e.from === e.to ? ": " : ` → ${name(e.to.label)[0]}: `}${e.text}`;
    const say = (n, t) => { s[n.key] = { ...s[n.key], note: short(t, 40), ...(n.kind !== "crowd" && mood(t)) }; };
    if (e.from === e.to) say(e.from, e.text); if (e.note) say(e.note[0], e.note[1]);
    return { cap: cap(c), show: base.show, set: s, run: e.from === e.to ? [] : [run([e])], look: e.from === e.to ? e.from.key : list.length > 5 ? `${e.from.key} ${e.to.key}` : undefined };
  })];
  out.edges = edges.map((e, i) => ({ from: e.from.key, to: e.to.key, text: e.text, step: Math.min(i, 39) + 1, el: i })); return out;
};
