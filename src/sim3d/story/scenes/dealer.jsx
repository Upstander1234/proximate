// dealer.jsx: the car dealer's story screen (story/keys.js "dealer:car") in 3D.
import DealerScreen from "./DealerScreen.jsx";
import { buildShowroom } from "./carShowroom.js";

// eslint-disable-next-line react-refresh/only-export-components -- scenes/index.js reads it
export const keys = ["dealer:car"];

export default function CarDealer(props) {
  return <DealerScreen {...props} kind="car" title="Northwood Motors" build={buildShowroom} />;
}
