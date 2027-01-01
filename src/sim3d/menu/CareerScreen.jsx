// CareerScreen: the 3D start menu's career and roster page.
// Pick one of your saved stories on the left; on the right: the rank held at each job, what the
// next rank needs, the duties it unlocks, your qualifications, the ladder jobs you have not joined
// yet, and the AI partner roster. All numbers come from menu/careerData.js; this file is layout
// only. It is a lazy page of the start menu and shares the menu page frame (MenuPage.jsx).
import { useMemo, useState } from "react";
import MenuPage from "./MenuPage.jsx";
import { careerSlots } from "./careerData.js";
import { PARTNERS } from "../../call/partnerRoster.js";
import { STATION_PEOPLE, STATION_LORE } from "../../call/stationLore.js";

function Heading({ children }) {
  return <h2 className="text-[13px] font-semibold text-[#9C9E93] mb-2 mt-8">{children}</h2>;
}

function Need({ label, met }) {
  return (
    <li className={met ? "text-[#D4EE3C]" : "text-[#A9AB9F]"}>
      {met ? "Done: " : "To do: "}{label}
    </li>
  );
}

function JobCard({ job }) {
  return (
    <div className="px-home-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-semibold text-[#E8E6DD]">{job.name}</div>
        <div className="text-[13px] text-[#9C9E93]">{job.employer}</div>
      </div>
      {job.track ? (
        <>
          <div className="mt-2 text-[15px] text-[#D2D0C6]">
            Rank: <span className="font-semibold text-[#E8E6DD]">{job.rank}</span>
            {job.top ? <span className="text-[#D4EE3C]"> (top rank)</span> : null}
          </div>
          {job.top ? null : (
            <>
              <div className="mt-1 text-[14px] text-[#A9AB9F]">
                Next: {job.next}, {job.points} of {job.nextPoints} career points
              </div>
              <ul className="mt-2 text-[14px] list-disc pl-5">
                {job.items.map((it) => <Need key={it.key} label={it.label} met={it.met} />)}
              </ul>
              {job.eligible ? <div className="mt-2 text-[14px] text-[#D4EE3C]">Promotion is ready. Finish a shift to take it.</div> : null}
            </>
          )}
          {job.probation && (job.probation.signed.length || job.probation.blocked.length) ? (
            <div className="mt-2 text-[14px]">
              {job.probation.skills.map((s) => (
                <div key={s.id} className={s.blocked ? "text-[#E0B36A]" : "text-[#D4EE3C]"}>
                  {s.name}: {s.blocked ? "blocked until signed off" : "signed off"}
                </div>
              ))}
            </div>
          ) : null}
          {job.duties.length ? (
            <div className="mt-2 text-[14px] text-[#D2D0C6]">Duties: {job.duties.map((d) => d.name).join(", ")}</div>
          ) : null}
        </>
      ) : (
        <div className="mt-2 text-[14px] text-[#9C9E93]">No rank ladder for this job. {job.pay ? `$${job.pay} an hour.` : ""}</div>
      )}
    </div>
  );
}

function OpenCard({ job }) {
  return (
    <div className="px-home-card p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-semibold text-[#E8E6DD]">{job.name}</div>
        <div className="text-[13px] text-[#9C9E93]">{job.employer}</div>
      </div>
      <div className="mt-1 text-[13px] text-[#9C9E93]">
        ${job.pay} an hour, {job.hours} hour shifts. Ranks: {job.firstRank} to {job.topRank}.
      </div>
      {job.needs.length ? (
        <ul className="mt-2 text-[14px] list-disc pl-5">
          {job.needs.map((n) => <Need key={n.key} label={n.label} met={n.met} />)}
        </ul>
      ) : null}
      <div className={`mt-2 text-[13px] ${job.joinable ? "text-[#D4EE3C]" : "text-[#9C9E93]"}`}>
        {job.joinable ? "Ready to apply at the job board." : "Not yet."}
      </div>
    </div>
  );
}

function Roster() {
  return (
    <div className="flex flex-col gap-2">
      {PARTNERS.map((p) => (
        <div key={p.id} className="px-home-card p-3">
          <div className="font-semibold text-[#E8E6DD]">
            {p.name}{p.saved ? <span className="ml-2 text-[13px] font-normal text-[#D4EE3C]">Saved pick</span> : null}
          </div>
          <div className="mt-1 text-[14px] text-[#A9AB9F]">{p.notes.join(". ")}.</div>
        </div>
      ))}
    </div>
  );
}

