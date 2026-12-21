import { useState } from "react";
import { C, MONO } from "../theme.js";
import AnatomyFigure from "./AnatomyFigure.jsx";

const REGIONS = ["head", "neck", "torso", "abdo", "armR", "armL", "legR", "legL"];

export default function BodyMap({ active, touched, onPick, ivSites, woundColors }) {
  const [view, setView] = useState("front");
  const tints = Object.fromEntries(
    REGIONS.flatMap((region) => {
      const color = woundColors?.[region];
      if (color === "red") return [[region, "severe"]];
      if (color === "yellow") return [[region, "injured"]];
      return [];
    }),
  );
  const treatedRegions = REGIONS.filter((region) => touched?.(region));

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
      <AnatomyFigure
        view={view}
        active={active}
        onPick={onPick}
        tints={tints}
        ivSites={ivSites}
        treatedRegions={treatedRegions}
        height={430}
      />
      <button
        type="button"
        onClick={() => setView((current) => current === "front" ? "back" : "front")}
        aria-label={`Switch to ${view === "front" ? "back" : "front"} view`}
        style={{
          marginTop: 4,
          padding: "4px 8px",
          color: C.dim,
          background: C.panelHi,
          border: `1px solid ${C.line}`,
          borderRadius: 4,
          fontFamily: MONO,
          fontSize: 10,
          cursor: "pointer",
        }}
      >
        {`Flip to ${view === "front" ? "Back" : "Front"}`}
      </button>
    </div>
  );
}
