// ScopeEditor3d: the 2D scope editor, opened from the 3D start menu's settings.
// It reuses the 2D editor's own options and wording (components/ScopeEditor.jsx) so the two
// screens stay the same, and saves its choices for 3D calls under one setting.
import { useEffect, useState } from "react";
import MenuPage from "./MenuPage.jsx";
import ScopeEditor from "../../components/ScopeEditor.jsx";
import { readSetup } from "../shift/shiftSetup.js";
import { readScopeChoice, writeScopeChoice } from "../scope/scopeChoice.js";

export default function ScopeEditor3d({ onBack }) {
  const [g, setG] = useState(() => {
    const choice = readScopeChoice();
    return { level: readSetup().level, scopeProfile: choice.profile, scopeOff: choice.off, scopeOverride: choice.override };
  });

  useEffect(() => {
    writeScopeChoice({ profile: g.scopeProfile, off: g.scopeOff, override: g.scopeOverride });
  }, [g.scopeProfile, g.scopeOff, g.scopeOverride]);

  return (
    <MenuPage title="Scope editor" onBack={onBack}>
      <p className="text-[15px] leading-relaxed text-[#A9AB9F]">
        Choose the scope of practice a 3D call uses. Turn an item off and a 3D call will never show it;
        override an item above your certification to keep it in your kit. Changes save to this browser
        and apply to the next 3D call.
      </p>
      <div className="px-home-card p-5 mt-4">
        <ScopeEditor g={g} setG={setG} locked={false} />
      </div>
    </MenuPage>
  );
}
