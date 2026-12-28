// PartnerPick: who is in the other seat for this shift (call/partnerRoster.js).
import { useState } from "react";
import { PARTNERS, partnerNotes, savedPartnerId, savePartnerId } from "../../call/partnerRoster.js";

export default function PartnerPick() {
  const [picked, setPicked] = useState(savedPartnerId);
  return (
    <fieldset className="mt-8 max-w-xl">
      <legend className="text-[13px] font-semibold text-[#9C9E93] mb-2">Your partner in Medical Education Mode</legend>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {PARTNERS.map((p) => (
          <label key={p.id} className="px-home-card p-3 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#D4EE3C]"
            style={picked === p.id ? { borderColor: "#D4EE3C" } : undefined}>
            <span className="flex items-center gap-2">
              <input type="radio" name="partner" className="accent-[#D4EE3C]" checked={picked === p.id}
                onChange={() => { setPicked(p.id); savePartnerId(p.id); }} />
              <span className="font-semibold text-[#E8E6DD]">{p.name}</span>
            </span>
            {partnerNotes(p).map((n) => <span key={n} className="block mt-1 text-[13px] text-[#A9AB9F]">{n}</span>)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
