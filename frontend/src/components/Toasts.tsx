import { AlertTriangle, CheckCircle2, ExternalLink, Info, X } from "lucide-react";
import type { ToastMessage } from "../types";

interface ToastsProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

export function Toasts({ toasts, onDismiss }: ToastsProps) {
  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast toast--${toast.kind}`}
          role={toast.kind === "error" ? "alert" : "status"}
        >
          <span className="toast__icon" aria-hidden="true">
            {toast.kind === "success" ? (
              <CheckCircle2 size={18} />
            ) : toast.kind === "error" ? (
              <AlertTriangle size={18} />
            ) : (
              <Info size={18} />
            )}
          </span>
          <div className="toast__body">
            <strong>{toast.title}</strong>
            {toast.message && <p>{toast.message}</p>}
            {toast.href && (
              <a href={toast.href} target="_blank" rel="noreferrer noopener">
                {toast.linkLabel ?? "View on explorer"}
                <ExternalLink size={12} aria-hidden="true" />
              </a>
            )}
          </div>
          <button
            type="button"
            className="toast__close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
