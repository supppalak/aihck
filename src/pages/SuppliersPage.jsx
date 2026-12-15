import { useEffect, useState } from "react";
import { ArrowRight, Plus, SearchX, SlidersHorizontal } from "lucide-react";
import { api } from "../api.js";
import {
  EmptyState,
  LoadingRows,
  RiskBadge,
  StatusBadge,
  formatDate,
} from "../components/common.jsx";

const emptyFilters = { search: "", category: "", risk: "", status: "" };

export default function SuppliersPage({ initialQuery, navigate, onAddSupplier, refreshKey }) {
  const [filters, setFilters] = useState({
    ...emptyFilters,
    search: initialQuery || "",
    category: initialQueryCategory(initialQuery),
    risk: initialQueryValue(initialQuery, "risk"),
    status: initialQueryValue(initialQuery, "status"),
  });
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.suppliers
      .list(filters)
      .then((data) => {
        if (active) {
          setSuppliers(data.suppliers);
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
  }, [filters, refreshKey]);

  const set = (key) => (event) =>
    setFilters((current) => ({ ...current, [key]: event.target.value }));

  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div className="page-stack">
      <header className="page-header page-header-actions">
        <div>
          <span className="section-kicker">Supplier register</span>
          <h1>All suppliers</h1>
          <p>Filter the portfolio, open a record, and trace its risk evidence.</p>
        </div>
        <button type="button" className="button button-primary" onClick={onAddSupplier}>
          <Plus size={17} strokeWidth={2} aria-hidden="true" />
          Add supplier
        </button>
      </header>

      <section className="panel filter-panel">
        <div className="filter-grid">
          <div className="filter-search">
            <label htmlFor="supplier-search">Search</label>
            <input
              id="supplier-search"
              type="search"
              value={filters.search}
              onChange={set("search")}
              placeholder="Name, registration number, location"
            />
          </div>
          <div className="filter-field">
            <label htmlFor="filter-category">Category</label>
            <select id="filter-category" value={filters.category} onChange={set("category")}>
              <option value="">All categories</option>
              <option>Raw materials</option>
              <option>Spare parts</option>
              <option>Electronic components</option>
              <option>Logistics</option>
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="filter-risk">Risk level</label>
            <select id="filter-risk" value={filters.risk} onChange={set("risk")}>
              <option value="">All risk levels</option>
              <option value="low">Low Risk</option>
              <option value="medium">Medium Risk</option>
              <option value="high">High Risk</option>
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="filter-status">Approval</label>
            <select id="filter-status" value={filters.status} onChange={set("status")}>
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="docs_requested">Docs requested</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
        <div className="filter-footer">
          <span className="filter-summary">
            <SlidersHorizontal size={14} strokeWidth={1.8} aria-hidden="true" />
            {loading ? "Loading..." : `${suppliers.length} supplier${suppliers.length === 1 ? "" : "s"} shown`}
          </span>
          {hasFilters ? (
            <button type="button" className="text-button" onClick={() => setFilters(emptyFilters)}>
              Clear filters
            </button>
          ) : null}
        </div>
      </section>

      <section className="panel">
        {error ? <p className="form-alert" role="alert">{error}</p> : null}
        {loading ? (
          <LoadingRows columns={6} rows={7} />
        ) : suppliers.length ? (
          <div className="table-wrap">
            <table className="data-table supplier-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Category</th>
                  <th>Risk</th>
                  <th>Approval</th>
                  <th>Updated</th>
                  <th><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((supplier) => (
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
                    <td>
                      {supplier.category}
                      <small>{supplier.location}</small>
                    </td>
                    <td><RiskBadge level={supplier.riskLevel} score={supplier.riskScore} /></td>
                    <td><StatusBadge status={supplier.approvalStatus} /></td>
                    <td>{formatDate(supplier.updatedAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="table-action"
                        onClick={() => navigate(`/suppliers/${supplier.id}`)}
                        aria-label={`Open ${supplier.name}`}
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
            title={hasFilters ? "No suppliers match these filters" : "No suppliers yet"}
            description={
              hasFilters
                ? "Try a different search term or clear the filters."
                : "Register your first supplier to begin the due diligence workflow."
            }
            action={
              hasFilters ? (
                <button type="button" className="button button-secondary" onClick={() => setFilters(emptyFilters)}>
                  Clear filters
                </button>
              ) : (
                <button type="button" className="button button-primary" onClick={onAddSupplier}>
                  Add supplier
                </button>
              )
            }
          />
        )}
      </section>
    </div>
  );
}

function initialQueryValue(query, key) {
  if (!query) return "";
  const params = new URLSearchParams(query);
  return params.get(key) || "";
}

function initialQueryCategory(query) {
  return initialQueryValue(query, "category");
}
