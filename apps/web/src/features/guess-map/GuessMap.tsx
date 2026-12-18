import { lazy, Suspense, useState } from "react";

import { hasGoogleMapsKey } from "~/lib/googleMaps";

import type { GuessMapProps } from "./types";
import { VectorGuessMap } from "./VectorGuessMap";

const GoogleGuessMap = lazy(() =>
  import("./GoogleGuessMap").then((module) => ({ default: module.GoogleGuessMap })),
);

const TileGuessMap = lazy(() =>
  import("./TileGuessMap").then((module) => ({ default: module.TileGuessMap })),
);

/**
 * The map a player drops a pin on.
 *
 * Three implementations behind one set of props, picked by what is configured:
 *
 *  - Google, when a Maps key is present.
 *  - OpenStreetMap tiles otherwise: a real map with roads and place names,
 *    free and keyless. This is the default, because finding yourself on a map
 *    of bare country outlines is not really the game.
 *  - The drawn vector map as the fallback while tiles load, and in their place
 *    if the tile server cannot be reached, so the game still works with no
 *    network.
 *
 * Nothing above this component needs to know which one is running.
 */
export function GuessMap(props: GuessMapProps) {
  const [tilesUnavailable, setTilesUnavailable] = useState(false);

  if (hasGoogleMapsKey()) {
    return (
      <Suspense fallback={<VectorGuessMap {...props} />}>
        <GoogleGuessMap {...props} />
      </Suspense>
    );
  }

  if (tilesUnavailable) return <VectorGuessMap {...props} />;

  return (
    <Suspense fallback={<VectorGuessMap {...props} />}>
      <TileGuessMap {...props} onTilesUnavailable={() => setTilesUnavailable(true)} />
    </Suspense>
  );
}

export type { GuessMapProps, MapConnection, MapMarker } from "./types";
