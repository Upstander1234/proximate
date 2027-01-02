// monitorLog.js: the running monitor log beside the player's notes.
//
// Only what the player could see or measure is listed: readings shown on the monitor screen after
// their sensor acquired, alarms on the screen, the ECG rhythm changing while a trace is live, and
// the monitor, shock and drug events the call already records. Nothing is read from the physiology
// except the rhythm comparison made while the ECG trace itself is live, and the device's own screen
// is what supplies every reading. Pure: no DOM, no renderer, no physiology writes.
import { clockHM } from "./callClock.js";

const DRUG_NAMES = {
  naloxone_in: "naloxone", naloxoneIN: "naloxone", naloxoneIM: "naloxone", naloxoneIV: "naloxone",
  aedShock: "AED shock", defib: "defibrillation", cardiovert: "synchronized shock",
  epiAuto: "epinephrine auto-injector", epiIM: "epinephrine", epiNeb: "epinephrine",
  nitro: "nitroglycerin", aspirin: "aspirin", oralGlucose: "oral glucose", glucagon: "glucagon",
};
const SENSORS = {
  monitor_ecg: "ECG electrodes", monitor_spo2: "SpO2 probe", monitor_nibp: "BP cuff",
  monitor_pads: "defib pads", monitor_capno: "capnography line",
};
const SHOCKS = new Set(["aedShock", "defib", "cardiovert"]);
const clean = (s) => String(s ?? "").replace(/\u2014/g, ",").replace(/₂/g, "2").replace(/\s+/g, " ").trim();
const words = (id) => String(id ?? "").replace(/_/g, " ").trim();
const amountText = (e) => {
  if (e.amount != null) return `${e.amount} mg`;
  if (e.mg != null) return `${e.mg} mg`;
  return "";
};

/** One recorded event as a log line, or "" for an event the monitor log does not show. */
export function monitorEventText(e = {}) {
  switch (e.kind) {
    case "monitor": return clean(e.text);
    case "finding":
      return e.what === "aed" ? clean(e.text) : "";
    case "attach":
    case "detach": {
      const name = SENSORS[e.id];
      if (!name) return "";
      return `${e.kind === "attach" ? "Connected" : "Disconnected"} ${name}.`;
    }
    case "procedure":
      if (e.id === "shock") return `Defibrillation ${e.energy != null ? `${e.energy} J` : ""}.`.replace(/\s+\./, ".");
      if (e.id === "pacing") return `Pacing ${e.mA != null ? `${e.mA} mA` : ""}.`.replace(/\s+\./, ".");
      return "";
    case "dose": {
      if (SHOCKS.has(e.id)) {
        const label = DRUG_NAMES[e.id] ?? words(e.id);
        if (e.id === "aedShock") return "AED shock.";
        if (e.id === "defib") return `Defibrillation${e.energy != null ? ` ${e.energy} J` : ""}.`;
        if (e.id === "cardiovert") return `Synchronized shock${e.energy != null ? ` ${e.energy} J` : ""}.`;
        return `${label}.`;
      }
      if (e.id === "tablets" || e.name) {
        const name = e.name ?? words(e.id);
        const amt = amountText(e);
        const what = [amt, name].filter(Boolean).join(" ");
        return e.held ? `Tablets, not swallowed: ${what}.` : `Gave ${what}.`;
      }
      const name = DRUG_NAMES[e.id] ?? words(e.id);
      const amt = amountText(e);
      const route = e.route ? ` ${e.route}` : "";
      return `Gave ${[amt, name].filter(Boolean).join(" ")}${route}.`;
    }
    default: return "";
  }
}

/** The monitor log lines in call order, newest last, stamped in shift time. */
export function monitorLogLines(events = [], { startHour = 14 } = {}) {
  const out = [];
  for (const e of [...(events ?? [])]) {
    if (!e || e.t == null || !Number.isFinite(Number(e.t))) continue;
    const text = monitorEventText(e);
    if (text) out.push({ t: Number(e.t), seq: out.length, text });
  }
  out.sort((a, b) => a.t - b.t || a.seq - b.seq);
  return out.map((e) => `${clockHM(startHour, e.t)} ${e.text}`);
}

