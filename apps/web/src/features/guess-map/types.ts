import type { BoundingBox, LatLng } from "@meridian/shared";

/** A pin drawn on the guess map. */
export interface MapMarker {
  readonly position: LatLng;
  readonly kind: "guess" | "answer" | "other";
  /** Shown beside the pin; used for other players' guesses. */
  readonly label?: string;
  /** Glyph index for a player mark, when `kind` is `other`. */
  readonly mark?: number;
  /** Draws this marker in brass, for the local player among many. */
  readonly self?: boolean;
}

/** A great circle drawn between a guess and its answer. */
export interface MapConnection {
  readonly from: LatLng;
  readonly to: LatLng;
  readonly self?: boolean;
}

export interface GuessMapProps {
  /** Called whenever the player moves their pin. */
  onPick?: (position: LatLng) => void;
  markers?: readonly MapMarker[];
  connections?: readonly MapConnection[];
  /** Frames the view on these bounds. Changing the value re-frames the map. */
  fitBounds?: BoundingBox | null;
  /** Blocks picking, for result and spectator views. */
  readonly?: boolean;
  className?: string;
}
