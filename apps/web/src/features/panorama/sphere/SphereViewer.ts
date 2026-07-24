import type { MovementRules } from "@meridian/shared";
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGLRenderer,
} from "three";

import type { MoveOption, MovementController, PanoramaHandle, Pov } from "../types";

/** Anything that can be uploaded as an equirectangular texture. */
export type SphereSource = HTMLCanvasElement | HTMLImageElement;

/** Field of view at each zoom step. Mirrors how Street View's zoom feels. */
const FOV_STEPS = [78, 60, 45, 33, 24];

const MAX_PITCH = 85;

/**
 * Where road arrows sit in the scene.
 *
 * A ground point one unit down and a few units out puts the arrows on the road
 * a natural distance ahead, tilted about fifteen degrees below the horizon, the
 * way Street View places them. They are projected from here every frame, so
 * they stay pinned to the road as the camera turns.
 */
const GROUND_DROP = 1;
const GROUND_DISTANCE = 3.4;

export interface SphereViewerOptions {
  container: HTMLElement;
  /** The first image to show. */
  source: SphereSource;
  /**
   * The compass bearing the centre of the first image faces.
   *
   * The sphere is rotated by this so the panorama is aligned to true north:
   * afterwards the camera heading and every arrow bearing live in one shared
   * compass frame. Zero for the generated world, which is already aligned.
   */
  compass?: number;
  /** Compass bearing the camera starts on. */
  startHeading: number;
  rules: MovementRules;
  /**
   * Supplies and applies movement. When present, the viewer exposes the current
   * moves on its handle so an arrow overlay can be drawn, and a double click
   * still walks in whichever direction is most forward.
   */
  movement?: MovementController;
}

/**
 * An equirectangular panorama viewer.
 *
 * A sphere turned inside out with the image painted on the inside, and a camera
 * at its centre. Both real photography and the generated world are
 * equirectangular, so they share this renderer entirely: the only difference
 * between them is where the pixels come from.
 */
