// garage.jsx: the garage story screen (story/keys.js "garage") in 3D, with the same rules as the 2D
// panel (campaign/LifeHub.jsx): your vehicles, car loan, tickets, license, bus pass and permit.
// Click the car, the bike or the board. Every purchase goes through setG, which saves the story.
import { useMemo, useState } from "react";
import { VEHICLES, buyBusPass, buyCampusPermit, licenseValid, payTickets } from "../../../campaign/transport.js";
import RideScreen, { Action } from "./RideScreen.jsx";
import { dollars, styles } from "./rideUi.js";
import { useStage } from "./useStage.js";
import { buildGarage } from "./homeGarage.js";

// eslint-disable-next-line react-refresh/only-export-components -- scenes/index.js reads it
export const keys = ["garage"];

/** What the panel and the board both say, from the save. */
function paperwork(g) {
  const t = g.life?.transport || {};
  const day = g.life?.day ?? 1;
  const unpaid = (t.tickets || []).filter((ticket) => !ticket.paid);
  const valid = licenseValid(g);
  return {
    car: t.car || null, bike: t.bike || null,
    licenseOk: valid, license: valid ? "Valid" : `Suspended through day ${t.license?.suspendedUntil}`,
    busPass: (t.busPassUntil || 0) >= day ? `Bus pass: day ${t.busPassUntil}` : "No bus pass",
    permit: (t.campusPermitUntil || 0) >= day ? `Campus permit: day ${t.campusPermitUntil}` : "No campus permit",
    loan: t.carLoan ? [`${dollars(t.carLoan.balance)} left`, `${dollars(t.carLoan.weekly)} a week`] : ["None"],
    owed: unpaid.reduce((sum, ticket) => sum + ticket.amount, 0),
    tickets: unpaid.map((ticket) => `${dollars(ticket.amount)} from day ${ticket.day}`),
  };
}

export default function Garage({ g, setG, close }) {
  const money = g.money || 0;
  const [selected, setSelected] = useState(null);
  const view = useMemo(() => ({ ...paperwork(g), selected }), [g, selected]);
  const { car, bike, license, busPass, permit, loan, owed, tickets } = view;
  const { hostRef, ready, error } = useStage(buildGarage, view, setSelected);
  const need = (price) => (money < price ? `You need ${dollars(price)}` : null);
  const row = (id, label, value) => (
    <button type="button" onClick={() => setSelected(id)}
      style={{ ...styles.button, display: "flex", justifyContent: "space-between", gap: 10, width: "100%", marginBottom: 6,
        textAlign: "left", borderColor: id === selected ? "#e0a84a" : "#3b5562" }}>
      <span>{label}</span><span>{value}</span>
    </button>
  );

  return (
    <RideScreen title="Garage" cash={money} hostRef={hostRef} ready={ready} error={error} close={close}>
      <div style={styles.rule}>
        {row("car", "Car", VEHICLES[car]?.name || "None")}
        {row("bike", "Bike", VEHICLES[bike]?.name || "None")}
        {row("board", "Paperwork", tickets.length ? `${dollars(owed)} in tickets` : "No tickets")}
      </div>
      <div style={styles.rule}>
        <div>Car loan: {loan.join(", ")}</div>
        <div>Parking tickets: {tickets.length ? tickets.join(", ") : "None"}</div>
        <div>License: {license}</div>
        <div>{busPass}</div>
        <div>{permit}</div>
        <Action label="Buy bus pass for $40" reason={need(40)} onClick={() => setG((s) => buyBusPass(s))} />
        <Action label="Buy campus permit for $90" reason={need(90)} onClick={() => setG((s) => buyCampusPermit(s))} />
        <Action primary label={tickets.length ? `Pay tickets, ${dollars(owed)}` : "Pay tickets"}
          reason={tickets.length ? need(owed) : "No unpaid tickets"} onClick={() => setG((s) => payTickets(s))} />
      </div>
    </RideScreen>
  );
}
