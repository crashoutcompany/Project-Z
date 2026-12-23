import { SetSpotlight } from "./SetSpotlight";
import { loadSpotlight } from "./load-spotlight";

/** The new-set banner atop /dex; renders nothing when there is no set to feature. */
export async function DexSpotlight() {
  const data = await loadSpotlight();
  return data ? <SetSpotlight data={data} /> : null;
}
