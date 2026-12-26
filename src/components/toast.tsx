"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, Info, X } from "lucide-react";
import styles from "./toast.module.css";

type ToastTone = "success" | "error" | "info";
type Toast = { message: string; tone: ToastTone; closing?: boolean };
type ShowToast = (message: string, tone?: ToastTone) => void;

const ToastContext = createContext<ShowToast>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const showToast = useCallback<ShowToast>((message, tone = "success") => {
    setToast({ message, tone });
  }, []);
  const dismiss = useCallback(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setToast(current => {
      if (reducedMotion || !current) return null;
      return current.closing ? current : { ...current, closing: true };
    });
  }, []);

  useEffect(() => {
    if (!toast?.closing) return;
    // Keep the message mounted through the fade, without clearing a newer notification.
    const timer = window.setTimeout(() => {
      setToast(current => current === toast ? null : current);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <ToastViewport toast={toast} dismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastViewport({ toast, dismiss }: { toast: Toast | null; dismiss: () => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!toast || toast.closing || toast.tone === "error" || hovered || focused) return;
    const timer = window.setTimeout(dismiss, 6000);
    return () => window.clearTimeout(timer);
  }, [dismiss, focused, hovered, toast]);

  const Icon = toast?.tone === "error" ? CircleAlert : toast?.tone === "info" ? Info : CheckCircle2;
  return (
    <div className={styles.viewport} data-tone={toast?.tone} data-closing={toast?.closing}
      onPointerEnter={(event) => setHovered(event.pointerType === "mouse")}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      <div className={styles.announcement} role="status" aria-atomic="true">
        {toast && toast.tone !== "error" && <><Icon size={19} aria-hidden="true" />{toast.message}</>}
      </div>
      <div className={styles.announcement} role="alert" aria-atomic="true">
        {toast?.tone === "error" && <><Icon size={19} aria-hidden="true" />{toast.message}</>}
      </div>
      {toast && <button className={styles.dismiss} type="button" aria-label="Dismiss notification" disabled={toast.closing} onClick={() => {
        setHovered(false);
        setFocused(false);
        dismiss();
      }}><X size={17} aria-hidden="true" /></button>}
    </div>
  );
}
