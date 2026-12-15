import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { rmSync } from "node:fs";

const dbPath = `/tmp/praman-api-test-${process.pid}.sqlite`;
rmSync(dbPath, { force: true });
rmSync(`${dbPath}-wal`, { force: true });
rmSync(`${dbPath}-shm`, { force: true });
process.env.DB_PATH = dbPath;
process.env.PRAMAN_NO_LISTEN = "1";

const { appHandler } = await import("./index.mjs");

function request(method, path, { body, cookie } = {}) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  req.method = method;
  req.url = path;
  req.headers = {
    host: "localhost:4173",
    "content-type": "application/json",
    ...(cookie ? { cookie: `praman_session=${cookie}` } : {}),
  };
  req.socket = { remoteAddress: "127.0.0.1", encrypted: false };

  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 0,
      headers: {},
      setHeader(key, value) {
        this.headers[key.toLowerCase()] = value;
      },
      writeHead(status, headers = {}) {
        this.statusCode = status;
        for (const [key, value] of Object.entries(headers)) this.headers[key.toLowerCase()] = value;
      },
      end(chunk) {
        const raw = chunk ? chunk.toString("utf8") : "";
        let data = null;
        try {
          data = raw ? JSON.parse(raw) : null;
        } catch {
          data = raw;
        }
        resolve({ status: this.statusCode, headers: this.headers, data });
      },
    };

    appHandler(req, res).catch(reject);
  });
}

const sessionToken = (response) => {
  const cookie = response.headers["set-cookie"] || "";
  const match = cookie.match(/praman_session=([^;]+)/);
  assert.ok(match, "Expected a session cookie");
  return match[1];
};

const newSupplierBody = {
  name: "Integration Test Components",
  registrationNumber: "U28999MH2026PTC777001",
  contactName: "Ira Deshmukh",
  contactEmail: "ira@integrationtest.in",
  contactPhone: "+91 98220 77701",
  category: "Spare parts",
  location: "Pune, Maharashtra",
  gstNumber: "27AABCD7777A1Z5",
  annualSpend: 2500000,
  gstStatus: "verified",
  businessLicenseStatus: "verified",
  certificationName: "IATF 16949",
  certificationStatus: "verified",
  deliveryCapability: "meets",
  onTimeDelivery: 96,
  qualityRating: 4.8,
  qualityComplaints: 0,
  financialStability: "high",
  complianceStatus: "compliant",
};

test("authentication protects the dashboard and supports manager/admin roles", async () => {
  const unauthenticated = await request("GET", "/api/dashboard");
  assert.equal(unauthenticated.status, 401);

  const managerLogin = await request("POST", "/api/auth/login", {
    body: { email: "manager@praman.in", password: "Manager@2026" },
  });
  assert.equal(managerLogin.status, 200);
  assert.equal(managerLogin.data.user.role, "manager");

  const dashboard = await request("GET", "/api/dashboard", {
    cookie: sessionToken(managerLogin),
  });
  assert.equal(dashboard.status, 200);
  assert.ok(dashboard.data.counts.total >= 17);

  const adminLogin = await request("POST", "/api/auth/login", {
    body: { email: "admin@praman.in", password: "Admin@2026" },
  });
  assert.equal(adminLogin.status, 200);
  const adminCookie = sessionToken(adminLogin);

  const deniedUsers = await request("GET", "/api/users", { cookie: sessionToken(managerLogin) });
  assert.equal(deniedUsers.status, 403);

  const users = await request("GET", "/api/users", { cookie: adminCookie });
  assert.equal(users.status, 200);
  assert.equal(users.data.users.length, 2);

  const adminDecision = await request("POST", "/api/suppliers/1/decision", {
    cookie: adminCookie,
    body: { action: "reject", note: "Admin does not record approval decisions." },
  });
  assert.equal(adminDecision.status, 403);

  const weakOverride = await request("POST", "/api/suppliers/7/decision", {
    cookie: sessionToken(managerLogin),
    body: { action: "approve", note: "ok" },
  });
  assert.equal(weakOverride.status, 400);
  assert.ok(weakOverride.data.fields.note);
});

test("supplier registration, risk scoring and approval decisions use the real API", async () => {
  const login = await request("POST", "/api/auth/login", {
    body: { email: "manager@praman.in", password: "Manager@2026" },
  });
  const cookie = sessionToken(login);

  const invalid = await request("POST", "/api/suppliers", {
    cookie,
    body: { ...newSupplierBody, gstNumber: "SHORT" },
  });
  assert.equal(invalid.status, 400);
  assert.ok(invalid.data.fields.gstNumber);

  const created = await request("POST", "/api/suppliers", {
    cookie,
    body: newSupplierBody,
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.supplier.riskLevel, "low");
  assert.equal(created.data.supplier.approvalStatus, "pending");
  const supplierId = created.data.supplier.id;

  const detail = await request("GET", `/api/suppliers/${supplierId}`, { cookie });
  assert.equal(detail.status, 200);
  assert.ok(detail.data.supplier.riskFactors.length > 0);

  const approved = await request("POST", `/api/suppliers/${supplierId}/decision`, {
    cookie,
    body: { action: "approve", note: "Approved after integration validation." },
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.data.supplier.approvalStatus, "approved");

  const history = await request("GET", `/api/suppliers/${supplierId}`, { cookie });
  assert.equal(history.data.decisions.length, 1);

  const duplicate = await request("POST", "/api/suppliers", { cookie, body: newSupplierBody });
  assert.equal(duplicate.status, 409);
});
