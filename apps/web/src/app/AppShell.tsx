import { Outlet, useLocation } from "react-router-dom";

import { ToastViewport } from "~/components";

import styles from "./AppShell.module.css";

/**
 * The frame every screen renders inside.
 *
 * Deliberately thin. The game screen needs the full viewport with no chrome
 * competing for attention, so navigation lives inside each screen rather than
 * in a persistent bar that would sit on top of a panorama.
 */
export function AppShell() {
  const location = useLocation();

  return (
    <div className={styles.shell} data-route={location.pathname}>
      <Outlet />
      <ToastViewport />
    </div>
  );
}
