import { useState } from "react";
import { C } from "../theme.js";
import { HINTS } from "../minigameRules.js";

// Technique help, closed by default. Keyed by the hint being shown, so moving
// to a new step closes it again.
export default function HintToggle({ k }) {
  const [openKey, setOpenKey] = useState(null);
  const open = openKey === k;
  return (
    <div style={{ marginBottom: 8 }}>
      <button type="button" aria-expanded={open} onClick={() => setOpenKey(open ? null : k)}
        style={{ fontSize: 11, color: C.faint, background: "none", border: `1px solid ${C.line}`, borderRadius: 6, padding: "2px 8px", cursor: "pointer" }}>Hint</button>
      {open && <div style={{ fontSize: 11.5, color: C.faint, marginTop: 6 }}>{HINTS[k]}</div>}
    </div>
  );
}