/**
 * Watches the device's own frames and makes a log entry only when something visible changes:
 * a displayed reading, an alarm appearing or clearing, or the ECG rhythm while a trace is live.
 * `see(t, { frame, rhythm })` returns the new entries, already stamped with `t`.
 */
export function createMonitorLog() {
  const events = [];
  const last = { hr: null, spo2: null, pr: null, bp: null, etco2: null, rr: null, alarms: new Map(), rhythm: null };
  const labelOf = (a) => clean(a?.label ?? a?.type ?? "");
  return {
    events,
    see(t, { frame = null, rhythm = null } = {}) {
      const out = [];
      const push = (text) => { const e = { t, kind: "monitor", text }; events.push(e); out.push(e); };
      const sc = frame?.screen;
      // Screen off or dark: nothing is visible, and the next power-on starts fresh.
      if (!sc?.on) {
        Object.assign(last, { hr: null, spo2: null, pr: null, bp: null, etco2: null, rr: null, alarms: new Map(), rhythm: null });
        return out;
      }
      // Rhythm change: only when an ECG trace is actually live on the screen. The device does not
      // name the rhythm, so neither does the log.
      if (sc.ecg?.live && rhythm != null) {
        if (last.rhythm != null && rhythm !== last.rhythm) push("ECG rhythm changed.");
        last.rhythm = rhythm;
      } else last.rhythm = null;

      const hr = sc.ecg?.live ? (sc.ecg.hr ?? null) : null;
      if (hr != null && hr !== last.hr) push(`HR ${hr}${last.hr != null ? ` (was ${last.hr})` : ""}`);
      last.hr = hr ?? null;

      const spo2 = sc.spo2?.live ? (sc.spo2.spo2 ?? null) : null;
      if (spo2 != null && spo2 !== last.spo2) {
        const prev = Number(last.spo2), cur = Number(spo2);
        const down = last.spo2 != null && Number.isFinite(prev) && Number.isFinite(cur) && cur < prev;
        push(`SpO2 ${spo2}%${down ? ` (down from ${last.spo2}%)` : ""}`);
      }
      last.spo2 = spo2 ?? null;

      const pr = sc.spo2?.live ? (sc.spo2.pr ?? null) : null;
      if (pr != null && pr !== last.pr && (hr == null || pr !== hr)) push(`Pulse ${pr}`);
      last.pr = pr ?? null;

      const rd = sc.nibp?.reading ?? null;
      const bpKey = !rd ? null : rd.failed ? `fail@${rd.at}` : `${rd.sys}/${rd.dia}@${rd.at}`;
      if (bpKey && bpKey !== last.bp) {
        if (rd.failed) push("BP: cuff cycle failed.");
        else push(`BP ${rd.sys}/${rd.dia}${rd.map != null ? ` (MAP ${rd.map})` : ""}`);
      }
      last.bp = bpKey;

      const etco2 = sc.capno?.live ? (sc.capno.etco2 ?? null) : null;
      if (etco2 != null && etco2 !== last.etco2) push(`EtCO2 ${etco2}`);
      last.etco2 = etco2 ?? null;

      const rr = sc.capno?.live ? (sc.capno.rr ?? null) : null;
      if (rr != null && rr !== last.rr) push(`RR ${rr}`);
      last.rr = rr ?? null;

      const nowAlarms = new Map((frame.alarms ?? []).map((a) => [a.type ?? a.label, a]));
      for (const [type, a] of nowAlarms) if (!last.alarms.has(type)) push(`Alarm: ${labelOf(a)}`);
      for (const [type, a] of last.alarms) if (!nowAlarms.has(type)) push(`Alarm cleared: ${labelOf(a)}`);
      last.alarms = nowAlarms;
      return out;
    },
    lines: ({ startHour = 14 } = {}) => monitorLogLines(events, { startHour }),
  };
}
