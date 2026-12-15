import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  FileText,
  Info,
  Pencil,
  ShieldCheck,
  X,
} from "lucide-react";
import { api } from "../api.js";
import RiskPanel from "../components/RiskPanel.jsx";
import {
  DocBadge,
  LoadingRows,
  RiskBadge,
  StatusBadge,
  docMeta,
  formatDateTime,
  formatMoney,
  humanize,
} from "../components/common.jsx";

export default function SupplierDetailPage({ id, user, navigate, onEdit, onRefresh, refreshKey, showToast }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [decisionError, setDecisionError] = useState("");
  const [submitting, setSubmitting] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.suppliers
      .get(id)
      .then((data) => {
        if (active) {
          setDetail(data);
          setNote(data.supplier.decisionNote || "");
          setError("");
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, refreshKey]);

  const decide = async (action) => {
    setDecisionError("");
    setSubmitting(action);
    try {
      await api.suppliers.decide(id, { action, note });
      showToast({
        tone: "success",
        message:
          action === "approve"
            ? "Supplier approved. Decision recorded."
            : action === "reject"
              ? "Supplier rejected. Decision recorded."
              : "Document request sent and recorded.",
      });
      onRefresh();
    } catch (requestError) {
      setDecisionError(requestError.message);
      showToast({ tone: "error", message: requestError.message });
    } finally {
      setSubmitting("");
    }
  };

  if (loading) {
    return (
      <div className="page-stack">
        <div className="panel"><LoadingRows columns={4} rows={6} /></div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="page-stack">
        <div className="panel empty-state">
          <h3>Supplier unavailable</h3>
          <p>{error || "This record could not be loaded."}</p>
          <button type="button" className="button button-secondary" onClick={() => navigate("/suppliers")}>
            Back to register
          </button>
        </div>
      </div>
    );
  }

  const { supplier, decisions } = detail;
  const documents = [
    ["GST registration", supplier.gstStatus],
    ["Business licence", supplier.businessLicenseStatus],
    [supplier.certificationName, supplier.certificationStatus],
  ];

  return (
    <div className="page-stack">
      <button type="button" className="back-link" onClick={() => navigate("/suppliers")}>
        <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
        Back to supplier register
      </button>

      <header className="detail-header">
        <div>
          <div className="detail-badges">
            <RiskBadge level={supplier.riskLevel} score={supplier.riskScore} />
            <StatusBadge status={supplier.approvalStatus} />
          </div>
          <h1>{supplier.name}</h1>
          <p>
            {supplier.category}, {supplier.location}, {supplier.registrationNumber}
          </p>
        </div>
        <button type="button" className="button button-secondary" onClick={() => onEdit(supplier)}>
          <Pencil size={16} strokeWidth={1.9} aria-hidden="true" />
          Edit evidence
        </button>
      </header>

      <div className="detail-grid">
        <div className="detail-main">
          <section className="panel detail-section">
            <div className="panel-header compact">
              <div>
                <h2>Business profile</h2>
                <p>Core registration and contact details.</p>
              </div>
            </div>
            <dl className="detail-facts">
              <div><dt>Contact</dt><dd>{supplier.contactName}</dd></div>
              <div><dt>Email</dt><dd>{supplier.contactEmail}</dd></div>
              <div><dt>Phone</dt><dd>{supplier.contactPhone}</dd></div>
              <div><dt>GST number</dt><dd>{supplier.gstNumber}</dd></div>
              <div><dt>Annual spend</dt><dd>{formatMoney(supplier.annualSpend)}</dd></div>
              <div><dt>Registered</dt><dd>{formatDateTime(supplier.createdAt)}</dd></div>
            </dl>
          </section>

          <section className="panel detail-section">
            <div className="panel-header compact">
              <div>
                <h2>Document verification</h2>
                <p>Mandatory evidence recorded against this supplier.</p>
              </div>
            </div>
            <div className="document-list">
              {documents.map(([label, status]) => (
                <div className="document-row" key={label}>
                  <span className="document-icon" aria-hidden="true"><FileText size={17} strokeWidth={1.8} /></span>
                  <strong>{label}</strong>
                  <DocBadge status={status} />
                </div>
              ))}
            </div>
          </section>

          <section className="panel detail-section">
            <div className="panel-header compact">
              <div>
                <h2>Assessment evidence</h2>
                <p>Used by the risk engine on every save.</p>
              </div>
            </div>
            <dl className="detail-facts assessment-facts">
              <div><dt>Delivery capability</dt><dd>{humanize(supplier.deliveryCapability)}</dd></div>
              <div><dt>On-time delivery</dt><dd>{supplier.onTimeDelivery}%</dd></div>
              <div><dt>Quality rating</dt><dd>{Number(supplier.qualityRating).toFixed(1)} / 5</dd></div>
              <div><dt>Quality complaints</dt><dd>{supplier.qualityComplaints}</dd></div>
              <div><dt>Financial stability</dt><dd>{humanize(supplier.financialStability)}</dd></div>
              <div><dt>Compliance</dt><dd>{humanize(supplier.complianceStatus)}</dd></div>
            </dl>
          </section>

          <section className="panel detail-section">
            <div className="panel-header compact">
              <div>
                <h2>Decision history</h2>
                <p>Every recorded decision remains attributable.</p>
              </div>
            </div>
            {decisions.length ? (
              <ul className="decision-list">
                {decisions.map((entry) => (
                  <li key={entry.id}>
                    <span className={`decision-icon decision-${entry.action}`} aria-hidden="true">
                      {entry.action === "reject" ? <X size={15} strokeWidth={2} /> : <Check size={15} strokeWidth={2} />}
                    </span>
                    <span>
                      <strong>{humanize(entry.action)}</strong>
                      <small>{entry.note || "No note recorded."}</small>
                    </span>
                    <time>
                      {entry.decidedByName || "Team member"}
                      <br />
                      {formatDateTime(entry.decidedAt)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted-copy">No decision has been recorded for this supplier yet.</p>
            )}
          </section>
        </div>

        <div className="detail-side">
          <div className="panel risk-panel-wrap">
            <RiskPanel supplier={supplier} />
          </div>

          <section className="panel decision-panel">
            <div className="panel-header compact">
              <div>
                <h2>Approval decision</h2>
                <p>Only procurement managers can record a decision.</p>
              </div>
            </div>
            {user.role === "manager" ? (
              <>
                <div className="field">
                  <label htmlFor="decision-note">Decision note</label>
                  <textarea
                    id="decision-note"
                    rows={3}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Add context for approval, rejection or document request"
                  />
                </div>
                {decisionError ? <p className="form-alert" role="alert">{decisionError}</p> : null}
                {supplier.riskLevel === "high" ? (
                  <p className="inline-note">
                    <Info size={14} strokeWidth={1.8} aria-hidden="true" />
                    High-risk approval requires an override note of at least 8 characters.
                  </p>
                ) : null}
                <div className="decision-actions">
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={Boolean(submitting)}
                    onClick={() => decide("approve")}
                  >
                    <ShieldCheck size={16} strokeWidth={1.9} aria-hidden="true" />
                    {submitting === "approve" ? "Approving..." : "Approve"}
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={Boolean(submitting)}
                    onClick={() => decide("request_docs")}
                  >
                    {submitting === "request_docs" ? "Sending..." : "Request documents"}
                  </button>
                  <button
                    type="button"
                    className="button button-danger-quiet"
                    disabled={Boolean(submitting)}
                    onClick={() => decide("reject")}
                  >
                    {submitting === "reject" ? "Rejecting..." : "Reject"}
                  </button>
                </div>
              </>
            ) : (
              <p className="muted-copy">
                Administrator access manages user accounts and the audit trail. Switch to a manager account to record
                approval decisions.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
