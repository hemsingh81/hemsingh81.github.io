/* The real screen of an Azure service, beside the section that speaks about it: picture, what to look at, source.
   The pictures and texts are those of "Why This Service?" (shots/shots.json, CC BY 4.0). The place is found here: the section that names the
   service most. js/data/shot-names.js (written by tools/build-imports.py) says which services have pictures */
import { V, esc } from "lab/core";
import { SHOTS } from "lab/shot-names";
import { openViewer } from "lab/viewer";

// Other names in a text. Without an entry: the name of the service itself
const ALSO = { AKS: "AKS|Azure Kubernetes Service", "Storage account": "Blob Storage|[Ss]torage account", "Azure Cache for Redis": "Azure Cache for Redis|Azure Managed Redis|Redis", "Role assignment": "RBAC|role assignment", "Network security group": "NSG|[Nn]etwork security group", "Private endpoint": "[Pp]rivate [Ee]ndpoint|Private Link", "Managed identity": "[Mm]anaged identit(?:y|ies)", "App registration": "[Aa]pp registration", "Web Application Firewall": "WAF|Web Application Firewall", "Azure OpenAI": "Azure OpenAI", "Azure AI Foundry": "Foundry", "Azure DevOps Pipelines": "Azure Pipelines|Azure DevOps", "Private DNS zone": "[Pp]rivate DNS", "SignalR Service": "SignalR", "Cost Management": "Cost Management|[Cc]ost analysis|[Bb]udget alerts?", "Action groups": "[Aa]ction groups?", "Deployment slots": "[Dd]eployment slots?", "Workload identity": "[Ww]orkload [Ii]dentity [Ff]ederation|[Ff]ederated credentials?", "Microsoft Fabric": "(?<!Service )Fabric|OneLake", "Microsoft Sentinel": "Sentinel", "Resource Graph Explorer": "Resource Graph", "Query Performance Insight": "Query Store|Query Performance Insight", PostgreSQL: "PostgreSQL|Postgres", "Virtual Machine Scale Sets": "[Ss]cale [Ss]ets?|VMSS", "Azure Load Testing": "Azure Load Testing", "Conditional Access": "Conditional Access", "Azure Functions": "Azure Functions|Durable Functions|[Ff]unction app", "Azure SQL": "Azure SQL", "Azure dashboard": "Azure dashboard", "Virtual Machine": "[Vv]irtual [Mm]achines?|VMs?", "Virtual Network": "Virtual [Nn]etwork|VNets?", "Privileged Identity Management": "PIM|Privileged Identity Management", "Container Registry": "ACR|Container Registry" };
const MOST = 5; let all = null;
const texts = () => (all = all || fetch(`shots/shots.json?v=${V}`).then((r) => r.json()).catch(() => { all = null; return []; }));
// Begin with the screen that fits the words of this section best
const best = (l, text, slug) => { const n = [...slug].reduce((a, c) => a + c.charCodeAt(0), 0) % l.length, rate = (s) => [s.shows, ...s.look].join(" ").toLowerCase().match(/[a-z]{5,}/g).filter((w, i, a) => a.indexOf(w) === i && text.includes(w)).length; return l.map((s, i) => [rate(s), (i - n + l.length) % l.length, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])[0][2]; };
const fill = async (el, text, slug) => {
  const l = (await texts()).filter((s) => s.service === el.dataset.service && s.cloud === "Azure"); if (!l.length) return void el.remove(); let k = best(l, text, slug);
  const draw = () => {
    const s = l[k]; el.screen = s;
    el.innerHTML = `<button type="button" class="scr-pic" title="Enlarge"><img src="shots/${s.id}.webp" width="${s.w}" height="${s.h}" loading="lazy" alt="${esc(s.shows)}"></button><div><b>Real screen: ${esc(s.service)}</b><p>${esc(s.shows)}</p><ul>${s.look.map((x) => { const [a, ...b] = x.split(" = "); return `<li><strong>${esc(a)}</strong>${b.length ? ": " + esc(b.join(" = ")) : ""}</li>`; }).join("")}</ul><small>${l.length > 1 ? `<button type="button" class="scr-next">Next screen, ${k + 1} of ${l.length}</button>` : ""}<a href="${esc(s.page || s.from)}" target="_blank" rel="noopener">Microsoft Learn, ${esc(s.year)}, ${esc(s.licence)}</a>${+s.year < 2023 ? `<span>Today it may look a little different.</span>` : ""}</small></div>`;
    el.querySelector(".scr-pic").addEventListener("click", () => openViewer(el.querySelector("img"), s.shows)); const n = el.querySelector(".scr-next"); if (n) n.addEventListener("click", () => { k = (k + 1) % l.length; draw(); });
  };
  draw();
};
export const placeScreens = (prose, slug) => {
  if (/^(cv|why|daily)-/.test(slug) || prose.querySelector("img[src*='shots/']") || !/Azure/.test(prose.textContent)) return;
  const parts = []; [...prose.children].forEach((e) => { if (e.tagName === "H2") parts.push({ h: e, els: [] }); else if (parts.length) parts[parts.length - 1].els.push(e); });
  const names = Object.keys(SHOTS).map((n) => [n, new RegExp(`(?<![\\w-])(?:${ALSO[n] || n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![\\w-])`, "g")]), found = [];
  parts.forEach((p, j) => {
    if (/^(sources|references|learning objectives|check yourself|key takeaways|in short|further reading)/i.test(p.h.textContent)) return; const text = p.els.filter((e) => !e.matches("pre, .figure, details")).map((e) => e.textContent).join("\n");
    names.forEach(([n, re]) => { const k = (text.match(re) || []).length + 4 * (p.h.textContent.match(re) || []).length; if (k >= 4) found.push({ n, re, p, j, k }); });
  });
  const used = new Set(), full = new Set(); let count = 0;
  found.sort((a, b) => b.k - a.k).forEach((f) => {
    if (count >= MOST || used.has(f.n) || full.has(f.j)) return;
    const at = f.p.els.find((e) => { f.re.lastIndex = 0; return e.matches("p, ul, ol, table") && !e.nextElementSibling?.matches(".figure, .cw") && f.re.test(e.textContent); }); if (!at) return;
    used.add(f.n); full.add(f.j); count++; const el = document.createElement("aside"); el.className = "scr"; el.dataset.service = f.n; el.setAttribute("aria-label", `Real screen of ${f.n}`); at.after(el); fill(el, f.p.els.map((e) => e.textContent).join(" ").toLowerCase(), slug);
  });
};
