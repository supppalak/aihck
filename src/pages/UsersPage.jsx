import { useEffect, useState } from "react";
import { Plus, ShieldCheck, UserRound } from "lucide-react";
import { api } from "../api.js";
import UserFormModal from "../components/UserFormModal.jsx";
import { LoadingRows, formatDate } from "../components/common.jsx";

export default function UsersPage({ onRefresh, refreshKey, showToast }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    api.admin
      .users()
      .then((data) => {
        if (active) setUsers(data.users);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const createUser = async (values) => {
    setSubmitting(true);
    try {
      await api.admin.createUser(values);
      setModalOpen(false);
      onRefresh();
      showToast({ tone: "success", message: "Team account created." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-stack">
      <header className="page-header page-header-actions">
        <div>
          <span className="section-kicker">Access control</span>
          <h1>Team accounts</h1>
          <p>Separate operational approvals from governance and audit responsibilities.</p>
        </div>
        <button type="button" className="button button-primary" onClick={() => setModalOpen(true)}>
          <Plus size={17} strokeWidth={2} aria-hidden="true" />
          Create account
        </button>
      </header>

      <section className="panel">
        {loading ? (
          <LoadingRows columns={5} rows={4} />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Title</th>
                  <th>Last sign-in</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <span className="person-cell">
                        <span className="person-avatar" aria-hidden="true">
                          {user.role === "admin" ? <ShieldCheck size={15} strokeWidth={1.9} /> : <UserRound size={15} strokeWidth={1.9} />}
                        </span>
                        <span>
                          <strong>{user.name}</strong>
                          <small>{user.email}</small>
                        </span>
                      </span>
                    </td>
                    <td><span className={`badge ${user.role === "admin" ? "status-docs" : "status-approved"}`}>{user.role}</span></td>
                    <td>{user.title}</td>
                    <td>{formatDate(user.lastLoginAt)}</td>
                    <td>{formatDate(user.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modalOpen ? (
        <UserFormModal onClose={() => setModalOpen(false)} onSubmit={createUser} submitting={submitting} />
      ) : null}
    </div>
  );
}
