// rideUi.js: the looks and the money format the vehicle screens share.
const DIM = "#a9bcc6";
export const styles = {
  button: { padding: "9px 14px", minHeight: 40, font: "600 14px system-ui, sans-serif", color: "#e8f2f5",
    background: "#1c2a33", border: "1px solid #3b5562", borderRadius: 8, cursor: "pointer" },
  dim: { color: DIM, fontSize: 13 },
  rule: { borderTop: "1px solid #2b3d47", paddingTop: 12, marginTop: 12 },
};

export const dollars = (n) => `$${Number.isInteger(n) ? n.toLocaleString("en-US") : n.toFixed(2)}`;
