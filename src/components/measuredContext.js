import { createContext } from "react";

// {vitals: g.vitals, t: g.t}, provided by App.jsx around the call screen so the
// minigames can show what was measured without a prop through every component.
export const MeasuredContext = createContext(null);
