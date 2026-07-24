import { createRandom, type LatLng, type RandomSource } from "@meridian/shared";

import { biomeFor, mix, rgbCss, type Biome, type Rgb } from "./biomes";

/**
 * Renders a 360 degree scene as an equirectangular image.
 *
 * The projection is done properly rather than faked. For every pixel below the
 * horizon the code casts a ray onto a ground plane and shades whatever it hits,
 * so the road really does converge to a point and really does wrap around the
 * viewer when they turn. Faking it with a painted strip falls apart the moment
 * anyone looks down.
 *
 * Everything derives from the location seed, so the same coordinates always
 * produce the same scene, on every device, for every player in a room.
 */

/** Equirectangular canvas size. Wide enough to hold detail, small enough to be quick. */
const WIDTH = 2048;
const HEIGHT = 1024;

/** Eye height above the road, in metres. */
const CAMERA_HEIGHT = 2.4;

/** Beyond this the ground is fully hazed out and not worth shading. */
const FAR_DISTANCE = 900;

export interface ExpeditionScene {
  readonly canvas: HTMLCanvasElement;
  readonly biome: Biome;
  /** Heading the road runs along, so the camera can start facing down it. */
  readonly roadHeading: number;
}

export interface GenerateOptions {
  /** Distinguishes successive scenes at the same spot as the player walks. */
  seedSuffix?: string;
  /**
   * Forces the road to run along this bearing. Passed while walking so the road
   * keeps its orientation from one step to the next instead of jumping to a new
   * random direction each time a scene regenerates.
   */
  roadHeading?: number;
}

export function generateScene(position: LatLng, options: GenerateOptions = {}): ExpeditionScene {
  const seedSuffix = options.seedSuffix ?? "";
  const seed = `expedition:${position.lat.toFixed(4)}:${position.lng.toFixed(4)}:${seedSuffix}`;
  const random = createRandom(seed);
  const biome = biomeFor(position.lat, random);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;

  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Could not acquire a 2D context for the scene");

  // Sun elevation tracks latitude: low and raking near the poles, high and
  // flattening near the equator. It is the strongest cue in the whole image.
  const sunAzimuth = random.range(0, 360);
  const sunElevation = 8 + (1 - Math.abs(position.lat) / 90) * 52 + random.range(-6, 6);

  paintSky(context, biome, random, sunAzimuth, sunElevation);
  paintGround(context, biome, random, sunAzimuth);

  // Consume the same random draw either way, so forcing the heading does not
  // shift every later random value and change the rest of the scene.
  const generatedHeading = random.range(0, 360);
  const roadHeading = options.roadHeading ?? generatedHeading;

  paintObjects(context, biome, random, roadHeading);
  paintHorizonHaze(context, biome);

  return { canvas, biome, roadHeading };
}

/* -------------------------------------------------------------------- sky -- */

function paintSky(
  context: CanvasRenderingContext2D,
  biome: Biome,
  random: RandomSource,
  sunAzimuth: number,
  sunElevation: number,
): void {
  const horizonY = HEIGHT / 2;

  const gradient = context.createLinearGradient(0, 0, 0, horizonY);
  gradient.addColorStop(0, rgbCss(biome.skyZenith));
  gradient.addColorStop(0.62, rgbCss(mix(biome.skyZenith, biome.skyHorizon, 0.55)));
  gradient.addColorStop(1, rgbCss(biome.skyHorizon));

  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, horizonY);

  // The sun, and the glow it throws across the surrounding sky.
  const sunX = (sunAzimuth / 360) * WIDTH;
  const sunY = horizonY - (sunElevation / 90) * horizonY;

  const glow = context.createRadialGradient(sunX, sunY, 0, sunX, sunY, WIDTH * 0.28);
  glow.addColorStop(0, "rgba(255, 246, 220, 0.92)");
  glow.addColorStop(0.06, "rgba(255, 240, 200, 0.5)");
  glow.addColorStop(0.35, "rgba(255, 236, 196, 0.14)");
  glow.addColorStop(1, "rgba(255, 236, 196, 0)");

  context.fillStyle = glow;
  context.fillRect(0, 0, WIDTH, horizonY);

  // Repeat the glow across the seam so it does not get cut in half when the
  // sun happens to sit at the edge of the image.
  const seamOffset = sunX < WIDTH / 2 ? WIDTH : -WIDTH;
  const seamGlow = context.createRadialGradient(
    sunX + seamOffset, sunY, 0,
    sunX + seamOffset, sunY, WIDTH * 0.28,
  );
  seamGlow.addColorStop(0, "rgba(255, 246, 220, 0.92)");
  seamGlow.addColorStop(0.06, "rgba(255, 240, 200, 0.5)");
  seamGlow.addColorStop(0.35, "rgba(255, 236, 196, 0.14)");
  seamGlow.addColorStop(1, "rgba(255, 236, 196, 0)");
  context.fillStyle = seamGlow;
  context.fillRect(0, 0, WIDTH, horizonY);

  paintClouds(context, random, horizonY);
}

