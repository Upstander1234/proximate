// board.jsx: the job board and the course board (story/keys.js "jobs" and "courses") as a corkboard
// in 3D. Click a sheet, or step with the arrow keys or A and D. What you take goes through setG, which
// saves the story.
import { useCallback, useMemo, useState } from "react";
import { LEVEL_NAME, CERT_NAME } from "../../../campaign/life.js";
import RideScreen, { Action } from "./RideScreen.jsx";
import { styles } from "./rideUi.js";
import { useStage } from "./useStage.js";
import { boardCards } from "./boardCards.js";
import { buildBoard } from "./boardRoom.js";

// eslint-disable-next-line react-refresh/only-export-components -- scenes/index.js reads it
export const keys = ["jobs", "courses"];

const LEVELS = { layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4 };

export default function Board({ g, setG, close, sceneKey }) {
  const list = useMemo(() => boardCards(g, sceneKey), [g, sceneKey]);
  const [selected, setSelected] = useState(null);
  const step = useCallback((by) => setSelected((now) => {
    const ids = list.map((c) => c.id), i = ids.indexOf(now);
    return ids[i < 0 ? (by > 0 ? 0 : ids.length - 1) : (i + by + ids.length) % ids.length];
  }), [list]);
  const view = useMemo(() => ({ list, selected }), [list, selected]);
  const { hostRef, ready, error } = useStage(buildBoard, view, (id) => setSelected((now) => (now === id ? null : id)));
  const card = list.find((c) => c.id === selected);
  const jobs = sceneKey === "jobs";
  const held = (g.life.certs || []).map((c) => CERT_NAME[c]);

  return (
    <RideScreen title={jobs ? "Job board" : "EMS courses"} cash={g.money || 0} hostRef={hostRef} ready={ready} error={error} close={close} onStep={step}>
      <div style={{ ...styles.dim, marginTop: 8 }}>
        {jobs ? `Your level: ${LEVEL_NAME[LEVELS[g.level] ?? 0]}. Each Sunday, employers review anyone who is short of what the job needs.`
          : "Terms start on the first day of each season. First Aid runs every Saturday and is paid in cash. Fees for the other courses that you can't cover go on a student loan."}
        {!jobs && held.length ? <div style={{ marginTop: 6 }}>You hold: {held.join(", ")}.</div> : null}
      </div>
      {card ? (
        <div style={styles.rule}>
          <div style={{ fontWeight: 600 }}>{card.title}</div>
          <div style={styles.dim}>{card.from}, {card.pay}</div>
          <div style={{ marginTop: 6 }}>{card.about}</div>
          <div style={{ ...styles.dim, marginTop: 6 }}>{card.when}</div>
          {card.note ? <div style={styles.dim}>{card.note}</div> : null}
          <Action primary={!card.mine} label={card.label} reason={card.reason} onClick={() => setG(card.act)} />
        </div>
      ) : (
        <div style={{ ...styles.rule, ...styles.dim }}>Click a sheet to read it.</div>
      )}
    </RideScreen>
  );
}
