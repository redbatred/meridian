import type { GameLocation, MovementRules, PanoramaSource } from "@meridian/shared";
import { useEffect, useRef, useState } from "react";

import { Label } from "~/components";

import { NavArrows } from "./NavArrows";
import styles from "./PanoramaStage.module.css";
import { getProvider } from "./providers";
import { DEFAULT_POV, type PanoramaHandle, type Pov } from "./types";

export interface PanoramaStageProps {
  location: GameLocation;
  source: PanoramaSource;
  rules: MovementRules;
  /** Receives the live handle so the HUD can drive the camera. */
  onReady?: (handle: PanoramaHandle | null) => void;
  onPovChange?: (pov: Pov) => void;
  className?: string;
}

/**
 * Mounts a panorama and keeps it in step with the round.
 *
 * The provider owns a live WebGL context or a Street View instance, neither of
 * which React should be re-rendering. So the element is created once, imperative
 * updates flow through the handle, and only a change of location tears anything
 * down.
 */
export function PanoramaStage({
  location,
  source,
  rules,
  onReady,
  onPovChange,
  className,
}: PanoramaStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<PanoramaHandle | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  // Kept in local state, separate from the parent's onReady/onPovChange, purely
  // to drive the arrow overlay. The parent HUD tracks its own copy.
  const [handle, setHandle] = useState<PanoramaHandle | null>(null);
  const [pov, setPov] = useState<Pov>(DEFAULT_POV);

  // Callbacks are read through refs so a parent re-render never remounts the
  // panorama, which would restart the round's camera from scratch.
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const povRef = useRef(onPovChange);
  povRef.current = onPovChange;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Each mount gets its own host element rather than sharing the container.
    // Mounting is asynchronous, so two mounts can briefly overlap: without a
    // host of its own, the first one's teardown would wipe the second one's
    // canvas out of the shared container and leave a black screen.
    const host = document.createElement("div");
    host.style.cssText = "position:absolute;inset:0";
    container.appendChild(host);

    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    setStatus("loading");

    void (async () => {
      try {
        const handle = await getProvider(source).mount(host, location, rules);

        if (cancelled) {
          handle.destroy();
          return;
        }

        handleRef.current = handle;
        unsubscribe = handle.onPovChanged((next) => {
          povRef.current?.(next);
          setPov(next);
        });

        setStatus("ready");
        setHandle(handle);
        setPov(handle.getPov());
        readyRef.current?.(handle);
        povRef.current?.(handle.getPov());
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
      handleRef.current?.destroy();
      handleRef.current = null;
      setHandle(null);
      host.remove();
      readyRef.current?.(null);
    };
    // Rules are applied by the effect below rather than here, so toggling a
    // restriction mid round does not reload the imagery.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.id, source]);

  useEffect(() => {
    handleRef.current?.applyRules(rules);
  }, [rules]);

  return (
    <div className={`${styles.stage} ${className ?? ""}`}>
      <div
        ref={containerRef}
        className={styles.surface}
        data-pan-locked={rules.canPan ? "false" : "true"}
      />

      {status === "ready" ? (
        <NavArrows handle={handle} pov={pov} enabled={rules.canMove} />
      ) : null}

      {status === "loading" ? (
        <div className={styles.overlay}>
          <div className={styles.horizon} aria-hidden="true" />
          <Label>Arriving</Label>
        </div>
      ) : null}

      {status === "error" ? (
        <div className={styles.overlay}>
          <Label tone="brass">Imagery unavailable</Label>
          <p className={styles.errorNote}>
            This location would not load. Skip ahead, or switch imagery source in setup.
          </p>
        </div>
      ) : null}
    </div>
  );
}
