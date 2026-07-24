import {
  destination,
  guessCountryCode,
  haversineDistanceKm,
  initialBearingDeg,
  resolveCountryName,
  type GameLocation,
  type LatLng,
  type LocationCandidate,
  type MovementRules,
} from "@meridian/shared";

import { getMapillaryToken, hasMapillaryToken } from "~/lib/credentials";

import { createSphereViewer } from "../sphere/SphereViewer";
import type { MoveOption, MovementController, PanoramaHandle, PanoramaProvider, StepResult } from "../types";

export { hasMapillaryToken } from "~/lib/credentials";

/**
 * Mapillary: real 360 street photography, free.
 *
 * Mapillary is crowdsourced imagery under an open licence. A token costs
 * nothing and needs no card, which makes this the free way to play on real
 * streets rather than the generated world.
 *
 * Two hard-won constraints shape everything here, both measured against the
 * live API:
 *
 *  - The bounding box must stay SMALL. Mapillary answers a large box in a dense
 *    city with an HTTP 500 ("reduce the amount of data"), not with results. A
 *    box wider than a few hundred metres fails almost everywhere worth playing,
 *    so the search radius the sampler suggests is capped hard here.
 *  - Only 360 captures are used. Mapillary holds many flat forward-facing
 *    dashcam frames too, and dropping a player into a photo they cannot look
 *    around in is not the game. The `is_pano=true` server filter does this for
 *    us, and keeps responses light as a bonus.
 */

const GRAPH = "https://graph.mapillary.com";

/**
 * Half-width of a coverage probe, in metres. Total box is twice this.
 *
 * Measured: ~280 m gives a 40 to 50 per cent hit rate near city anchors with
 * almost no 500s, while 800 m and above fail in dense areas. This is the single
 * most important number in the file.
 */
const PROBE_HALF_METRES = 280;

/**
 * Half-width of the box used to find the captures next to the current one.
 *
 * Wide roads and dual carriageways space their captures much further apart
 * than a residential street does, and too tight a radius simply finds nothing
 * and leaves the player with no arrows at all. Still far below the size that
 * makes Mapillary refuse the request.
 */
const NEIGHBOUR_HALF_METRES = 75;

/** Captures beyond this are too far to be the "next step" along a road. */
const MAX_STEP_METRES = 75;

/** Captures nearer than this are the same spot and never their own arrow. */
const MIN_STEP_METRES = 3;

/** Two candidate directions within this many degrees count as the same road. */
const DIRECTION_BUCKET_DEG = 55;

/** Most arrows shown at once. Enough for a crossroads, not a cluttered screen. */
const MAX_MOVES = 4;

/** Images requested per probe. Enough to pick a nearby one, light to transfer. */
const PROBE_LIMIT = 20;

/** Neighbour lookups fetch a few more, since they get filtered by direction. */
const NEIGHBOUR_LIMIT = 40;

/** A probe is abandoned after this long so one slow request cannot stall a load. */
const REQUEST_TIMEOUT_MS = 7_000;

interface MapillaryImage {
  id: string;
  computed_geometry?: { type: string; coordinates: [number, number] };
  geometry?: { type: string; coordinates: [number, number] };
  compass_angle?: number;
  computed_compass_angle?: number;
}

const token = getMapillaryToken;

export class MapillaryProvider implements PanoramaProvider {
  readonly id = "mapillary" as const;
  readonly name = "Mapillary";

  isAvailable(): boolean {
    return hasMapillaryToken();
  }

  async resolve(candidate: LocationCandidate): Promise<GameLocation | null> {
    const image = await this.nearestPano(candidate.position, PROBE_HALF_METRES);
    if (!image) return null;

    const position = positionOf(image);
    if (!position) return null;

    // Mapillary has no country field, so the sampler's own answer stands. It is
    // derived from the anchor the point came from, which is reliable.
    const countryCode = candidate.countryCode || guessCountryCode(position);

    return {
      id: `mapillary:${image.id}`,
      position,
      countryCode,
      countryName: resolveCountryName(countryCode) || candidate.countryName,
      panoId: image.id,
      heading: image.computed_compass_angle ?? image.compass_angle ?? 0,
    };
  }

  async mount(
    container: HTMLElement,
    location: GameLocation,
    rules: MovementRules,
  ): Promise<PanoramaHandle> {
    const imageId = location.panoId;
    if (!imageId) throw new Error("This location has no Mapillary image attached");

    const cache = new ImageCache((id) => this.loadImage(id));
    const source = await cache.get(imageId);
    const compass = location.heading ?? 0;

    const navigator = new MapillaryNavigator(
      { id: imageId, position: location.position },
      cache,
      (center, exclude) => this.neighbours(center, exclude),
    );

    return createSphereViewer({
      container,
      source,
      compass,
      // Start facing the way the capture faced, which north-aligning turns into
      // this true compass bearing.
      startHeading: compass,
      rules,
      movement: navigator,
    });
  }

