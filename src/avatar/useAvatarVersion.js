// Re-render a component when an engine avatar render finishes (avatarSrc returns a placeholder until then).
import { useSyncExternalStore } from "react";
import { avatarVersion, subscribeAvatars } from "./index.js";
export const useAvatarVersion = () => useSyncExternalStore(subscribeAvatars, avatarVersion, () => 0);
