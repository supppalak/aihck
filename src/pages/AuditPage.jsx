import { useEffect, useState } from "react";
import { api } from "../api.js";
import { LoadingRows, formatDateTime, humanize } from "../components/common.jsx";

export default function AuditPage() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.admin
      .audit()
      .then((data) => {
        if (active) setEntries(data.entries);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="page-stack">
      <header className="page-header">
        <span className="section-kicker">Governance</span>
        <h1>Audit trail</h1>
        <p>A chronological record of supplier changes, decisions and account activity.</p>
      </header>

      <section className="panel">
        {loading ? (
          <LoadingRows columns={5} rows={7} />
        ) : entries.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Actor</th>
                  <th>Record</th>
                  <th>Details</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td><strong>{humanize(entry.action)}</strong></td>
                    <td>
                      <strong>{entry.actorName || "System"}</strong>
                      <small>{entry.actorRole || "system"}</small>
                    </td>
                    <td>{entry.entityType}{entry.entityId ? ` #${entry.entityId}` : ""}</td>
                    <td className="audit-details">{auditDetail(entry)}</td>
                    <td>{formatDateTime(entry.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted-copy">No audit entries recorded yet.</p>
        )}
      </section>
    </div>
  );
}

function auditDetail(entry) {
  const details = entry.details || {};
  if (details.message) return details.message;
  if (details.supplier) {
    return `${details.supplier}${details.risk ? ` · ${details.risk} (${details.score})` : ""}`;
  }
  if (details.email) return details.email;
  return "Recorded";
}