export function createSphereViewer(options: SphereViewerOptions): PanoramaHandle {
  const { container, startHeading } = options;

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV_STEPS[0], 1, 0.1, 1100);
  camera.position.set(0, 0, 0);

  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.touchAction = "none";
  container.appendChild(renderer.domElement);

  const geometry = new SphereGeometry(500, 64, 40);
  geometry.scale(-1, 1, 1);
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(geometry, material);
  scene.add(mesh);

  let texture: Texture | null = null;

  /**
   * Rotates the sphere so the panorama is north-aligned.
   *
   * The raw image centre faces the capture's compass bearing. Turning the mesh
   * by that bearing puts true north at the same place for every image, so the
   * camera heading and the arrow bearings can both be plain compass bearings and
   * a heading held across a step keeps pointing the same real way.
   */
  const alignToNorth = (compass: number): void => {
    mesh.rotation.y = (compass * Math.PI) / 180;
  };

  const setSource = (source: SphereSource, compass = 0): void => {
    const next =
      source instanceof HTMLCanvasElement ? new CanvasTexture(source) : new Texture(source);

    next.colorSpace = SRGBColorSpace;
    next.minFilter = LinearFilter;
    next.magFilter = LinearFilter;
    // Horizontal repeat so sampling across the sphere's seam blends the two
    // edges together instead of clamping and drawing a hard line down the sky.
    next.wrapS = RepeatWrapping;
    next.wrapT = ClampToEdgeWrapping;
    next.needsUpdate = true;

    alignToNorth(compass);

    material.map = next;
    material.needsUpdate = true;

    texture?.dispose();
    texture = next;
  };

  setSource(options.source, options.compass ?? 0);

  const pov: Pov = { heading: startHeading, pitch: 0, zoom: 0 };
  const listeners = new Set<(pov: Pov) => void>();
  let rules = options.rules;

  const notify = (): void => {
    for (const listener of listeners) listener({ ...pov });
  };

  /* ------------------------------------------------------------- movement */

  let moves: MoveOption[] = [];
  let moving = false;
  const moveListeners = new Set<(moves: MoveOption[]) => void>();

  const publishMoves = (): void => {
    // Movement can be switched off mid round; hide the arrows when it is.
    const visible = rules.canMove ? moves : [];
    for (const listener of moveListeners) listener(visible);
  };

  const movement = options.movement;

  const step = (key: string): void => {
    if (!movement || moving || !rules.canMove) return;

    // Drop the arrows immediately so the same node cannot be clicked twice
    // while the step is in flight.
    moving = true;
    const previous = moves;
    moves = [];
    publishMoves();

    void movement
      .step(key)
      .then((result) => {
        if (!result) {
          moves = previous;
          publishMoves();
          moving = false;
          return;
        }

        // Swap the picture the instant the (usually preloaded) image is ready.
        // The new image is north-aligned to its own compass, and the heading is
        // left untouched, so the player keeps looking the same real direction,
        // the way walking forward in Street View feels.
        setSource(result.source, result.compass ?? 0);
        moving = false;

        // Then find the arrows for the new spot. This runs after the image is
        // already on screen, so the step never waits on a lookup.
        return movement
          .discover()
          .then((next) => {
            moves = next;
            publishMoves();
          })
          .catch(() => {
            moves = [];
            publishMoves();
          });
      })
      .catch(() => {
        moves = previous;
        moving = false;
        publishMoves();
      });
  };

  /** The move whose bearing is closest to where the camera is pointing. */
  const forwardMove = (): MoveOption | null => {
    if (moves.length === 0) return null;
    let best: MoveOption | null = null;
    let bestGap = Number.POSITIVE_INFINITY;
    for (const move of moves) {
      const gap = angularGap(move.bearing, pov.heading);
      if (gap < bestGap) {
        bestGap = gap;
        best = move;
      }
    }
    return best;
  };

  const applyCamera = (): void => {
    camera.fov = FOV_STEPS[Math.round(pov.zoom)] ?? FOV_STEPS[0]!;
    camera.updateProjectionMatrix();

    // Heading is a compass bearing, so it runs clockwise from north while the
    // scene's y rotation runs anticlockwise. Hence the negation.
    camera.rotation.set(0, 0, 0);
    camera.rotateY((-pov.heading * Math.PI) / 180);
    camera.rotateX((pov.pitch * Math.PI) / 180);
  };

  /* ------------------------------------------------------------ interaction */

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let pointerId: number | null = null;

  const onPointerDown = (event: PointerEvent): void => {
    if (!rules.canPan) return;
    dragging = true;
    pointerId = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    try {
      renderer.domElement.setPointerCapture(event.pointerId);
    } catch {
      // Capture only keeps a drag alive past the element edge; not essential.
    }
    renderer.domElement.style.cursor = "grabbing";
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (!dragging || event.pointerId !== pointerId) return;

    // Drag sensitivity scales with the field of view, so a zoomed-in view moves
    // slowly and stays controllable.
    const sensitivity = camera.fov / 900;
    pov.heading = (pov.heading - (event.clientX - lastX) * sensitivity * 3 + 360) % 360;
    pov.pitch = clamp(pov.pitch + (event.clientY - lastY) * sensitivity * 3, -MAX_PITCH, MAX_PITCH);

    lastX = event.clientX;
    lastY = event.clientY;

    applyCamera();
    notify();
  };

  const endDrag = (event: PointerEvent): void => {
    if (event.pointerId !== pointerId) return;
    dragging = false;
    pointerId = null;
    renderer.domElement.style.cursor = rules.canPan ? "grab" : "default";
  };

  const onWheel = (event: WheelEvent): void => {
    if (!rules.canZoom) return;
    event.preventDefault();
    pov.zoom = clamp(pov.zoom + (event.deltaY > 0 ? -1 : 1), 0, FOV_STEPS.length - 1);
    applyCamera();
    notify();
  };

  // Double click still walks, now toward whichever arrow is most ahead. The
  // arrows are the primary control; this is a convenience that matches the
  // habit built up in Street View.
  const onDoubleClick = (): void => {
    const move = forwardMove();
    if (move) step(move.key);
  };

  const element = renderer.domElement;
  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerMove);
  element.addEventListener("pointerup", endDrag);
  element.addEventListener("pointercancel", endDrag);
  element.addEventListener("wheel", onWheel, { passive: false });
  element.addEventListener("dblclick", onDoubleClick);

  /* ---------------------------------------------------------------- sizing */

  const resize = (): void => {
    const { clientWidth, clientHeight } = container;
    if (clientWidth === 0 || clientHeight === 0) return;
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
  };

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  /* ------------------------------------------------------------------ loop */

  let frame = 0;
  let running = true;

  const render = (): void => {
    if (!running) return;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  };

  applyCamera();
  render();

  // Discover the moves available from the starting node. Arrows appear a moment
  // after arrival, by which time the neighbour images are already preloading.
  if (movement) {
    void movement
      .discover()
      .then((discovered) => {
        if (!running) return;
        moves = discovered;
        publishMoves();
      })
      .catch(() => {
        // No neighbours found. The player simply cannot walk from here.
      });
  }

  /* ---------------------------------------------------------------- handle */

  const handle: PanoramaHandle = {
    getPov: () => ({ ...pov }),

    setPov: (next) => {
      if (next.heading !== undefined) pov.heading = ((next.heading % 360) + 360) % 360;
      if (next.pitch !== undefined) pov.pitch = clamp(next.pitch, -MAX_PITCH, MAX_PITCH);
      if (next.zoom !== undefined) pov.zoom = clamp(next.zoom, 0, FOV_STEPS.length - 1);
      applyCamera();
      notify();
    },

    reset: () => {
      pov.heading = startHeading;
      pov.pitch = 0;
      pov.zoom = 0;
      applyCamera();
      notify();
    },

    applyRules: (next) => {
      const movementChanged = next.canMove !== rules.canMove;
      rules = next;
      element.style.cursor = next.canPan ? "grab" : "default";
      if (!next.canPan) dragging = false;
      if (movementChanged) publishMoves();
    },

    onPovChanged: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    getMoves: () => (rules.canMove ? [...moves] : []),

    move: (key) => step(key),

    onMovesChanged: (listener) => {
      moveListeners.add(listener);
      return () => moveListeners.delete(listener);
    },

    projectBearing: (bearing) => {
      const { clientWidth, clientHeight } = container;
      if (clientWidth === 0 || clientHeight === 0) {
        return { x: 0, y: 0, visible: false };
      }

      // A point on the ground in the bearing's direction. Compass bearings run
      // clockwise from north; the scene's north is -Z and east is +X.
      const theta = (bearing * Math.PI) / 180;
      const point = new Vector3(
        Math.sin(theta) * GROUND_DISTANCE,
        -GROUND_DROP,
        -Math.cos(theta) * GROUND_DISTANCE,
      );

      // Reject points behind the camera before projecting, since `project`
      // wraps them back onto the screen in a mirrored, useless position.
      const forward = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      if (forward.dot(point.clone().normalize()) < 0.2) {
        return { x: 0, y: 0, visible: false };
      }

      const projected = point.clone().project(camera);
      const x = (projected.x * 0.5 + 0.5) * clientWidth;
      const y = (-projected.y * 0.5 + 0.5) * clientHeight;
      const onScreen = projected.z < 1 && x > -40 && x < clientWidth + 40 && y > -40 && y < clientHeight + 60;

      return { x, y, visible: onScreen };
    },

    destroy: () => {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      listeners.clear();

      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("pointermove", onPointerMove);
      element.removeEventListener("pointerup", endDrag);
      element.removeEventListener("pointercancel", endDrag);
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("dblclick", onDoubleClick);

      moveListeners.clear();
      texture?.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();

      // Remove only what this instance added. Clearing the container outright
      // would take a concurrently mounting panorama down with it.
      element.remove();
    },
  };

  handle.applyRules(options.rules);
  return handle;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Smallest absolute difference between two bearings, in degrees (0 to 180). */
function angularGap(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}