  /**
   * Captures immediately next to a point, with the bearing from the point to
   * each. Used to build the navigation arrows.
   */
  private async neighbours(center: LatLng, excludeId: string): Promise<GraphNode[]> {
    const access = token();
    if (!access) return [];

    const url = new URL(`${GRAPH}/images`);
    url.searchParams.set("access_token", access);
    url.searchParams.set("fields", "id,computed_geometry,geometry,compass_angle,computed_compass_angle");
    url.searchParams.set("bbox", boundingBox(center, NEIGHBOUR_HALF_METRES));
    url.searchParams.set("is_pano", "true");
    url.searchParams.set("limit", String(NEIGHBOUR_LIMIT));

    const payload = await fetchJson<{ data?: MapillaryImage[] }>(url);
    if (!payload?.data) return [];

    const nodes: GraphNode[] = [];
    for (const image of payload.data) {
      if (image.id === excludeId) continue;
      const position = positionOf(image);
      if (!position) continue;

      const metres = haversineDistanceKm(center, position) * 1000;
      if (metres > MAX_STEP_METRES || metres < MIN_STEP_METRES) continue;

      nodes.push({
        id: image.id,
        position,
        bearing: initialBearingDeg(center, position),
        compass: image.computed_compass_angle ?? image.compass_angle ?? 0,
        distanceKm: metres / 1000,
      });
    }

    return nodes;
  }

  /**
   * Nearest 360 capture to a point, or null when there is no coverage.
   *
   * The box is kept small on purpose. A 500 from Mapillary means the area is too
   * dense to answer, which is treated exactly like empty coverage: return null
   * and let the caller try somewhere else.
   */
  private async nearestPano(
    center: LatLng,
    halfMetres: number,
    excludeId?: string,
  ): Promise<MapillaryImage | null> {
    const access = token();
    if (!access) return null;

    const url = new URL(`${GRAPH}/images`);
    url.searchParams.set("access_token", access);
    url.searchParams.set("fields", "id,computed_geometry,geometry,compass_angle,computed_compass_angle");
    url.searchParams.set("bbox", boundingBox(center, halfMetres));
    // Server-side filter to panoramas only. Keeps responses small and means no
    // flat dashcam frame ever reaches the sphere.
    url.searchParams.set("is_pano", "true");
    url.searchParams.set("limit", String(PROBE_LIMIT));

    const payload = await fetchJson<{ data?: MapillaryImage[] }>(url);
    if (!payload?.data || payload.data.length === 0) return null;

    // Nearest wins, so a probe still lands on a road rather than at the far
    // corner of the search box.
    let best: MapillaryImage | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const image of payload.data) {
      if (image.id === excludeId) continue;
      const position = positionOf(image);
      if (!position) continue;

      const distance = haversineDistanceKm(center, position);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = image;
      }
    }

    return best;
  }

  private async loadImage(imageId: string): Promise<HTMLImageElement> {
    const access = token();
    const url = new URL(`${GRAPH}/${imageId}`);
    url.searchParams.set("access_token", access);
    url.searchParams.set("fields", "thumb_2048_url,thumb_1024_url");

    const payload = await fetchJson<{ thumb_2048_url?: string; thumb_1024_url?: string }>(
      url,
      15_000,
    );
    const source = payload?.thumb_2048_url ?? payload?.thumb_1024_url;
    if (!source) throw new Error(`Mapillary returned no image for ${imageId}`);

    return await loadCrossOriginImage(source);
  }
}

/** A capture in the walkable graph, with a bearing from some reference point. */
interface GraphNode {
  id: string;
  position: LatLng;
  /** Compass bearing from the reference point to this capture. Places the arrow. */
  bearing: number;
  /** The capture's own compass angle, used to north-align it on arrival. */
  compass: number;
  distanceKm: number;
}

/**
 * Preloads and remembers panorama images.
 *
 * This is what makes stepping feel instant. The moment a set of moves is known,
 * every target image starts loading, so by the time the player clicks an arrow
 * the picture is already decoded and the step is a texture swap with no wait.
 */
class ImageCache {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly inFlight = new Map<string, Promise<HTMLImageElement>>();

  constructor(private readonly loader: (id: string) => Promise<HTMLImageElement>) {}

  has(id: string): boolean {
    return this.images.has(id);
  }