export default function CareerScreen({ onBack }) {
  const { lives, chapters, early } = useMemo(() => careerSlots(), []);
  const [picked, setPicked] = useState(() => lives[0]?.id ?? null);
  const slot = lives.find((s) => s.id === picked) || lives[0] || null;
  const m = slot?.model || null;

  return (
    <MenuPage title="Career and roster" onBack={onBack}>
      {lives.length ? (
        <>
          <Heading>Your stories</Heading>
          <div className="flex flex-col gap-2">
            {lives.map((s) => (
              <button key={s.id} onClick={() => setPicked(s.id)}
                className={`px-home-card p-3 text-left hover:border-[#9C9E93] ${s.id === slot?.id ? "border-[#D4EE3C]" : ""}`}>
                <div className="font-semibold text-[#E8E6DD]">{s.name}</div>
                <div className="text-[13px] text-[#9C9E93]">{s.summary}</div>
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="text-[15px] text-[#A9AB9F]">
          No saved stories on this device yet. Start one in Story Mode: Zero-To-Hero and your ranks,
          duties and qualifications will show up here.
        </p>
      )}
      {chapters.length || early ? (
        <p className="px-tag mt-3">
          {[chapters.length ? `${chapters.length} in the opening chapters` : "", early && early !== chapters.length ? `${early} early save${early === 1 ? "" : "s"}` : ""]
            .filter(Boolean).join(", ")}. Those have no career yet.
        </p>
      ) : null}

      {m ? (
        <>
          <Heading>{m.name}</Heading>
          <div className="px-home-card p-4 text-[15px] text-[#D2D0C6]">
            <div className="font-semibold text-[#E8E6DD]">
              Day {m.player.day}, {m.player.pathShort || "no path"}
            </div>
            <div className="mt-1 text-[14px] text-[#A9AB9F]">
              ${Math.round(m.player.money)} on hand, reputation {m.player.reputation}, level {m.player.levelName}, {m.player.callsRun} calls run.
            </div>
          </div>

          <Heading>Jobs and rank</Heading>
          {m.jobs.length ? (
            <div className="flex flex-col gap-2">{m.jobs.map((j) => <JobCard key={j.id} job={j} />)}</div>
          ) : (
            <p className="text-[15px] text-[#A9AB9F]">No job right now. Apply at the job board in the city to start climbing.</p>
          )}

          <Heading>Duties unlocked</Heading>
          {m.duties.length ? (
            <div className="flex flex-col gap-2">
              {m.duties.map((d) => (
                <div key={d.id} className="px-home-card p-3">
                  <div className="font-semibold text-[#E8E6DD]">{d.name}</div>
                  <div className="text-[14px] text-[#A9AB9F]">{d.desc}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[14px] text-[#9C9E93]">
              None yet. A senior rank unlocks teaching a CPR class. The top rank, with the field training officer
              qualification, unlocks precepting a new member.
            </p>
          )}

          <Heading>Qualifications</Heading>
          {m.certs.length ? (
            <p className="text-[15px] text-[#D2D0C6]">{m.certs.map((c) => c.name).join(", ")}.</p>
          ) : (
            <p className="text-[15px] text-[#9C9E93]">No qualifications on record yet.</p>
          )}

          {m.open.length ? (
            <>
              <Heading>Ladder jobs you have not joined</Heading>
              <div className="flex flex-col gap-2">{m.open.map((j) => <OpenCard key={j.id} job={j} />)}</div>
            </>
          ) : null}

          <Heading>Ranks on each ladder</Heading>
          <div className="px-home-card p-4 flex flex-col gap-2 text-[14px]">
            {m.tracks.map((t) => (
              <div key={t.jobId}>
                <span className="font-semibold text-[#E8E6DD]">{t.name}:</span>{" "}
                <span className="text-[#A9AB9F]">{t.ranks.join(" / ")}</span>
              </div>
            ))}
          </div>
        </>
      ) : null}

      <Heading>Partner roster</Heading>
      <Roster />
      <p className="px-tag mt-3">Pick who rides with you on the start menu. Their experience, pace and how early they speak up move each call they work.</p>

      <Heading>Station people</Heading>
      <div className="flex flex-col gap-2">
        {STATION_PEOPLE.map((p) => (
          <div key={p.id} className="px-home-card p-3">
            <div className="font-semibold text-[#E8E6DD]">{p.name}</div>
            <div className="text-[13px] text-[#9C9E93]">{p.role}</div>
            <div className="mt-1 text-[14px] text-[#A9AB9F]">{p.story}</div>
          </div>
        ))}
      </div>

      <Heading>Station lore</Heading>
      <div className="flex flex-col gap-2">
        {STATION_LORE.map((l) => (
          <div key={l.id} className="px-home-card p-3">
            <div className="font-semibold text-[#E8E6DD]">{l.title}</div>
            <div className="mt-1 text-[14px] text-[#A9AB9F]">{l.text}</div>
          </div>
        ))}
      </div>
    </MenuPage>
  );
}
