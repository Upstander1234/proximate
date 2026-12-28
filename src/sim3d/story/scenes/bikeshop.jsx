// bikeshop.jsx: the bike shop's story screen (story/keys.js "dealer:bike") in 3D.
import DealerScreen from "./DealerScreen.jsx";
import { buildBikeShop } from "./bikeShop.js";

// eslint-disable-next-line react-refresh/only-export-components -- scenes/index.js reads it
export const keys = ["dealer:bike"];

export default function BikeShop(props) {
  return <DealerScreen {...props} kind="bike" title="Riverside Cycles" build={buildBikeShop} />;
}
