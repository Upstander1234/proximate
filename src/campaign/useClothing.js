// Loads the wardrobe catalog once and keeps clothing.js's item list in step with it (clothing stats count as 0 until
// it arrives). Used by LifeHub and the clothing panels.
import { useEffect } from "react";
import { useAvatarVersion } from "../avatar/useAvatarVersion.js";
import { WARDROBE, loadWardrobe } from "../avatar/sprite.js";
import { setClothingItems } from "./clothing.js";

export function useClothing() {
  const ver = useAvatarVersion();
  useEffect(() => { loadWardrobe(); }, []);
  useEffect(() => { if (WARDROBE.items.size) setClothingItems([...WARDROBE.items.values()]); }, [ver]);
  return WARDROBE.state === "done" && WARDROBE.items.size > 0;
}
