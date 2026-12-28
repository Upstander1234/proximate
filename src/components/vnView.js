// How a host draws the campaign's visual-novel screens. The 3D story (sim3d/story/StoryScreens.jsx)
// provides { View, store }: View replaces the painted backdrop with the place's 3D room, and the store
// collects who is in the scene so they can stand in it. The 2D game provides nothing and is unchanged.
// Kept free of Babylon so VNShell can import it.
import { createContext } from "react";

export const VnViewContext = createContext(null);
