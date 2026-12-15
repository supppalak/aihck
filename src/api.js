import { demoApi, isDemoMode } from "./demoApi.js";

async function request(path, { method = "GET", body } = {}) {
  if (isDemoMode) {
    return demoApi(path, { method, body });
  }

  const response = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    const error = new Error(data.error || "Request failed.");
    error.status = response.status;
    error.fields = data.fields || {};
    throw error;
  }
  return data;
}

export const api = {
  isDemoMode,
  auth: {
    me: () => request("/auth/me"),
    login: (credentials) => request("/auth/login", { method: "POST", body: credentials }),
    logout: () => request("/auth/logout", { method: "POST" }),
  },
  dashboard: () => request("/dashboard"),
  suppliers: {
    list: (filters = {}) => {
      const query = new URLSearchParams(
        Object.entries(filters).filter(([, value]) => value),
      );
      const suffix = query.toString();
      return request(`/suppliers${suffix ? `?${suffix}` : ""}`);
    },
    get: (id) => request(`/suppliers/${id}`),
    create: (values) => request("/suppliers", { method: "POST", body: values }),
    update: (id, values) => request(`/suppliers/${id}`, { method: "PUT", body: values }),
    decide: (id, values) =>
      request(`/suppliers/${id}/decision`, { method: "POST", body: values }),
  },
  admin: {
    users: () => request("/users"),
    createUser: (values) => request("/users", { method: "POST", body: values }),
    audit: () => request("/audit"),
  },
};
