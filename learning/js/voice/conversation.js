/* Three people speak in a lesson: the teacher (T) reads the page, the explainer (E) makes it simple, the student (S) asks.
   Written talks come from the hidden texts ("chat:<topic>", made with the student-talk skill). A topic without one gets a
   short question of the student at a place where it always fits: before the simple version or before an example */
import { cfg } from "lab/voice-settings";

export const ROLES = { T: "Teacher", E: "Explainer", K: "Keywords", S: "Student" };
export const roleOf = (it) => (it.who ? "" : it.role || (it.ex ? "E" : "T"));
export const withStudent = () => cfg.talk !== false;

const turns = (list) => { let k = 0; return () => list[k++ % list.length]; };
const ASK = {
  simple: ["Hmm, can you say that in simpler words?", "Wait. What does that mean in real life?", "I think I understand it, but I couldn't explain it yet.", "Can we go through that once more, slowly?", "Okay, and what's the main idea here?"],
  example: ["Can you give me an example?", "What would that look like?", "I need a picture in my head for this one.", "Is there an example from daily life?"],
  more: ["Do you have one more example?", "Can we try a second one?", "And another one, please."],
  fig: ["What should I look at first in this picture?", "Okay, how do I read this diagram?", "There's a lot in this picture. Where do I start?"],
  tab: ["What should I look for in this table?", "How do I read this table?"],
};
// Places on the page that answer a question which a student would ask just there
const LABEL = [
  [/^(in plain english|the steps in plain english|in simple words)\b/i, ["And in plain words?", "Can you say that in simple words?", "How would you tell that to a friend?"]],
  [/^(the|an) everyday (analogy|example|comparison)|^everyday example|^think of it like this/i, ["Can I compare that with something from daily life?", "Do I know this from normal life?", "What's a picture for that?"]],
  [/^(where this (example )?(stops|does not fit)|limits?\b|limit check|check the limits|boundary check)/i, ["Does that always work?", "Where does this idea stop?", "Is there a limit to that?", "And when is that not true?"]],
  [/^(edge cases|special cases)/i, ["What about the unusual cases?", "And if something strange happens?", "Are there exceptions?"]],
  [/^((a )?(real-life )?worked example|a real example|real-world scenario|try this yourself)/i, ["Can we go through a real one, step by step?", "Can we try that with real numbers or a real case?"]],
  [/^((production )?war story|the trap)/i, ["Has that ever gone wrong for somebody?", "What happens if I get this wrong?"]],
  [/^red flags/i, ["What should I avoid saying?", "Which answer would worry you?"]],
  [/^what great candidates add/i, ["What would make this answer really strong?", "How can I do better than that?"]],
  [/^how to prove it/i, ["How do I know that it really works?", "And how can I prove that?"]],
  [/^how to choose|^stop and choose/i, ["How do I choose, then?"]], [/^why it works/i, ["Why does that work?"]],
];
// One lesson's student: asks once in a topic, each time in another way
export const student = () => {
  const say = Object.fromEntries(Object.entries(ASK).map(([k, l]) => [k, turns(l)])); let topic = 0, block = 0, last = -9;
  const own = LABEL.map(([re, l]) => [re, turns(l)]);
  const line = (el, kind, more) => ({ el, say: say[kind](), gap: 0.3, ex: true, top: true, brk: true, role: "S", ...more });
  return {
    // The explanation of a topic, with the student's question in it. talk(el, text, more) makes sentences
    topic(el, text, first, talk, more) {
      const lead = { el, say: first, gap: 0.3, ex: true, top: true, brk: true, ...more }, whole = () => talk(el, text, { gap: 0.9, ...more });
      if (!withStudent()) return [lead, ...whole()];
      const ps = text.split("\n"), way = topic++ % 3, at = ps.findIndex((p, k) => k && (way === 1 ? /^(for|here's an) (example|instance)/i : /^(and |now,? |here's )?(one more|another|a second)\b.*example/i).test(p));
      if (!way || at < 0) return [line(el, "simple", more), lead, ...whole()];
      return [lead, ...talk(el, ps.slice(0, at).join("\n"), { gap: 0.4, ...more }), line(el, way === 1 ? "example" : "more", more), ...talk(el, ps.slice(at).join("\n"), { gap: 0.9, ...more })];
    },
    // Before a paragraph with one of the labels above. items: what is said so far; the student needs a pause between two questions
    label(el, items) {
      const hit = withStudent() && own.find(([re]) => re.test(el.textContent.trim())); if (!hit) return;
      let far = 0; for (let k = items.length - 1; k >= 0 && far < 7 && items[k].role !== "S"; k--) far++;
      if (far < 7 || last === hit) return; last = hit;
      items.push({ el, say: hit[1](), gap: 0.3, ex: true, top: true, brk: true, role: "S", st: true });
    },
    // Before a diagram, and before every second table
    block(el, type, more) { return withStudent() && (type === "fig" || (type === "tab" && block++ % 2 === 0)) ? [line(el, type, more)] : []; },
    // A written talk: lines "S: …", "E: …", "T: …"
    chat(el, text, talk, more) {
      if (!withStudent()) return [];
      return text.split("\n").flatMap((l, k, all) => {
        const role = l[0], list = talk(el, l.slice(3), { gap: k === all.length - 1 ? 0.9 : 0.35, think: 0.5, ...more, move: false, role, st: true });
        if (list.length) list[0].brk = true;
        return list;
      });
    },
  };
};
// The first words of a lesson. before: the name of the lesson before this one
const spoken = (name) => name.replace(/ · /g, ", and ").replace(/[.:]$/, "");
export const opening = (el, st) => {
  const t = { el, gap: 0.5, top: true, brk: true }, here = `This is lesson ${st.k + 1} of ${st.n}${st.k === st.n - 1 ? ", the last one" : ""}. `;
  if (!st.k) return [];
  if (!withStudent()) return [{ ...t, say: here + `Today: ${spoken(st.name)}.` }];
  return [{ ...t, say: here }, { ...t, say: `Last time we had: ${spoken(st.before)}. What comes now?`, ex: true, role: "S", st: true }];          // the first heading of the lesson is the answer
};
