import clsx from "clsx";
import { useEffect, useRef, type ReactNode } from "react";

import { Icon } from "../Icon/Icon";
import { Display } from "../Text/Text";
import styles from "./Dialog.module.css";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Rendered in a bar along the bottom, right aligned. */
  footer?: ReactNode;
  wide?: boolean;
  /** Hides the close control for dialogs that demand a decision. */
  required?: boolean;
  children: ReactNode;
}

/**
 * A modal built on the native dialog element.
 *
 * The platform already provides the hard parts, focus trapping, restoring focus
 * on close, inert background content and the top layer, so reimplementing them
 * would only be a chance to get them wrong.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  footer,
  wide = false,
  required = false,
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    // Escape fires `cancel`; intercept it so React state stays the source of
    // truth rather than the element closing itself behind our back.
    const handleCancel = (event: Event): void => {
      event.preventDefault();
      if (!required) onClose();
    };
    const handleClose = (): void => {
      if (open) onClose();
    };

    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("close", handleClose);
    return () => {
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("close", handleClose);
    };
  }, [onClose, open, required]);

  return (
    <dialog
      ref={ref}
      className={clsx(styles.dialog, wide && styles.wide)}
      onClick={(event) => {
        // A click that lands on the element itself rather than its contents is
        // a click on the backdrop.
        if (!required && event.target === ref.current) onClose();
      }}
    >
      <div className={styles.header}>
        <div className={styles.heading}>
          <Display size="sm" as="h2">
            {title}
          </Display>
          {description ? <span className={styles.description}>{description}</span> : null}
        </div>
        {required ? null : (
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        )}
      </div>

      <div className={styles.body}>{children}</div>

      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </dialog>
  );
}
