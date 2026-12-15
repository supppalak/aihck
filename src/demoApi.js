import { assessRisk } from "../shared/risk.mjs";
import { buildDemoSuppliers, demoAccounts } from "./demoSeed.js";

export const isDemoMode =
  new URLSearchParams(window.location.search).has("demo") ||
  window.location.protocol === "file:";

const SUPPLIERS_KEY = "praman_demo_suppliers";
const SESSION_KEY = "praman_demo_session";
const AUDIT_KEY = "praman_demo_audit";
const DECISIONS_KEY = "praman_demo_decisions";

const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

const ensureSeed = () => {
  if (!localStorage.getItem(SUPPLIERS_KEY)) write(SUPPLIERS_KEY, buildDemoSuppliers());
  if (!localStorage.getItem(AUDIT_KEY)) {
    write(AUDIT_KEY, [
      {
        id: 1,
        action: "system_seed",
        entityType: "portfolio",
        entityId: null,
        actorName: "System",
        actorRole: "system",
        details: { message: "Demo supplier portfolio initialized." },
        createdAt: new Date().toISOString(),
      },
    ]);
  }
  if (!localStorage.getItem(DECISIONS_KEY)) write(DECISIONS_KEY, []);
};

const currentUser = () => {
  const id = Number(localStorage.getItem(SESSION_KEY));
  return demoAccounts.find((account) => account.id === id) || null;
};

const requireUser = (roles) => {
  const user = currentUser();
  if (!user) throw Object.assign(new Error("Please sign in to continue."), { status: 401 });
  if (roles && !roles.includes(user.role)) {
    throw Object.assign(new Error("You do not have access to this action."), { status: 403 });
  }
  return user;
};

const publicUser = ({ password, ...user }) => user;

const addAudit = (actor, action, entityType, entityId, details) => {
  const entries = read(AUDIT_KEY, []);
  entries.unshift({
    id: entries.length + 1,
    action,
    entityType,
    entityId,
    actorName: actor.name,
    actorRole: actor.role,
    details,
    createdAt: new Date().toISOString(),
  });
  write(AUDIT_KEY, entries.slice(0, 80));
};

const dashboard = (suppliers) => {
  const count = (predicate) => suppliers.filter(predicate).length;
  const counts = {
    total: suppliers.length,
    approved: count((item) => item.approvalStatus === "approved"),
    pending: count(
      (item) => item.approvalStatus === "pending" || item.approvalStatus === "docs_requested",
    ),
    highRisk: count((item) => item.riskLevel === "high"),
    lowRisk: count((item) => item.riskLevel === "low"),
    mediumRisk: count((item) => item.riskLevel === "medium"),
    rejected: count((item) => item.approvalStatus === "rejected"),
    docsRequested: count((item) => item.approvalStatus === "docs_requested"),
  };
  const actionQueue = suppliers
    .filter(
      (item) =>
        item.approvalStatus === "pending" ||
        item.approvalStatus === "docs_requested" ||
        (item.riskLevel === "high" && item.approvalStatus === "approved"),
    )
    .sort((a, b) => (a.riskLevel === "high" ? -1 : b.riskLevel === "high" ? 1 : b.riskScore - a.riskScore))
    .slice(0, 6);
  const categoryMap = new Map();
  for (const item of suppliers) {
    const current = categoryMap.get(item.category) || {
      category: item.category,
      total: 0,
      highRisk: 0,
      approved: 0,
    };
    current.total += 1;
    if (item.riskLevel === "high") current.highRisk += 1;
    if (item.approvalStatus === "approved") current.approved += 1;
    categoryMap.set(item.category, current);
  }
  return {
    counts,
    actionQueue,
    recent: suppliers.slice(0, 5),
    riskDistribution: [
      { level: "low", label: "Low Risk", count: counts.lowRisk },
      { level: "medium", label: "Medium Risk", count: counts.mediumRisk },
      { level: "high", label: "High Risk", count: counts.highRisk },
    ],
    categoryExposure: [...categoryMap.values()].sort((a, b) => b.highRisk - a.highRisk),
  };
};

