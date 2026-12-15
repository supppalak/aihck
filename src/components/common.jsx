import { useEffect } from "react";
import { AlertTriangle, CheckCircle2, Clock3, FileQuestion, X } from "lucide-react";

export const riskMeta = {
  low: { label: "Low Risk", className: "risk-low" },
  medium: { label: "Medium Risk", className: "risk-medium" },
  high: { label: "High Risk", className: "risk-high" },
};

export const statusMeta = {
  approved: { label: "Approved", className: "status-approved" },
  pending: { label: "Pending", className: "status-pending" },
  docs_requested: { label: "Docs requested", className: "status-docs" },
  rejected: { label: "Rejected", className: "status-rejected" },
};

export const docMeta = {
  verified: { label: "Verified", className: "doc-verified", Icon: CheckCircle2 },
  submitted: { label: "Submitted", className: "doc-submitted", Icon: Clock3 },
  missing: { label: "Missing", className: "doc-missing", Icon: FileQuestion },
};

export const formatMoney = (value) => {
  const amount = Number(value || 0);
  if (amount >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(1)} Cr`;
  if (amount >= 100_000) return `₹${(amount / 100_000).toFixed(1)} L`;
  return `₹${amount.toLocaleString("en-IN")}`;
};

export const formatDate = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export const formatDateTime = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
};

export const humanize = (value) =>
  String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());

export function RiskBadge({ level, score, compact = false }) {
  const meta = riskMeta[level] || riskMeta.medium;
  return (
    <span className={`badge ${meta.className}`}>
      {meta.label}
      {score !== undefined && !compact ? <span className="badge-score">{score}</span> : null}
    </span>
  );
}

export function StatusBadge({ status }) {
  const meta = statusMeta[status] || statusMeta.pending;
  return <span className={`badge ${meta.className}`}>{meta.label}</span>;
}

export function DocBadge({ status }) {
  const meta = docMeta[status] || docMeta.missing;
  const { Icon } = meta;
  return (
    <span className={`doc-badge ${meta.className}`}>
      <Icon size={13} strokeWidth={2} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function Field({ label, hint, error, htmlFor, children, className = "" }) {
  return (
    <div className={`field ${className}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? (
        <span className="field-error" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="field-hint">{hint}</span>
      ) : null}
    </div>
  );
}

export function Modal({ title, description, onClose, children, footer, wide = false }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <div>
            <h2>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog">
            <X size={18} strokeWidth={1.8} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-footer">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        <AlertTriangle size={22} strokeWidth={1.6} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function LoadingRows({ columns = 5, rows = 5 }) {
  return (
    <div className="loading-rows" aria-label="Loading data" role="status">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div className="loading-row" key={rowIndex}>
          {Array.from({ length: columns }).map((__, columnIndex) => (
            <span
              className="loading-cell"
              key={columnIndex}
              style={{ width: `${50 + ((rowIndex * 13 + columnIndex * 17) % 40)}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(onDismiss, 4200);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;
  const Icon = toast.tone === "error" ? AlertTriangle : CheckCircle2;
  return (
    <div className={`toast toast-${toast.tone || "success"}`} role="status">
      <Icon size={18} strokeWidth={2} aria-hidden="true" />
      <span>{toast.message}</span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss notification">
        <X size={15} strokeWidth={2} />
      </button>
    </div>
  );
}
