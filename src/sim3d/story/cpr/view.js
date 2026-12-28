// The 3D story's view of the hands-on moments. StoryScreens provides it; the 2D game has none and
// keeps its drawing. Kept free of Babylon so the 2D screens can import it.
import { createContext } from "react";

export const CprViewContext = createContext(null);