export async function demoApi(path, { method, body } = {}) {
  ensureSeed();
  const [pathname, search = ""] = path.split("?");
  const suppliers = () => read(SUPPLIERS_KEY, []);
  const saveSuppliers = (value) => write(SUPPLIERS_KEY, value);

  if (pathname === "/auth/login" && method === "POST") {
    const account = demoAccounts.find(
      (item) => item.email === String(body.email || "").toLowerCase() && item.password === body.password,
    );
    if (!account) throw Object.assign(new Error("Email or password is incorrect."), { status: 401 });
    localStorage.setItem(SESSION_KEY, String(account.id));
    addAudit(publicUser(account), "login", "auth", account.id, { role: account.role });
    return { user: publicUser(account) };
  }
  if (pathname === "/auth/logout" && method === "POST") {
    localStorage.removeItem(SESSION_KEY);
    return { ok: true };
  }
  if (pathname === "/auth/me") {
    const user = currentUser();
    if (!user) throw Object.assign(new Error("Not signed in."), { status: 401 });
    return { user: publicUser(user) };
  }

  requireUser();

  if (pathname === "/dashboard") return dashboard(suppliers());

  if (pathname === "/suppliers" && method === "GET") {
    const params = new URLSearchParams(search);
    const searchTerm = (params.get("search") || "").toLowerCase();
    const category = params.get("category") || "";
    const risk = params.get("risk") || "";
    const status = params.get("status") || "";
    const filtered = suppliers().filter((item) => {
      const haystack = `${item.name} ${item.registrationNumber} ${item.contactName} ${item.location} ${item.gstNumber}`.toLowerCase();
      return (
        (!searchTerm || haystack.includes(searchTerm)) &&
        (!category || item.category === category) &&
        (!risk || item.riskLevel === risk) &&
        (!status || item.approvalStatus === status)
      );
    });
    return { suppliers: filtered };
  }

  if (pathname === "/suppliers" && method === "POST") {
    const user = requireUser();
    const risk = assessRisk(body);
    const item = {
      ...body,
      id: Math.max(0, ...suppliers().map((entry) => entry.id)) + 1,
      approvalStatus: "pending",
      decisionNote: null,
      decidedBy: null,
      decidedByName: null,
      decidedAt: null,
      createdBy: user.id,
      createdByName: user.name,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      riskScore: risk.score,
      riskLevel: risk.level,
      riskFactors: risk.factors,
      riskSummary: risk.summary,
      riskRecommendations: risk.recommendations,
      riskOverride: risk.override,
    };
    saveSuppliers([item, ...suppliers()]);
    addAudit(user, "supplier_created", "supplier", item.id, {
      supplier: item.name,
      risk: risk.level,
      score: risk.score,
    });
    return { supplier: item };
  }

  const supplierMatch = pathname.match(/^\/suppliers\/(\d+)$/);
  if (supplierMatch) {
    const id = Number(supplierMatch[1]);
    const item = suppliers().find((entry) => entry.id === id);
    if (!item) throw Object.assign(new Error("Supplier not found."), { status: 404 });

    if (method === "GET") {
      return {
        supplier: item,
        decisions: read(DECISIONS_KEY, []).filter((entry) => entry.supplierId === id),
      };
    }
    if (method === "PUT") {
      const user = requireUser();
      const risk = assessRisk(body);
      const updated = {
        ...item,
        ...body,
        riskScore: risk.score,
        riskLevel: risk.level,
        riskFactors: risk.factors,
        riskSummary: risk.summary,
        riskRecommendations: risk.recommendations,
        riskOverride: risk.override,
        updatedAt: new Date().toISOString(),
      };
      saveSuppliers(suppliers().map((entry) => (entry.id === id ? updated : entry)));
      addAudit(user, "supplier_updated", "supplier", id, {
        supplier: updated.name,
        risk: risk.level,
        score: risk.score,
      });
      return { supplier: updated };
    }
  }

  const decisionMatch = pathname.match(/^\/suppliers\/(\d+)\/decision$/);
  if (decisionMatch && method === "POST") {
    const user = requireUser(["manager"]);
    const id = Number(decisionMatch[1]);
    const current = suppliers().find((entry) => entry.id === id);
    if (!current) throw Object.assign(new Error("Supplier not found."), { status: 404 });
    const statusMap = { approve: "approved", reject: "rejected", request_docs: "docs_requested" };
    if (!statusMap[body.action]) throw new Error("Choose approve, reject or request documents.");
    if ((body.action !== "approve" || current.riskLevel === "high") && String(body.note || "").trim().length < 4) {
      throw new Error("Add a note for this decision.");
    }
    const updated = {
      ...current,
      approvalStatus: statusMap[body.action],
      decisionNote: body.note || null,
      decidedBy: user.id,
      decidedByName: user.name,
      decidedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveSuppliers(suppliers().map((entry) => (entry.id === id ? updated : entry)));
    const decisions = read(DECISIONS_KEY, []);
    decisions.unshift({
      id: decisions.length + 1,
      supplierId: id,
      action: body.action,
      note: body.note || null,
      decidedByName: user.name,
      decidedAt: updated.decidedAt,
    });
    write(DECISIONS_KEY, decisions);
    addAudit(user, `decision_${body.action}`, "supplier", id, {
      supplier: current.name,
      risk: current.riskLevel,
      score: current.riskScore,
      note: body.note || null,
    });
    return { supplier: updated };
  }

  if (pathname === "/users" && method === "GET") {
    requireUser(["admin"]);
    return { users: demoAccounts.map(publicUser).map((user) => ({ ...user, createdAt: null, lastLoginAt: null })) };
  }
  if (pathname === "/users" && method === "POST") {
    const actor = requireUser(["admin"]);
    const user = {
      id: Math.max(0, ...demoAccounts.map((entry) => entry.id)) + 1,
      name: body.name,
      email: String(body.email || "").toLowerCase(),
      role: body.role,
      title: body.title,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
    };
    demoAccounts.push({ ...user, password: body.password });
    addAudit(actor, "user_created", "user", user.id, { name: user.name, email: user.email, role: user.role });
    return { user };
  }
  if (pathname === "/audit" && method === "GET") {
    requireUser(["admin"]);
    return { entries: read(AUDIT_KEY, []) };
  }

  throw Object.assign(new Error("API route not found."), { status: 404 });
}
