import { create } from "zustand";

export type ToastTone = "neutral" | "near" | "far";

export interface Toast {
  readonly id: number;
  readonly message: string;
  readonly tone: ToastTone;
  readonly durationMs: number;
}

interface ToastState {
  toasts: Toast[];
  push: (message: string, options?: { tone?: ToastTone; durationMs?: number }) => number;
  dismiss: (id: number) => void;
  clear: () => void;
}

let nextId = 1;

/**
 * Transient messages.
 *
 * Kept in its own tiny store so anything, including code outside React, can
 * raise a message without threading a callback through the component tree.
 */
export const useToastStore = create<ToastState>((set) => ({
  toasts: [],

  push: (message, options) => {
    const id = nextId++;
    const toast: Toast = {
      id,
      message,
      tone: options?.tone ?? "neutral",
      durationMs: options?.durationMs ?? 4200,
    };

    set((state) => ({ toasts: [...state.toasts, toast].slice(-4) }));
    return id;
  },

  dismiss: (id) =>
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),

  clear: () => set({ toasts: [] }),
}));

/** Convenience for raising a message from anywhere, React or not. */
export const toast = {
  show: (message: string, tone: ToastTone = "neutral") =>
    useToastStore.getState().push(message, { tone }),
  problem: (message: string) => useToastStore.getState().push(message, { tone: "far" }),
  good: (message: string) => useToastStore.getState().push(message, { tone: "near" }),
};