  get(id: string): Promise<HTMLImageElement> {
    const ready = this.images.get(id);
    if (ready) return Promise.resolve(ready);

    const pending = this.inFlight.get(id);
    if (pending) return pending;

    const load = this.loader(id)
      .then((image) => {
        this.images.set(id, image);
        this.inFlight.delete(id);
        return image;
      })
      .catch((error) => {
        this.inFlight.delete(id);
        throw error;
      });

    this.inFlight.set(id, load);
    return load;
  }

  /** Starts a load without waiting for it. Failures are swallowed. */
  prefetch(id: string): void {
    if (this.images.has(id) || this.inFlight.has(id)) return;
    void this.get(id).catch(() => undefined);
  }
}

/**
 * Turns Mapillary's nearby captures into walkable arrows.
 *
 * From wherever the player stands, it finds the neighbouring captures, keeps one
 * per distinct direction so a crossroads shows a handful of clean arrows rather
 * than a fan of near-duplicates, and preloads them all. Arriving somewhere new
 * repeats the process, so the graph is explored one node at a time and only the
 * images actually reachable are ever fetched.
 */
class MapillaryNavigator implements MovementController {
  private known = new Map<string, GraphNode>();

  constructor(
    private current: { id: string; position: LatLng },
    private readonly cache: ImageCache,
    private readonly lookup: (center: LatLng, excludeId: string) => Promise<GraphNode[]>,
  ) {}

  async discover(): Promise<MoveOption[]> {
    return this.buildMovesFrom(this.current.position);
  }

  async step(key: string): Promise<StepResult | null> {
    const target = this.known.get(key);
    if (!target) return null;

    // The image is almost always preloaded by now; if the player was quick,
    // this awaits the one in-flight load, which is still fast.
    const source = await this.cache.get(target.id);
    this.current = { id: target.id, position: target.position };

    // Hand back the new image's compass so the viewer north-aligns it. With
    // both spots aligned to true north and the heading left alone, the player
    // keeps looking the same real direction from spot to spot.
    return { source, compass: target.compass };
  }

  private async buildMovesFrom(center: LatLng): Promise<MoveOption[]> {
    const neighbours = await this.lookup(center, this.current.id);
    if (neighbours.length === 0) {
      this.known = new Map();
      return [];
    }

    // Nearest first, then keep one capture per direction so overlapping arrows
    // collapse into a single clean one.
    neighbours.sort((a, b) => a.distanceKm - b.distanceKm);

    const kept: GraphNode[] = [];
    for (const node of neighbours) {
      const clash = kept.some((other) => angularGap(other.bearing, node.bearing) < DIRECTION_BUCKET_DEG);
      if (!clash) kept.push(node);
      if (kept.length >= MAX_MOVES) break;
    }

    this.known = new Map(kept.map((node) => [node.id, node]));
    for (const node of kept) this.cache.prefetch(node.id);

    // Classify for arrow shape: the nearest is forward, whatever sits most
    // opposite it is back, the rest are turns.
    const forward = kept[0];
    return kept.map((node) => {
      let kind: MoveOption["kind"] = "turn";
      if (node === forward) {
        kind = "forward";
      } else if (forward && angularGap(node.bearing, forward.bearing + 180) < DIRECTION_BUCKET_DEG) {
        kind = "back";
      }
      return { key: node.id, bearing: node.bearing, kind, ready: this.cache.has(node.id) };
    });
  }
}

/** Smallest absolute difference between two bearings, in degrees (0 to 180). */
function angularGap(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/**
 * A GET returning parsed JSON, or null on any failure.
 *
 * A 500 (Mapillary's "too dense" signal), a network error and a timeout are all
 * the same outcome to the caller: no usable coverage here. Collapsing them into
 * null keeps the resolve loop simple.
 */
async function fetchJson<T>(url: URL, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** A bounding box `west,south,east,north` a fixed distance around a point. */
function boundingBox(center: LatLng, halfMetres: number): string {
  const halfKm = halfMetres / 1000;
  const north = destination(center, 0, halfKm);
  const east = destination(center, 90, halfKm);
  const south = destination(center, 180, halfKm);
  const west = destination(center, 270, halfKm);

  return [west.lng, south.lat, east.lng, north.lat].map((value) => value.toFixed(6)).join(",");
}

function positionOf(image: MapillaryImage): LatLng | null {
  const coordinates = (image.computed_geometry ?? image.geometry)?.coordinates;
  if (!coordinates || coordinates.length < 2) return null;
  return { lat: coordinates[1], lng: coordinates[0] };
}

/**
 * Loads an image WebGL is allowed to sample.
 *
 * Without `crossOrigin`, uploading the image as a texture taints the context
 * and the draw fails, so this is required rather than merely tidy.
 */
function loadCrossOriginImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.addEventListener("load", () => resolve(image), { once: true });
    image.addEventListener("error", () => reject(new Error(`Could not load ${src}`)), { once: true });
    image.src = src;
  });
}
