// verifyPatientEvents.mjs: src/call/patientEvents.js against a verbatim copy of the App.jsx tick code
// it replaced, over random state sequences. Node only.
import { visibleEventTick, oxygenSupplyTick } from "../call/patientEvents.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

function oldEvents(n) {
  if (!n.patient) return null;
  const wasSeizing=!!n._seizingFlag, isSeizing=!!n.patient.seizing;
  if(isSeizing&&!wasSeizing) n.eventAlertQueue=[...(n.eventAlertQueue||[]),
    {id:`seize_${Math.round(n.t)}`,text:"The patient begins seizing."}];
  else if(!isSeizing&&wasSeizing) n.eventAlertQueue=[...(n.eventAlertQueue||[]),
    {id:`seizeend_${Math.round(n.t)}`,text:"The seizure has stopped."}];
  n._seizingFlag=isSeizing;
  const wasUnresponsive=!!n._unresponsiveFlag,
    isUnresponsive=n.patient.consciousness==="unconscious"||n.patient.consciousness==="coma";
  if(isUnresponsive&&!wasUnresponsive) n.eventAlertQueue=[...(n.eventAlertQueue||[]),
    {id:`unresp_${Math.round(n.t)}`,text:"The patient stops responding."}];
  else if(!isUnresponsive&&wasUnresponsive) n.eventAlertQueue=[...(n.eventAlertQueue||[]),
    {id:`recover_${Math.round(n.t)}`,text:"The patient starts responding again."}];
  n._unresponsiveFlag=isUnresponsive;
  const drugExplained=(n.patient.sedationDepth||0)>0.25||(n.patient.neuromuscularBlock||0)>0.5;
  return { seizureStarted:isSeizing&&!wasSeizing, seizureStopped:!isSeizing&&wasSeizing,
    becameUnresponsive:isUnresponsive&&!wasUnresponsive, recovered:!isUnresponsive&&wasUnresponsive, drugExplained };
}
// The one intended difference: the old log line used an em dash, which player-facing text may not.
function oldO2(n, dt, doseActive) {
  if((n.phase==="scene"||n.phase==="transport")){
    const O2_FLOW_LPM={o2nc:4,o2nrb:15,bvm:15,vent:15,cric:15};
    const activeO2=Object.keys(O2_FLOW_LPM).filter(id=>doseActive(n,id));
    const flow=activeO2.length?Math.max(...activeO2.map(id=>O2_FLOW_LPM[id])):0;
    if(flow>0&&(n.o2Psi??2000)>200){
      n.o2Psi=Math.max(0,(n.o2Psi??2000)-(flow/0.16)*(dt/60));
      if(n.o2Psi<=200){
        n.doses=n.doses.filter(d=>!activeO2.includes(d.id));
        n.log=[...n.log,{t:n.t,kind:"crit",text:"⚠ Oxygen tank hit its reserve. Delivery has stopped. Swap the cylinder."}];
      }
    }
  }
}

let seed = 7;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const doseActive = (s, id) => s.doses.some((d) => d.id === id);
let mismatches = 0, fired = 0, emptied = 0, silent = 0;
for (let run = 0; run < 300; run++) {
  const start = { t: 0, o2Psi: pick([undefined, 300, 2000, 200]), doses: [], log: [], phase: "scene" };
  const a = structuredClone(start), b = structuredClone(start);
  for (let i = 0; i < 80; i++) {
    const patient = rnd() < 0.05 ? null : { seizing: rnd() < 0.3, consciousness: pick(["alert", "verbal", "unconscious", "coma"]), sedationDepth: pick([0, 0.3]), neuromuscularBlock: pick([0, 0.6]) };
    const phase = pick(["scene", "transport", "arrived"]);
    const doses = rnd() < 0.5 ? [{ id: pick(["o2nc", "o2nrb", "bvm", "aspirin"]) }] : [];
    for (const n of [a, b]) { n.t += 0.4; n.patient = patient; n.phase = phase; n.doses = doses.slice(); }
    const ea = oldEvents(a), eb = visibleEventTick(b);
    oldO2(a, 20, doseActive); oxygenSupplyTick(b, 20, doseActive);
    if (JSON.stringify([a, ea]) !== JSON.stringify([b, eb])) mismatches++;
  }
  fired += (b.eventAlertQueue ?? []).length;
  if (b.log.length) emptied++; else silent++;
}
check("same state and edges as the inline code, every tick", mismatches === 0, `mismatches=${mismatches}`);
check("the sequences fired events", fired > 1000, `events=${fired}`);
check("some runs emptied the tank and some did not", emptied > 20 && silent > 20, `${emptied}/${silent}`);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