function paintClouds(
  context: CanvasRenderingContext2D,
  random: RandomSource,
  horizonY: number,
): void {
  const cover = random.next();
  const count = Math.round(6 + cover * 34);

  context.save();
  for (let i = 0; i < count; i += 1) {
    // Clouds bunch toward the horizon, the way real ones appear to.
    const y = horizonY * (0.12 + Math.pow(random.next(), 0.55) * 0.84);
    const x = random.range(0, WIDTH);

    // Perspective stretches clouds horizontally as they approach the horizon.
    const nearness = y / horizonY;
    const width = random.range(90, 340) * (0.5 + nearness * 2.2);
    const height = random.range(14, 46) * (1.2 - nearness * 0.7);
    const alpha = 0.05 + random.next() * 0.2 * (0.4 + cover);

    context.fillStyle = `rgba(255, 253, 248, ${alpha.toFixed(3)})`;

    // A cloud overlapping the left or right edge is drawn again on the far
    // side. Left as it was, the image would not tile and a hard vertical seam
    // would run down the sky wherever the sphere wraps.
    for (const cx of wrapPositions(x, width)) {
      context.beginPath();
      context.ellipse(cx, y, width / 2, height / 2, 0, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}

/* ----------------------------------------------------------------- ground -- */

/**
 * Shades every pixel below the horizon by casting it onto the ground plane.
 *
 * For elevation `phi` below the horizon, the ray meets the plane at horizontal
 * distance `cameraHeight / tan(-phi)`. Turning that plus the azimuth into an
 * (x, z) position is what makes the road behave like a road.
 */
function paintGround(
  context: CanvasRenderingContext2D,
  biome: Biome,
  random: RandomSource,
  sunAzimuth: number,
): void {
  const horizonY = Math.floor(HEIGHT / 2);
  const groundHeight = HEIGHT - horizonY;
  const image = context.createImageData(WIDTH, groundHeight);
  const pixels = image.data;

  const roadHalfWidth = biome.roadWidth;
  const shoulderWidth = roadHalfWidth + 1.4;

  // A seeded offset per scene, so the road is not always dead centre.
  const roadOffset = random.range(-1.5, 1.5);
  const noiseSeed = random.int(0, 100_000);
  const sunDirection = (sunAzimuth * Math.PI) / 180;

  for (let row = 0; row < groundHeight; row += 1) {
    const v = horizonY + row;
    const phi = (0.5 - v / HEIGHT) * Math.PI;

    // Rows immediately under the horizon look at infinity; skip the division.
    const tangent = Math.tan(-phi);
    const distance = tangent > 1e-4 ? CAMERA_HEIGHT / tangent : FAR_DISTANCE;

    if (distance >= FAR_DISTANCE) {
      fillRow(pixels, row, biome.haze);
      continue;
    }

    // Haze grows with distance, and everything converges on the horizon colour.
    const fog = Math.min(1, Math.pow(distance / FAR_DISTANCE, 0.42));
    const baseGround = mix(biome.groundNear, biome.groundFar, Math.min(1, distance / 140));

    for (let column = 0; column < WIDTH; column += 1) {
      const theta = (column / WIDTH) * Math.PI * 2;
      const x = distance * Math.sin(theta) - roadOffset;
      const z = distance * Math.cos(theta);

      let color = shadeGround(
        x, z, distance, baseGround, biome, roadHalfWidth, shoulderWidth, noiseSeed,
      );

      // A gentle directional light, so the ground is not uniformly flat.
      const facing = 0.94 + 0.06 * Math.cos(theta - sunDirection);
      color = [color[0] * facing, color[1] * facing, color[2] * facing];

      color = mix(color, biome.haze, fog * 0.88);

      const index = (row * WIDTH + column) * 4;
      pixels[index] = color[0];
      pixels[index + 1] = color[1];
      pixels[index + 2] = color[2];
      pixels[index + 3] = 255;
    }
  }

  context.putImageData(image, 0, horizonY);
}

function fillRow(pixels: Uint8ClampedArray, row: number, color: Rgb): void {
  const start = row * WIDTH * 4;
  for (let i = 0; i < WIDTH; i += 1) {
    const index = start + i * 4;
    pixels[index] = color[0];
    pixels[index + 1] = color[1];
    pixels[index + 2] = color[2];
    pixels[index + 3] = 255;
  }
}

function shadeGround(
  x: number,
  z: number,
  distance: number,
  baseGround: Rgb,
  biome: Biome,
  roadHalfWidth: number,
  shoulderWidth: number,
  noiseSeed: number,
): Rgb {
  const offRoad = Math.abs(x);

  if (offRoad <= roadHalfWidth) {
    const asphalt = valueNoise(x * 3.2, z * 3.2, noiseSeed) * 0.06 - 0.03;
    const surface: Rgb = [
      biome.roadSurface[0] * (1 + asphalt),
      biome.roadSurface[1] * (1 + asphalt),
      biome.roadSurface[2] * (1 + asphalt),
    ];

    // Edge lines, held to a constant real width so they thin out with distance
    // exactly as painted lines do.
    if (offRoad > roadHalfWidth - 0.16) return biome.roadMarking;

    // Dashed centre line: three metres of paint, six of gap.
    const along = ((z % 9) + 9) % 9;
    if (offRoad < 0.1 && along < 3 && distance < 260) return biome.roadMarking;

    return surface;
  }

  if (offRoad <= shoulderWidth) {
    // Gravel shoulder, lighter and coarser than both road and verge.
    const grit = valueNoise(x * 6, z * 6, noiseSeed + 7) * 0.22;
    return mix(baseGround, [190, 184, 170], 0.4 + grit);
  }

  const roughness = valueNoise(x * 0.55, z * 0.55, noiseSeed + 13);
  const fine = valueNoise(x * 4.5, z * 4.5, noiseSeed + 29);
  const variation = (roughness - 0.5) * biome.grain * 2 + (fine - 0.5) * biome.grain;

  return [
    baseGround[0] * (1 + variation),
    baseGround[1] * (1 + variation),
    baseGround[2] * (1 + variation),
  ];
}

/* ---------------------------------------------------------------- objects -- */

interface SceneObject {
  x: number;
  z: number;
  height: number;
  width: number;
  /** 0 is a tree, 1 is a pole, 2 is a building block. */
  kind: 0 | 1 | 2;
}

/**
 * Places roadside geometry and draws it as angular rectangles.
 *
 * Each object is projected by taking the azimuth of its centre and the
 * elevation of its base and top, which is enough for upright objects and costs
 * a fraction of what real geometry would.
 */
function paintObjects(
  context: CanvasRenderingContext2D,
  biome: Biome,
  random: RandomSource,
  roadHeading: number,
): void {
  const objects: SceneObject[] = [];
  const count = Math.round(24 + biome.objectDensity * 60);

  for (let i = 0; i < count; i += 1) {
    // Keep the carriageway clear, then scatter outward from the verge.
    const side = random.next() < 0.5 ? -1 : 1;
    const offset = biome.roadWidth + 2 + Math.pow(random.next(), 0.6) * 70;
    const along = random.range(-200, 200);

    const [minHeight, maxHeight] = biome.objectHeight;
    const height = random.range(minHeight, maxHeight);

    const kind: SceneObject["kind"] =
      biome.id === "urban"
        ? random.next() < 0.72 ? 2 : 1
        : random.next() < 0.14 ? 1 : 0;

    objects.push({
      x: side * offset,
      z: along,
      height,
      width: kind === 1 ? 0.3 : kind === 2 ? random.range(6, 18) : height * random.range(0.3, 0.6),
      kind,
    });
  }

  // Painter's algorithm: far things first, so near things cover them.
  objects.sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z));

  for (const object of objects) {
    drawObject(context, object, biome, random);
  }

  drawUtilityLine(context, biome, roadHeading);
}

function drawObject(
  context: CanvasRenderingContext2D,
  object: SceneObject,
  biome: Biome,
  random: RandomSource,
): void {
  const distance = Math.hypot(object.x, object.z);
  if (distance < 2 || distance > 320) return;

  const azimuth = Math.atan2(object.x, object.z);
  const centerU = (((azimuth / (Math.PI * 2)) % 1) + 1) % 1 * WIDTH;

  const angularWidth = 2 * Math.atan(object.width / 2 / distance);
  const pixelWidth = (angularWidth / (Math.PI * 2)) * WIDTH;

  const baseElevation = Math.atan(-CAMERA_HEIGHT / distance);
  const topElevation = Math.atan((object.height - CAMERA_HEIGHT) / distance);

  const baseV = (0.5 - baseElevation / Math.PI) * HEIGHT;
  const topV = (0.5 - topElevation / Math.PI) * HEIGHT;

  if (pixelWidth < 0.6) return;

  const fog = Math.min(0.85, Math.pow(distance / 320, 0.6));

  for (const u of wrapPositions(centerU, pixelWidth)) {
    const left = u - pixelWidth / 2;

    if (object.kind === 2) {
      // A building: a flat block, with a lighter band suggesting windows.
      const wall = mix(biome.objectCanopy, biome.haze, fog);
      context.fillStyle = rgbCss(wall);
      context.fillRect(left, topV, pixelWidth, baseV - topV);

      const bandCount = Math.max(1, Math.floor(object.height / 3.2));
      const bandHeight = (baseV - topV) / bandCount;
      context.fillStyle = `rgba(28, 32, 38, ${(0.32 * (1 - fog)).toFixed(3)})`;
      for (let band = 0; band < bandCount; band += 1) {
        context.fillRect(
          left + pixelWidth * 0.16,
          topV + band * bandHeight + bandHeight * 0.24,
          pixelWidth * 0.68,
          bandHeight * 0.42,
        );
      }
      continue;
    }

    if (object.kind === 1) {
      // A pole: a thin vertical stroke with a crossbar near the top.
      context.fillStyle = rgbCss(mix(biome.objectTrunk, biome.haze, fog));
      context.fillRect(left, topV, Math.max(1, pixelWidth), baseV - topV);
      context.fillRect(
        left - pixelWidth * 2,
        topV + (baseV - topV) * 0.08,
        Math.max(1, pixelWidth * 5),
        Math.max(1, pixelWidth * 0.8),
      );
      continue;
    }

    // A tree: a trunk with a canopy sitting on top of it.
    const trunkWidth = Math.max(1, pixelWidth * 0.16);
    const canopyBase = topV + (baseV - topV) * 0.42;

    context.fillStyle = rgbCss(mix(biome.objectTrunk, biome.haze, fog));
    context.fillRect(u - trunkWidth / 2, canopyBase, trunkWidth, baseV - canopyBase);

    context.fillStyle = rgbCss(mix(biome.objectCanopy, biome.haze, fog));
    context.beginPath();
    context.ellipse(
      u,
      topV + (canopyBase - topV) * 0.5,
      pixelWidth / 2,
      (canopyBase - topV) / 2 + pixelWidth * 0.1,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();

    // A little asymmetric shading so a row of trees is not a row of clones.
    context.fillStyle = `rgba(0, 0, 0, ${(0.14 * (1 - fog) * random.next()).toFixed(3)})`;
    context.beginPath();
    context.ellipse(
      u + pixelWidth * 0.16,
      topV + (canopyBase - topV) * 0.62,
      pixelWidth / 3.4,
      (canopyBase - topV) / 3.2,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
  }
}

/**
 * A run of utility poles beside the road, drawn as a receding line.
 *
 * Real roads almost always carry one, and its vanishing point is one of the
 * few things that tells a player which way the road actually goes.
 */
function drawUtilityLine(
  context: CanvasRenderingContext2D,
  biome: Biome,
  roadHeading: number,
): void {
  if (biome.id === "polar" || biome.id === "desert") return;

  const side = Math.cos((roadHeading * Math.PI) / 180) >= 0 ? 1 : -1;
  const offset = (biome.roadWidth + 2.6) * side;

  for (let step = 1; step <= 14; step += 1) {
    const z = step * 34;
    const distance = Math.hypot(offset, z);
    const azimuth = Math.atan2(offset, z);
    const u = ((((azimuth / (Math.PI * 2)) % 1) + 1) % 1) * WIDTH;

    const height = 9;
    const baseV = (0.5 - Math.atan(-CAMERA_HEIGHT / distance) / Math.PI) * HEIGHT;
    const topV = (0.5 - Math.atan((height - CAMERA_HEIGHT) / distance) / Math.PI) * HEIGHT;
    const fog = Math.min(0.9, Math.pow(distance / 400, 0.5));
    const width = Math.max(1, (2 * Math.atan(0.22 / distance)) / (Math.PI * 2) * WIDTH);

    context.fillStyle = rgbCss(mix(biome.objectTrunk, biome.haze, fog));
    context.fillRect(u - width / 2, topV, width, baseV - topV);
    context.fillRect(u - width * 3, topV + (baseV - topV) * 0.1, width * 6, Math.max(1, width));
  }
}

/* --------------------------------------------------------------- horizon -- */

/** Softens the seam where sky meets ground into a band of haze. */
function paintHorizonHaze(context: CanvasRenderingContext2D, biome: Biome): void {
  const horizonY = HEIGHT / 2;
  const band = HEIGHT * 0.035;

  const gradient = context.createLinearGradient(0, horizonY - band, 0, horizonY + band);
  gradient.addColorStop(0, `rgba(${biome.haze.join(",")}, 0)`);
  gradient.addColorStop(0.5, `rgba(${biome.haze.join(",")}, 0.55)`);
  gradient.addColorStop(1, `rgba(${biome.haze.join(",")}, 0)`);

  context.fillStyle = gradient;
  context.fillRect(0, horizonY - band, WIDTH, band * 2);
}

/* -------------------------------------------------------------- wrapping -- */

/**
 * Where to draw something so it survives the seam.
 *
 * An equirectangular image has to tile horizontally: its left edge is glued to
 * its right edge on the sphere. Anything overlapping an edge therefore has to
 * be painted on both sides, or it appears sliced in half in the panorama.
 */
function wrapPositions(centerU: number, width: number): number[] {
  const positions = [centerU];
  if (centerU - width / 2 < 0) positions.push(centerU + WIDTH);
  if (centerU + width / 2 > WIDTH) positions.push(centerU - WIDTH);
  return positions;
}

/* ------------------------------------------------------------------ noise -- */

/**
 * Value noise with bilinear interpolation.
 *
 * Deliberately simple. It only has to break up flat colour, and a full gradient
 * noise here would cost far more than the visual difference is worth.
 */
function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;

  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x0 + 1, y0, seed);
  const n01 = hash2(x0, y0 + 1, seed);
  const n11 = hash2(x0 + 1, y0 + 1, seed);

  const top = n00 + (n10 - n00) * sx;
  const bottom = n01 + (n11 - n01) * sx;
  return top + (bottom - top) * sy;
}

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
