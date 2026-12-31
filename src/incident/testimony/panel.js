// panel.js: the "What people said" workstation panel for a call (W237), drawn in the shared
// overlay look (sim3d/ui/look.js). It shows who told what and when, the differences between a
// person's tellings (same, new, changed, left out, swapped order), a plain summary a responder can
// read on scene, and a button to ask a person who is there to tell it again. A refusal stays
// visible as a plain message and changes nothing.
//
// Pure DOM, no Babylon, so src/scripts/verifyTestimonyPanel.mjs can drive it under node with a
// small fake document, the same way verifyFluidsPanel drives the fluid panel.
import { ensureLook, FONT, INK } from "../../sim3d/ui/look.js";
import { clockText, summaryLines } from "./story.js";

const ORDINAL = ["First", "Second", "Third", "Fourth", "Fifth"];

export function createTestimonyPanel({ testimony, mount = document.body, signal, present = () => true, step = () => "scene", onClose = () => {} }) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.testimonyPanel = "";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;width:min(640px,94vw);max-height:88vh;overflow:auto;box-sizing:border-box";
  scrim.append(panel);
  mount.append(scrim);
  let open = false;
  let lastMessage = "";

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  function line(text, { cls = "", data = null, style = "" } = {}) {
    const n = el("div", cls, text);
    if (data) for (const [k, v] of Object.entries(data)) n.dataset[k] = v;
    n.style.cssText = style || `font:500 12.5px ${FONT.mono};color:${INK.dim};padding:2px 0`;
    return n;
  }
  function sectionHead(text) {
    const n = el("div", "px-label", text);
    n.style.cssText = "margin:14px 0 4px";
    return n;
  }
  function draw() {
    panel.replaceChildren(el("div", "px-head", "What people said"));
    const intro = el("div", null, "Who told what, when, and what changed when they told it again. A changed story is written down as a note only; it does not change the patient.");
    intro.style.cssText = `margin:8px 0 12px;color:${INK.dim}`;
    panel.append(intro);

    const people = testimony.persons();
    if (!people.length) panel.append(line("No one has told their story yet."));
    for (const p of people) {
      const block = el("div");
      block.dataset.testimonyPerson = p.id;
      block.style.cssText = `margin:12px 0 0;padding:10px 0 0;border-top:1px solid ${INK.rule}`;
      const who = el("div", "px-label", `${p.label} (${p.role})`);
      who.style.margin = "0 0 4px";
      block.append(who);

      const tellings = testimony.tellingsFor(p.id);
      if (!tellings.length) block.append(line("No account yet."));
      tellings.forEach((t, i) => {
        const heading = `${ORDINAL[i] ?? `${i + 1}th`} telling, ${clockText(t.at)} by ${p.label}`;
        block.append(line(heading, { data: { testimonyTelling: t.id }, style: `font:600 13px ${FONT.mono};color:${INK.text};padding:4px 0 2px` }));
        for (const d of t.details) {
          block.append(line(`- ${d.text}`, { data: { testimonyDetail: d.key }, style: `padding:1px 0 1px 8px` }));
        }
        const c = testimony.comparisonFor(t.id);
        if (c) {
          const label = `${ORDINAL[i] ?? `${i + 1}th`} telling compared with the one before`;
          block.append(sectionHead(label));
          if (!c.changedAny) block.append(line("No differences.", { data: { testimonyDiff: "none" } }));
          for (const row of summaryLines(c)) {
            const kind = /^Same:/.test(row) ? "same" : /^New:/.test(row) ? "new" : /^Changed:/.test(row) ? "changed"
              : /^Left out:/.test(row) ? "dropped" : "order";
            block.append(line(row, { data: { testimonyDiff: kind }, style: `padding:2px 0;color:${INK.text}` }));
          }
          block.append(line(`Summary: ${c.summary}`, { data: { testimonySummary: "" }, style: `padding:3px 0;color:${INK.text}` }));
          block.append(line(`Recorded note: ${c.trustNote}`, { data: { testimonyNote: "" }, style: "padding:2px 0" }));
        }
      });

      const isPresent = !!present(p.id);
      const can = testimony.canAskAgain(p.id, { present: isPresent, step: step() });
      const label = can.ok ? `Ask ${p.label} to tell it again` : `Ask ${p.label} to tell it again (${can.why})`;
      const ask = el("button", "px-btn", label);
      ask.type = "button";
      ask.dataset.testimonyAsk = p.id;
      if (!can.ok) ask.disabled = true;
      ask.style.marginTop = "8px";
      ask.onclick = () => {
        if (!can.ok) return;
        const r = testimony.askAgain(p.id, { present: present(p.id), step: step() });
        lastMessage = r.ok ? r.summary : r.why;
        draw();
      };
      block.append(ask);
      panel.append(block);
    }

    if (lastMessage) panel.append(line(lastMessage, { data: { testimonyMessage: "" }, style: `margin-top:10px;color:${INK.text}` }));

    const done = el("button", "px-btn px-go", "Done");
    done.type = "button";
    done.dataset.testimonyDone = "";
    done.style.cssText = "margin-top:14px;justify-content:center";
    done.onclick = close;
    panel.append(done);
  }
  function close() {
    if (!open) return;
    open = false; scrim.style.display = "none"; onClose();
  }
  addEventListener("keydown", (e) => {
    if (open && e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }, { capture: true, signal });

  return {
    get open() { return open; },
    show() {
      open = true; lastMessage = "";
      draw();
      scrim.style.display = "flex";
      if (document.pointerLockElement) document.exitPointerLock();
    },
    close,
    refresh() { if (open) draw(); },
    dispose() { open = false; scrim.remove(); },
  };
}
