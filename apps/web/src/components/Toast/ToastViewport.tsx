import clsx from "clsx";
import { useEffect } from "react";

import { Icon, type IconName } from "../Icon/Icon";
import styles from "./ToastViewport.module.css";
import { useToastStore, type Toast, type ToastTone } from "./toastStore";

const TONE_ICON: Record<ToastTone, IconName> = {
  neutral: "info",
  near: "check",
  far: "close",
};

export function ToastViewport() {
  const toasts = useToastStore((state) => state.toasts);

  if (toasts.length === 0) return null;

  return (
    <div className={styles.viewport} role="status" aria-live="polite">
      {toasts.map((toast) => (
        <ToastRow key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

function ToastRow({ toast }: { toast: Toast }) {
  const dismiss = useToastStore((state) => state.dismiss);

  useEffect(() => {
    const timer = setTimeout(() => dismiss(toast.id), toast.durationMs);
    return () => clearTimeout(timer);
  }, [dismiss, toast.id, toast.durationMs]);

  return (
    <div className={clsx(styles.toast, styles[toast.tone])}>
      <Icon name={TONE_ICON[toast.tone]} size={14} className={styles.icon} />
      <span className={styles.message}>{toast.message}</span>
      <button
        type="button"
        className={styles.dismiss}
        onClick={() => dismiss(toast.id)}
        aria-label="Dismiss"
      >
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}
