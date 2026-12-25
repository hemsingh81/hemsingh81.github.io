/* "See it move" in a mock interview or a lab: the drawing of a chapter that shows the same idea, as a moving picture.
   Which one: mock/pictures.json and labs/pictures.json (tools/build-pictures.py). Loaded and drawn only when you open it */
import { esc, bySlug } from "lab/core";
import { withAzureIcons } from "lab/azure-icons";
import { diagramColours } from "lab/callouts";
import { figure, openViewer } from "lab/viewer";
import { autoStage } from "lab/stage";

const lists = {};
const pictureOf = async (kind, id, q) => { const l = await (lists[kind] = lists[kind] || fetch(`${kind}/pictures.json`, { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}))); return q ? (l[id] || {})[q] : l[id]; };
export const seeIt = async (before, kind, id, q) => {
  const at = await pictureOf(kind, id, q), x = at && bySlug.get(at[0]); if (!x || !before.isConnected) return;
  const box = document.createElement("details"); box.className = "mi-good see-it"; box.innerHTML = `<summary>See the idea move</summary><div class="prose"></div><p class="px-count">From the chapter <a href="#${x.slug}">${esc(x.title)}</a></p>`; before.before(box);
  box.addEventListener("toggle", async () => {
    const prose = box.querySelector(".prose"); if (!box.open || prose.firstChild) return; prose.innerHTML = `<p class="note-loading">Drawing…</p>`;
    try {
      const src = await (await fetch(`notes/${x.md}.md`)).text(), all = [...src.matchAll(/^```mermaid[^\n]*\n([\s\S]*?)^```/gm)], m = all[at[1]], h = (src.slice(0, m.index).match(/^#{2,3} .*$/gm) || [""]).pop().replace(/^#+ /, "");
      const { default: mermaid } = await import("https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.esm.min.mjs");
      const div = document.createElement("div"); div.className = "mermaid"; div.dataset.src = div.textContent = withAzureIcons(m[1]);
      const fig = figure(h, () => openViewer(div.querySelector("svg"), h)); fig.dataset.name = h; fig.append(div); prose.replaceChildren(fig);
      mermaid.initialize({ startOnLoad: false, theme: "base", securityLevel: "strict", themeVariables: diagramColours(document.documentElement.dataset.theme === "light"), flowchart: { useMaxWidth: true, padding: 12 } });
      await mermaid.run({ nodes: [div] }); await autoStage(fig, div); if (fig.stage) fig.stage.press("play");
    } catch (e) { prose.innerHTML = `<p>The picture couldn't be loaded.</p>`; }
  });
};
