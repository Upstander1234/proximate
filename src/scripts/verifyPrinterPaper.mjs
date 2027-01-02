// verifyPrinterPaper.mjs: printer paper counting, low warning, empty refusal and restock.
import { createPrinterPaper, PAPER_CAPACITY, PAPER_START, PAPER_LOW, PAPER_RESTOCK, EMPTY_REASON } from "../sim3d/equipment/printerPaper.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? "  " + detail : ""}`); };

{
  const paper = createPrinterPaper();
  check("a new roll starts with the standard count", PAPER_START > PAPER_LOW && PAPER_CAPACITY >= PAPER_START && paper.sheets === PAPER_START && paper.canPrint());
  check("the full roll is not low", !paper.low && !paper.empty && paper.status().low === false);
  const first = paper.print();
  check("each printed tracing uses one sheet", first.ok && first.sheets === PAPER_START - 1 && paper.sheets === PAPER_START - 1 && !first.warning);
}

{
  const paper = createPrinterPaper({ sheets: PAPER_LOW });
  check("at the low threshold the roll warns before it empties", paper.low && !paper.empty && /low/i.test(paper.status().text));
  const r = paper.print();
  check("printing into the low range returns a warning", r.ok && r.sheets === PAPER_LOW - 1 && r.low && /low/i.test(r.warning ?? ""));
}

{
  const paper = createPrinterPaper({ sheets: 1 });
  const last = paper.print();
  check("the last sheet prints and leaves the roll empty", last.ok && last.sheets === 0 && last.empty && paper.empty && !paper.canPrint());
  const refused = paper.print();
  check("an empty roll prints nothing", !refused.ok && refused.sheets === 0 && refused.empty && refused.reason === EMPTY_REASON && !paper.canPrint());
  const again = paper.use();
  check("the empty roll stays empty until restocked", !again.ok && paper.sheets === 0);
  const restocked = paper.restock();
  check("restocking from the supply room refills the roll", restocked.sheets === PAPER_RESTOCK && restocked.sheets === PAPER_CAPACITY && paper.canPrint() && !paper.empty);
  const printed = paper.print();
  check("printing works again after restocking", printed.ok && printed.sheets === PAPER_RESTOCK - 1);
}

{
  const paper = createPrinterPaper({ sheets: 2 });
  const partial = paper.restock(3);
  check("a partial restock adds the sheets given", partial.sheets === 5 && paper.sheets === 5);
  const capped = paper.restock(999);
  check("restocking never exceeds roll capacity", capped.sheets === PAPER_CAPACITY && capped.low === false);
  check("no em dashes in the empty reason", !EMPTY_REASON.includes("\u2014"));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
