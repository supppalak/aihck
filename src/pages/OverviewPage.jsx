import { ArrowRight, BadgeCheck, Building2, Clock3, Plus, ShieldAlert } from "lucide-react";
import {
  EmptyState,
  LoadingRows,
  RiskBadge,
  StatusBadge,
  formatDate,
} from "../components/common.jsx";
import { api } from "../api.js";

export default function OverviewPage({ user, data, loading, navigate, onAddSupplier }) {
  const firstName = user.name.split(" ")[0];
  const counts = data?.counts || {
    total: 0,
    approved: 0,
    pending: 0,
    highRisk: 0,
  };
  const metrics = [
    {
      label: "Total suppliers",
      value: counts.total,
      caption: "Active in register",
      Icon: Building2,
      tone: "neutral",
    },
    {
      label: "Approved",
      value: counts.approved,
      caption: `${counts.total ? Math.round((counts.approved / counts.total) * 100) : 0}% of register`,
      Icon: BadgeCheck,
      tone: "positive",
    },
    {
      label: "Pending review",
      value: counts.pending,
      caption: `${counts.docsRequested || 0} awaiting documents`,
      Icon: Clock3,
      tone: "warning",
    },
    {
      label: "High risk",
      value: counts.highRisk,
      caption: "Requires attention",
      Icon: ShieldAlert,
      tone: "critical",
    },
  ];

  return (
    <div className="page-stack">
      <header className="page-header page-header-actions">
        <div>
          <span className="section-kicker">Overview</span>
          <h1>Welcome, {firstName}</h1>
          <p>
            {counts.pending} supplier{counts.pending === 1 ? "" : "s"} need a decision. {counts.highRisk} carry high risk.
          </p>
        </div>
        <button type="button" className="button button-primary" onClick={onAddSupplier}>
          <Plus size={17} strokeWidth={2} aria-hidden="true" />
          Add supplier
        </button>
      </header>

      {loading ? (
        <>
          <div className="metric-strip">
            {metrics.map((metric) => (
              <div className="metric-cell metric-loading" key={metric.label}>
                <span className="skeleton-line short" />
                <span className="skeleton-line tall" />
                <span className="skeleton-line" />
              </div>
            ))}
          </div>
          <div className="panel"><LoadingRows columns={5} rows={5} /></div>
        </>
      ) : (
        <>
          <div className="metric-strip">
            {metrics.map(({ label, value, caption, Icon, tone }) => (
              <div className={`metric-cell metric-${tone}`} key={label}>
                <div className="metric-top">
                  <span>{label}</span>
                  <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <strong>{value}</strong>
                <small>{caption}</small>
              </div>
            ))}
          </div>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Needs a decision</h2>
                <p>Pending reviews, document requests and high-risk approvals, ordered by exposure.</p>
              </div>
              <button type="button" className="text-button" onClick={() => navigate("/suppliers?status=pending")}>
                View register
                <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            {data.actionQueue.length ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Supplier</th>
                      <th>Category</th>
                      <th>Risk</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.actionQueue.map((supplier) => (
                      <tr key={supplier.id}>
                        <td>
                          <button
                            type="button"
                            className="table-primary-link"
                            onClick={() => navigate(`/suppliers/${supplier.id}`)}
                          >
                            {supplier.name}
                          </button>
                          <small>{supplier.registrationNumber}</small>
                        </td>
                        <td>{supplier.category}</td>
                        <td><RiskBadge level={supplier.riskLevel} score={supplier.riskScore} /></td>
                        <td><StatusBadge status={supplier.approvalStatus} /></td>
                        <td>{formatDate(supplier.createdAt)}</td>
                        <td>
                          <button
                            type="button"
                            className="table-action"
                            onClick={() => navigate(`/suppliers/${supplier.id}`)}
                            aria-label={`Review ${supplier.name}`}
                          >
                            <ArrowRight size={16} strokeWidth={2} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="The decision queue is clear"
                description="New supplier submissions and document requests will appear here."
              />
            )}
          </section>

          <div className="overview-grid">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Risk distribution</h2>
                  <p>Current classification across the register.</p>
                </div>
              </div>
              <div className="risk-distribution">
                <div className="stacked-risk" aria-hidden="true">
                  {data.riskDistribution.map((item) => (
                    <span
                      key={item.level}
                      className={`stack-segment stack-${item.level}`}
                      style={{ width: `${counts.total ? (item.count / counts.total) * 100 : 0}%` }}
                    />
                  ))}
                </div>
                <div className="risk-legend">
                  {data.riskDistribution.map((item) => (
                    <div key={item.level}>
                      <span className={`legend-swatch stack-${item.level}`} />
                      <span>{item.label}</span>
                      <strong>{item.count}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Exposure by category</h2>
                  <p>High-risk suppliers against total suppliers.</p>
                </div>
              </div>
              <ul className="exposure-list">
                {data.categoryExposure.map((item) => (
                  <li key={item.category}>
                    <span className="exposure-label">{item.category}</span>
                    <span className="exposure-counts">
                      <strong>{item.highRisk}</strong> high / {item.total} total
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Recently updated</h2>
                <p>Latest evidence and decision changes.</p>
              </div>
              <button type="button" className="text-button" onClick={() => navigate("/suppliers")}>
                All suppliers
                <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div className="recent-list">
              {data.recent.map((supplier) => (
                <button
                  type="button"
                  className="recent-item"
                  key={supplier.id}
                  onClick={() => navigate(`/suppliers/${supplier.id}`)}
                >
                  <span>
                    <strong>{supplier.name}</strong>
                    <small>{supplier.location}</small>
                  </span>
                  <RiskBadge level={supplier.riskLevel} compact />
                  <StatusBadge status={supplier.approvalStatus} />
                  <time>{formatDate(supplier.updatedAt)}</time>
                  <ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
