import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync } from "node:fs";
import { stat } from "node:fs/promises";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { assessRisk } from "../shared/risk.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DIST_DIR = join(ROOT, "dist");
const DATA_DIR = join(ROOT, "data");
const DB_PATH = process.env.DB_PATH || join(DATA_DIR, "praman.sqlite");
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "0.0.0.0";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

if (DB_PATH !== ":memory:") mkdirSync(dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");

const ENUMS = {
  category: ["Raw materials", "Spare parts", "Electronic components", "Logistics"],
  status: ["pending", "approved", "rejected", "docs_requested"],
  risk: ["low", "medium", "high"],
  docStatus: ["missing", "submitted", "verified"],
  deliveryCapability: ["cannot_meet", "conditional", "meets"],
  financialStability: ["low", "moderate", "high"],
  complianceStatus: ["non_compliant", "partial", "compliant"],
  decision: ["approve", "reject", "request_docs"],
  role: ["manager", "admin"],
};

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

const loginAttempts = new Map();

class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hashHex] = String(stored || "").split(":");
  if (!salt || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const sessionHash = (token) => createHash("sha256").update(token).digest("hex");
const nowIso = () => new Date().toISOString();
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('manager', 'admin')),
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      registration_number TEXT NOT NULL UNIQUE,
      contact_name TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      gst_number TEXT NOT NULL,
      annual_spend INTEGER NOT NULL DEFAULT 0,
      gst_status TEXT NOT NULL,
      business_license_status TEXT NOT NULL,
      certification_name TEXT NOT NULL,
      certification_status TEXT NOT NULL,
      delivery_capability TEXT NOT NULL,
      on_time_delivery INTEGER NOT NULL,
      quality_rating REAL NOT NULL,
      quality_complaints INTEGER NOT NULL DEFAULT 0,
      financial_stability TEXT NOT NULL,
      compliance_status TEXT NOT NULL,
      approval_status TEXT NOT NULL DEFAULT 'pending',
      decision_note TEXT,
      decided_by INTEGER REFERENCES users(id),
      decided_at TEXT,
      risk_score INTEGER NOT NULL,
      risk_level TEXT NOT NULL,
      risk_payload TEXT NOT NULL,
      created_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS decisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      note TEXT,
      decided_by INTEGER NOT NULL REFERENCES users(id),
      decided_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details TEXT,
      created_at TEXT NOT NULL
    );
  `);

  seedUsers();
  seedSuppliers();
}

function seedUsers() {
  const count = Number(db.prepare("SELECT COUNT(*) AS count FROM users").get().count);
  if (count > 0) return;

  const insert = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, title, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insert.run(
    "Ananya Deshmukh",
    "manager@praman.in",
    hashPassword("Manager@2026"),
    "manager",
    "Procurement Manager",
    daysAgo(180),
  );
  insert.run(
    "Rohan Mehta",
    "admin@praman.in",
    hashPassword("Admin@2026"),
    "admin",
    "Supplier Governance Administrator",
    daysAgo(180),
  );
}

const supplierSeed = [
  {
    name: "Kalyani Precision Stampings",
    registrationNumber: "U29253PN2009PTC134821",
    contactName: "Meera Kulkarni",
    contactEmail: "meera@kalyani-stampings.in",
    contactPhone: "+91 98220 41872",
    category: "Spare parts",
    location: "Pune, Maharashtra",
    gstNumber: "27AABCK1234F1Z5",
    annualSpend: 8400000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "IATF 16949",
    certificationStatus: "verified",
    deliveryCapability: "meets",
    onTimeDelivery: 96,
    qualityRating: 4.7,
    qualityComplaints: 0,
    financialStability: "high",
    complianceStatus: "compliant",
    approvalStatus: "approved",
    decisionNote: "Verified audit evidence and strong delivery performance.",
    age: 124,
  },
  {
    name: "Trident Circuit Systems",
    registrationNumber: "U31900KA2011PTC058414",
    contactName: "Naveen Rao",
    contactEmail: "naveen@tridentcircuits.in",
    contactPhone: "+91 98860 27314",
    category: "Electronic components",
    location: "Bengaluru, Karnataka",
    gstNumber: "29AABCT4321L1Z3",
    annualSpend: 11200000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "IATF 16949",
    certificationStatus: "verified",
    deliveryCapability: "meets",
    onTimeDelivery: 94,
    qualityRating: 4.5,
    qualityComplaints: 0,
    financialStability: "high",
    complianceStatus: "compliant",
    approvalStatus: "approved",
    decisionNote: "Approved under the standard supplier assurance route.",
    age: 98,
  },
  {
    name: "Deccan Polycast Industries",
    registrationNumber: "U27100TG2014PTC092601",
    contactName: "Sana Qureshi",
    contactEmail: "sana@deccanpolycast.in",
    contactPhone: "+91 90000 61528",
    category: "Raw materials",
    location: "Hyderabad, Telangana",
    gstNumber: "36AABCD7612M1Z9",
    annualSpend: 6300000,
    gstStatus: "verified",
    businessLicenseStatus: "submitted",
    certificationName: "ISO 9001",
    certificationStatus: "verified",
    deliveryCapability: "conditional",
    onTimeDelivery: 84,
    qualityRating: 3.8,
    qualityComplaints: 1,
    financialStability: "moderate",
    complianceStatus: "partial",
    approvalStatus: "pending",
    age: 74,
  },
  {
    name: "Shakti Wiring Systems",
    registrationNumber: "U31909TN2010PTC077145",
    contactName: "Harini Subramanian",
    contactEmail: "harini@shaktiwiring.in",
    contactPhone: "+91 98405 70936",
    category: "Electronic components",
    location: "Chennai, Tamil Nadu",
    gstNumber: "33AABCS9087Q1Z1",
    annualSpend: 7900000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "IATF 16949",
    certificationStatus: "submitted",
    deliveryCapability: "meets",
    onTimeDelivery: 91,
    qualityRating: 4.2,
    qualityComplaints: 0,
    financialStability: "moderate",
    complianceStatus: "compliant",
    approvalStatus: "docs_requested",
    decisionNote: "Upload the current IATF 16949 verification evidence.",
    age: 59,
  },
  {
    name: "Nandi Elastomers",
    registrationNumber: "U25209KA2016PTC094731",
    contactName: "Prakash Gowda",
    contactEmail: "prakash@nandielastomers.in",
    contactPhone: "+91 97400 38219",
    category: "Raw materials",
    location: "Mysuru, Karnataka",
    gstNumber: "29AABCN2309H1Z8",
    annualSpend: 4700000,
    gstStatus: "submitted",
    businessLicenseStatus: "verified",
    certificationName: "ISO 9001",
    certificationStatus: "submitted",
    deliveryCapability: "conditional",
    onTimeDelivery: 82,
    qualityRating: 3.4,
    qualityComplaints: 2,
    financialStability: "moderate",
    complianceStatus: "partial",
    approvalStatus: "pending",
    age: 46,
  },
  {
    name: "Astra Metalworks",
    registrationNumber: "U27200JH2012PTC016922",
    contactName: "Ritika Prasad",
    contactEmail: "ritika@astrametalworks.in",
    contactPhone: "+91 94310 55402",
    category: "Raw materials",
    location: "Jamshedpur, Jharkhand",
    gstNumber: "20AABCA5120G1Z7",
    annualSpend: 9200000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "ISO 9001",
    certificationStatus: "verified",
    deliveryCapability: "meets",
    onTimeDelivery: 88,
    qualityRating: 3.7,
    qualityComplaints: 1,
    financialStability: "moderate",
    complianceStatus: "compliant",
    approvalStatus: "approved",
    decisionNote: "Approved with routine quality monitoring.",
    age: 41,
  },
  {
    name: "Pinnacle Sealing Technologies",
    registrationNumber: "U25199GJ2015PTC083270",
    contactName: "Devang Shah",
    contactEmail: "devang@pinnacleseals.in",
    contactPhone: "+91 98250 19462",
    category: "Spare parts",
    location: "Ahmedabad, Gujarat",
    gstNumber: "24AABCP8701E1Z4",
    annualSpend: 3800000,
    gstStatus: "submitted",
    businessLicenseStatus: "submitted",
    certificationName: "IATF 16949",
    certificationStatus: "missing",
    deliveryCapability: "conditional",
    onTimeDelivery: 78,
    qualityRating: 3.1,
    qualityComplaints: 3,
    financialStability: "low",
    complianceStatus: "partial",
    approvalStatus: "docs_requested",
    decisionNote: "IATF 16949 certificate and updated quality plan are required.",
    age: 33,
  },
  {
    name: "Chola Brake Linings",
    registrationNumber: "U34300TN2008PTC068992",
    contactName: "Karthik Vel",
    contactEmail: "karthik@cholabrakes.in",
    contactPhone: "+91 98410 83204",
    category: "Spare parts",
    location: "Chennai, Tamil Nadu",
    gstNumber: "33AABCC6548R1Z6",
    annualSpend: 6900000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "IATF 16949",
    certificationStatus: "verified",
    deliveryCapability: "meets",
    onTimeDelivery: 86,
    qualityRating: 4.3,
    qualityComplaints: 0,
    financialStability: "moderate",
    complianceStatus: "compliant",
    approvalStatus: "approved",
    decisionNote: "Approved for the scheduled requirement.",
    age: 27,
  },
  {
    name: "Indus Battery Systems",
    registrationNumber: "U31401PN2017PTC102208",
    contactName: "Aditi Joshi",
    contactEmail: "aditi@indusbattery.in",
    contactPhone: "+91 98600 74318",
    category: "Electronic components",
    location: "Pune, Maharashtra",
    gstNumber: "27AABCI3419D1Z2",
    annualSpend: 5600000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "IATF 16949",
    certificationStatus: "submitted",
    deliveryCapability: "conditional",
    onTimeDelivery: 74,
    qualityRating: 2.9,
    qualityComplaints: 2,
    financialStability: "low",
    complianceStatus: "partial",
    approvalStatus: "pending",
    age: 24,
  },
  {
    name: "Anant Polymers",
    registrationNumber: "U24100GJ2013PTC075818",
    contactName: "Bhavesh Patel",
    contactEmail: "bhavesh@anantpolymers.in",
    contactPhone: "+91 98980 51077",
    category: "Raw materials",
    location: "Vapi, Gujarat",
    gstNumber: "24AABCA9832J1Z9",
    annualSpend: 3100000,
    gstStatus: "submitted",
    businessLicenseStatus: "missing",
    certificationName: "ISO 9001",
    certificationStatus: "missing",
    deliveryCapability: "conditional",
    onTimeDelivery: 72,
    qualityRating: 2.6,
    qualityComplaints: 4,
    financialStability: "low",
    complianceStatus: "non_compliant",
    approvalStatus: "rejected",
    decisionNote: "Rejected due to missing licences and unresolved quality history.",
    age: 19,
  },
  {
    name: "Satya Fasteners",
    registrationNumber: "U28999GJ2007PTC051230",
    contactName: "Kavita Pandya",
    contactEmail: "kavita@satyafasteners.in",
    contactPhone: "+91 98240 69821",
    category: "Spare parts",
    location: "Rajkot, Gujarat",
    gstNumber: "24AABCS6205K1Z3",
    annualSpend: 4200000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "ISO 9001",
    certificationStatus: "verified",
    deliveryCapability: "meets",
    onTimeDelivery: 92,
    qualityRating: 4.4,
    qualityComplaints: 1,
    financialStability: "high",
    complianceStatus: "compliant",
    approvalStatus: "approved",
    decisionNote: "Approved with one closed complaint already verified.",
    age: 16,
  },
  {
    name: "Meghna Precision Tools",
    registrationNumber: "U29253MH2014PTC089315",
    contactName: "Sameer Jadhav",
    contactEmail: "sameer@meghnatools.in",
    contactPhone: "+91 94220 31508",
    category: "Spare parts",
    location: "Chhatrapati Sambhajinagar, Maharashtra",
    gstNumber: "27AABCM5129N1Z8",
    annualSpend: 3500000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "IATF 16949",
    certificationStatus: "submitted",
    deliveryCapability: "meets",
    onTimeDelivery: 87,
    qualityRating: 3.9,
    qualityComplaints: 1,
    financialStability: "moderate",
    complianceStatus: "partial",
    approvalStatus: "pending",
    age: 12,
  },
  {
    name: "Varroc Lumen Components",
    registrationNumber: "U31900MH2010PTC207161",
    contactName: "Rhea Kulkarni",
    contactEmail: "rhea@varroclumen.in",
    contactPhone: "+91 97650 44093",
    category: "Electronic components",
    location: "Chhatrapati Sambhajinagar, Maharashtra",
    gstNumber: "27AABCV7420E1Z5",
    annualSpend: 10400000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "IATF 16949",
    certificationStatus: "verified",
    deliveryCapability: "meets",
    onTimeDelivery: 95,
    qualityRating: 4.6,
    qualityComplaints: 0,
    financialStability: "high",
    complianceStatus: "compliant",
    approvalStatus: "approved",
    decisionNote: "Approved as a strategic electronic components supplier.",
    age: 9,
  },
  {
    name: "Sahyadri Steel Services",
    registrationNumber: "U27100MH2018PTC112045",
    contactName: "Makarand Patil",
    contactEmail: "makarand@sahyadristeel.in",
    contactPhone: "+91 98230 56144",
    category: "Raw materials",
    location: "Nashik, Maharashtra",
    gstNumber: "27AABCS2184P1Z2",
    annualSpend: 7100000,
    gstStatus: "verified",
    businessLicenseStatus: "submitted",
    certificationName: "ISO 9001",
    certificationStatus: "verified",
    deliveryCapability: "conditional",
    onTimeDelivery: 83,
    qualityRating: 3.5,
    qualityComplaints: 2,
    financialStability: "moderate",
    complianceStatus: "partial",
    approvalStatus: "pending",
    age: 7,
  },
  {
    name: "Vijaya Logistics & Warehousing",
    registrationNumber: "U63030MH2015PTC086109",
    contactName: "Neha Borkar",
    contactEmail: "neha@vijayalogistics.in",
    contactPhone: "+91 90280 60417",
    category: "Logistics",
    location: "Nagpur, Maharashtra",
    gstNumber: "27AABCV8906F1Z1",
    annualSpend: 5500000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "ISO 9001",
    certificationStatus: "verified",
    deliveryCapability: "meets",
    onTimeDelivery: 90,
    qualityRating: 4.1,
    qualityComplaints: 1,
    financialStability: "high",
    complianceStatus: "compliant",
    approvalStatus: "approved",
    decisionNote: "Approved for inbound and line-side logistics.",
    age: 5,
  },
  {
    name: "Suryodaya Rubber Works",
    registrationNumber: "U25190KL2012PTC031480",
    contactName: "Anjali Nair",
    contactEmail: "anjali@suryodayarubber.in",
    contactPhone: "+91 98470 29436",
    category: "Raw materials",
    location: "Kochi, Kerala",
    gstNumber: "32AABCS4208T1Z7",
    annualSpend: 2900000,
    gstStatus: "verified",
    businessLicenseStatus: "verified",
    certificationName: "ISO 9001",
    certificationStatus: "submitted",
    deliveryCapability: "cannot_meet",
    onTimeDelivery: 65,
    qualityRating: 2.8,
    qualityComplaints: 3,
    financialStability: "low",
    complianceStatus: "non_compliant",
    approvalStatus: "rejected",
    decisionNote: "Rejected due to delivery failure and compliance exposure.",
    age: 3,
  },
  {
    name: "Orion Embedded Controls",
    registrationNumber: "U31900TZ2019PTC032822",
    contactName: "Vignesh Raman",
    contactEmail: "vignesh@orionembedded.in",
    contactPhone: "+91 94430 51782",
    category: "Electronic components",
    location: "Coimbatore, Tamil Nadu",
    gstNumber: "33AABCO1917C1Z4",
    annualSpend: 4600000,
    gstStatus: "verified",
    businessLicenseStatus: "submitted",
    certificationName: "IATF 16949",
    certificationStatus: "submitted",
    deliveryCapability: "meets",
    onTimeDelivery: 89,
    qualityRating: 4.2,
    qualityComplaints: 0,
    financialStability: "moderate",
    complianceStatus: "compliant",
    approvalStatus: "pending",
    age: 2,
  },
];

function seedSuppliers() {
  const count = Number(db.prepare("SELECT COUNT(*) AS count FROM suppliers").get().count);
  if (count > 0) return;

  const manager = db.prepare("SELECT id FROM users WHERE role = 'manager' LIMIT 1").get();
  const insert = db.prepare(`
    INSERT INTO suppliers (
      name, registration_number, contact_name, contact_email, contact_phone,
      category, location, gst_number, annual_spend, gst_status,
      business_license_status, certification_name, certification_status,
      delivery_capability, on_time_delivery, quality_rating, quality_complaints,
      financial_stability, compliance_status, approval_status, decision_note,
      decided_by, decided_at, risk_score, risk_level, risk_payload, created_by,
      created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?
    )
  `);

  for (const supplier of supplierSeed) {
    const risk = assessRisk(supplier);
    const createdAt = daysAgo(supplier.age);
    const decidedAt = supplier.approvalStatus !== "pending" ? daysAgo(Math.max(1, supplier.age - 2)) : null;
    const decidedBy = supplier.approvalStatus !== "pending" ? manager.id : null;
    const result = insert.run(
      supplier.name,
      supplier.registrationNumber,
      supplier.contactName,
      supplier.contactEmail,
      supplier.contactPhone,
      supplier.category,
      supplier.location,
      supplier.gstNumber,
      supplier.annualSpend,
      supplier.gstStatus,
      supplier.businessLicenseStatus,
      supplier.certificationName,
      supplier.certificationStatus,
      supplier.deliveryCapability,
      supplier.onTimeDelivery,
      supplier.qualityRating,
      supplier.qualityComplaints,
      supplier.financialStability,
      supplier.complianceStatus,
      supplier.approvalStatus,
      supplier.decisionNote || null,
      decidedBy,
      decidedAt,
      risk.score,
      risk.level,
      JSON.stringify(risk),
      manager.id,
      createdAt,
      decidedAt || createdAt,
    );

    const supplierId = Number(result.lastInsertRowid);
    if (supplier.approvalStatus !== "pending") {
      db.prepare(`
        INSERT INTO decisions (supplier_id, action, note, decided_by, decided_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        supplierId,
        supplier.approvalStatus === "approved"
          ? "approve"
          : supplier.approvalStatus === "rejected"
            ? "reject"
            : "request_docs",
        supplier.decisionNote || null,
        manager.id,
        decidedAt,
      );
    }
  }

  db.prepare(`
    INSERT INTO audit_log (actor_id, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    manager.id,
    "system_seed",
    "portfolio",
    null,
    JSON.stringify({ message: "Demo supplier portfolio initialized." }),
    nowIso(),
  );
}

const SUPPLIER_SELECT = `
  SELECT
    s.id,
    s.name,
    s.registration_number AS registrationNumber,
    s.contact_name AS contactName,
    s.contact_email AS contactEmail,
    s.contact_phone AS contactPhone,
    s.category,
    s.location,
    s.gst_number AS gstNumber,
    s.annual_spend AS annualSpend,
    s.gst_status AS gstStatus,
    s.business_license_status AS businessLicenseStatus,
    s.certification_name AS certificationName,
    s.certification_status AS certificationStatus,
    s.delivery_capability AS deliveryCapability,
    s.on_time_delivery AS onTimeDelivery,
    s.quality_rating AS qualityRating,
    s.quality_complaints AS qualityComplaints,
    s.financial_stability AS financialStability,
    s.compliance_status AS complianceStatus,
    s.approval_status AS approvalStatus,
    s.decision_note AS decisionNote,
    s.decided_by AS decidedBy,
    s.decided_at AS decidedAt,
    s.risk_score AS riskScore,
    s.risk_level AS riskLevel,
    s.risk_payload AS riskPayload,
    s.created_by AS createdBy,
    s.created_at AS createdAt,
    s.updated_at AS updatedAt,
    u.name AS decidedByName,
    c.name AS createdByName
  FROM suppliers s
  LEFT JOIN users u ON u.id = s.decided_by
  LEFT JOIN users c ON c.id = s.created_by
`;

function parseRiskPayload(raw) {
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

function hydrateSupplier(row) {
  if (!row) return null;
  const risk = parseRiskPayload(row.riskPayload);
  const { riskPayload, ...rest } = row;
  return {
    ...rest,
    riskFactors: risk.factors || [],
    riskSummary: risk.summary || "Risk assessment is pending.",
    riskRecommendations: risk.recommendations || [],
    riskOverride: Boolean(risk.override),
  };
}

function listSuppliers() {
  return db
    .prepare(`${SUPPLIER_SELECT} ORDER BY datetime(s.updated_at) DESC, s.id DESC`)
    .all()
    .map(hydrateSupplier);
}

function getSupplier(id) {
  const row = db.prepare(`${SUPPLIER_SELECT} WHERE s.id = ?`).get(id);
  return hydrateSupplier(row);
}

function getAuthUser(req) {
  const cookies = parseCookies(req.headers.cookie || "");
  const token = cookies.praman_session;
  if (!token) return null;

  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.title, u.last_login_at AS lastLoginAt
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).get(sessionHash(token), Date.now());

  return row || null;
}

function parseCookies(header) {
  const cookies = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

function requireUser(req, roles) {
  const user = getAuthUser(req);
  if (!user) throw new HttpError(401, "Please sign in to continue.");
  if (roles && !roles.includes(user.role)) {
    throw new HttpError(403, "You do not have access to this action.");
  }
  return user;
}

function mutationOriginAllowed(req) {
  if (req.headers["sec-fetch-site"] === "cross-site") return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

async function readJson(req) {
  if (!String(req.headers["content-type"] || "").includes("application/json")) {
    throw new HttpError(415, "Expected an application/json request.");
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 65_536) throw new HttpError(413, "Request is too large.");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Request body is not valid JSON.");
  }
}

function sendJson(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(body);
}

function sendEmpty(res, status, headers = {}) {
  res.writeHead(status, headers);
  res.end();
}

function addAudit(actorId, action, entityType, entityId, details) {
  db.prepare(`
    INSERT INTO audit_log (actor_id, action, entity_type, entity_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    actorId || null,
    action,
    entityType,
    entityId ?? null,
    details ? JSON.stringify(details) : null,
    nowIso(),
  );
}

const cleanText = (value, max = 160) => String(value ?? "").trim().slice(0, max);
const isEnum = (value, values) => values.includes(value);

function parseSupplierPayload(body) {
  const fields = {};
  const errors = {};
  const requiredText = (key, label, max = 160, min = 2) => {
    const value = cleanText(body[key], max);
    if (value.length < min) errors[key] = `${label} is required.`;
    fields[key] = value;
  };

  requiredText("name", "Supplier name", 120);
  requiredText("registrationNumber", "Registration number", 40, 6);
  requiredText("contactName", "Contact name", 100);
  requiredText("contactPhone", "Contact phone", 24, 7);
  requiredText("location", "Location", 100, 3);
  requiredText("gstNumber", "GST number", 15, 15);

  fields.registrationNumber = fields.registrationNumber.toUpperCase();
  fields.gstNumber = fields.gstNumber.toUpperCase();
  if (!/^[A-Z0-9/-]+$/.test(fields.registrationNumber)) {
    errors.registrationNumber = "Use letters, numbers, slashes or hyphens.";
  }
  if (!/^[A-Z0-9]{15}$/.test(fields.gstNumber)) {
    errors.gstNumber = "GST number must contain 15 letters or digits.";
  }

  fields.contactEmail = cleanText(body.contactEmail, 140).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.contactEmail)) {
    errors.contactEmail = "Enter a valid contact email.";
  }
  if (!/^[+0-9()\-\s]{7,24}$/.test(fields.contactPhone)) {
    errors.contactPhone = "Enter a valid contact phone number.";
  }

  fields.category = cleanText(body.category, 40);
  if (!isEnum(fields.category, ENUMS.category)) errors.category = "Choose a valid business category.";

  fields.certificationName = cleanText(body.certificationName || "IATF 16949", 60);
  if (fields.certificationName.length < 3) errors.certificationName = "Certification name is required.";

  fields.annualSpend = Number(body.annualSpend ?? 0);
  if (!Number.isFinite(fields.annualSpend) || fields.annualSpend < 0 || fields.annualSpend > 1e12) {
    errors.annualSpend = "Annual spend must be a positive number.";
  } else {
    fields.annualSpend = Math.round(fields.annualSpend);
  }

  const enumField = (key, label, values) => {
    fields[key] = cleanText(body[key], 40);
    if (!isEnum(fields[key], values)) errors[key] = `Choose a valid ${label}.`;
  };

  enumField("gstStatus", "GST status", ENUMS.docStatus);
  enumField("businessLicenseStatus", "business licence status", ENUMS.docStatus);
  enumField("certificationStatus", "certification status", ENUMS.docStatus);
  enumField("deliveryCapability", "delivery capability", ENUMS.deliveryCapability);
  enumField("financialStability", "financial stability", ENUMS.financialStability);
  enumField("complianceStatus", "compliance status", ENUMS.complianceStatus);

  fields.onTimeDelivery = Number(body.onTimeDelivery);
  if (
    !Number.isInteger(fields.onTimeDelivery) ||
    fields.onTimeDelivery < 0 ||
    fields.onTimeDelivery > 100
  ) {
    errors.onTimeDelivery = "On-time delivery must be between 0 and 100.";
  }

  fields.qualityRating = Number(body.qualityRating);
  if (
    !Number.isFinite(fields.qualityRating) ||
    fields.qualityRating < 1 ||
    fields.qualityRating > 5
  ) {
    errors.qualityRating = "Quality rating must be between 1 and 5.";
  } else {
    fields.qualityRating = Math.round(fields.qualityRating * 10) / 10;
  }

  fields.qualityComplaints = Number(body.qualityComplaints);
  if (
    !Number.isInteger(fields.qualityComplaints) ||
    fields.qualityComplaints < 0 ||
    fields.qualityComplaints > 99
  ) {
    errors.qualityComplaints = "Complaints must be a whole number from 0 to 99.";
  }

  if (Object.keys(errors).length) {
    throw new HttpError(400, "Please correct the highlighted fields.", errors);
  }
  return fields;
}

function supplierInsertValues(supplier) {
  return [
    supplier.name,
    supplier.registrationNumber,
    supplier.contactName,
    supplier.contactEmail,
    supplier.contactPhone,
    supplier.category,
    supplier.location,
    supplier.gstNumber,
    supplier.annualSpend,
    supplier.gstStatus,
    supplier.businessLicenseStatus,
    supplier.certificationName,
    supplier.certificationStatus,
    supplier.deliveryCapability,
    supplier.onTimeDelivery,
    supplier.qualityRating,
    supplier.qualityComplaints,
    supplier.financialStability,
    supplier.complianceStatus,
  ];
}

function dashboardPayload() {
  const suppliers = listSuppliers();
  const count = (predicate) => suppliers.filter(predicate).length;
  const counts = {
    total: suppliers.length,
    approved: count((item) => item.approvalStatus === "approved"),
    pending: count((item) => item.approvalStatus === "pending" || item.approvalStatus === "docs_requested"),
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
    .sort((a, b) => {
      if (a.riskLevel === "high" && b.riskLevel !== "high") return -1;
      if (b.riskLevel === "high" && a.riskLevel !== "high") return 1;
      return b.riskScore - a.riskScore;
    })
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
}

function validateLogin(body) {
  const email = cleanText(body.email, 140).toLowerCase();
  const password = String(body.password || "");
  if (!email || !password) throw new HttpError(400, "Email and password are required.");
  return { email, password };
}

function setSessionCookie(res, token, req) {
  const secure = req.socket.encrypted || req.headers["x-forwarded-proto"] === "https";
  res.setHeader(
    "Set-Cookie",
    `praman_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${
      secure ? "; Secure" : ""
    }`,
  );
}

function loginThrottleKey(req, email) {
  return `${req.socket.remoteAddress || "local"}:${email}`;
}

function checkLoginThrottle(key) {
  const entry = loginAttempts.get(key);
  if (!entry) return;
  if (entry.resetAt <= Date.now()) {
    loginAttempts.delete(key);
    return;
  }
  if (entry.count >= 5) {
    throw new HttpError(429, "Too many sign-in attempts. Try again in a few minutes.");
  }
}

function recordFailedLogin(key) {
  const current = loginAttempts.get(key);
  if (!current || current.resetAt <= Date.now()) {
    loginAttempts.set(key, { count: 1, resetAt: Date.now() + 10 * 60_000 });
  } else {
    current.count += 1;
  }
}

async function handleAuth(req, res, pathname) {
  if (req.method === "POST" && pathname === "/api/auth/login") {
    const { email, password } = validateLogin(await readJson(req));
    const key = loginThrottleKey(req, email);
    checkLoginThrottle(key);

    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      recordFailedLogin(key);
      addAudit(user?.id || null, "login_failed", "auth", null, { email });
      throw new HttpError(401, "Email or password is incorrect.");
    }

    loginAttempts.delete(key);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + SESSION_TTL_MS;
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(
      sessionHash(token),
      user.id,
      expiresAt,
    );
    db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(nowIso(), user.id);
    addAudit(user.id, "login", "auth", user.id, { role: user.role });
    setSessionCookie(res, token, req);
    return sendJson(res, 200, {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        title: user.title,
      },
    });
  }

  if (req.method === "POST" && pathname === "/api/auth/logout") {
    const cookies = parseCookies(req.headers.cookie || "");
    if (cookies.praman_session) {
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sessionHash(cookies.praman_session));
    }
    res.setHeader("Set-Cookie", "praman_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && pathname === "/api/auth/me") {
    const user = getAuthUser(req);
    if (!user) throw new HttpError(401, "Not signed in.");
    return sendJson(res, 200, { user });
  }

  return false;
}

async function handleSuppliers(req, res, pathname, url) {
  if (req.method === "GET" && pathname === "/api/dashboard") {
    requireUser(req);
    return sendJson(res, 200, dashboardPayload());
  }

  if (req.method === "GET" && pathname === "/api/suppliers") {
    requireUser(req);
    const search = cleanText(url.searchParams.get("search"), 100).toLowerCase();
    const category = cleanText(url.searchParams.get("category"), 60);
    const risk = cleanText(url.searchParams.get("risk"), 20);
    const status = cleanText(url.searchParams.get("status"), 30);
    const suppliers = listSuppliers().filter((item) => {
      const haystack = `${item.name} ${item.registrationNumber} ${item.contactName} ${item.location} ${item.gstNumber}`.toLowerCase();
      return (
        (!search || haystack.includes(search)) &&
        (!category || item.category === category) &&
        (!risk || item.riskLevel === risk) &&
        (!status || item.approvalStatus === status)
      );
    });
    return sendJson(res, 200, { suppliers });
  }

  if (req.method === "POST" && pathname === "/api/suppliers") {
    const user = requireUser(req);
    const fields = parseSupplierPayload(await readJson(req));
    const risk = assessRisk(fields);
    const timestamp = nowIso();
    try {
      const result = db.prepare(`
        INSERT INTO suppliers (
          name, registration_number, contact_name, contact_email, contact_phone,
          category, location, gst_number, annual_spend, gst_status,
          business_license_status, certification_name, certification_status,
          delivery_capability, on_time_delivery, quality_rating, quality_complaints,
          financial_stability, compliance_status, approval_status, risk_score,
          risk_level, risk_payload, created_by, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending',
          ?, ?, ?, ?, ?, ?
        )
      `).run(
        ...supplierInsertValues(fields),
        risk.score,
        risk.level,
        JSON.stringify(risk),
        user.id,
        timestamp,
        timestamp,
      );
      const id = Number(result.lastInsertRowid);
      addAudit(user.id, "supplier_created", "supplier", id, {
        supplier: fields.name,
        risk: risk.level,
        score: risk.score,
      });
      return sendJson(res, 201, { supplier: getSupplier(id) });
    } catch (error) {
      if (String(error.message).includes("UNIQUE")) {
        throw new HttpError(409, "A supplier with this registration number already exists.", {
          registrationNumber: "This registration number is already registered.",
        });
      }
      throw error;
    }
  }

  const supplierMatch = pathname.match(/^\/api\/suppliers\/(\d+)$/);
  if (supplierMatch) {
    const supplierId = Number(supplierMatch[1]);
    if (req.method === "GET") {
      requireUser(req);
      const supplier = getSupplier(supplierId);
      if (!supplier) throw new HttpError(404, "Supplier not found.");
      const decisions = db
        .prepare(`
          SELECT d.id, d.action, d.note, d.decided_at AS decidedAt, u.name AS decidedByName
          FROM decisions d
          JOIN users u ON u.id = d.decided_by
          WHERE d.supplier_id = ?
          ORDER BY datetime(d.decided_at) DESC
        `)
        .all(supplierId);
      return sendJson(res, 200, { supplier, decisions });
    }

    if (req.method === "PUT") {
      const user = requireUser(req);
      const existing = getSupplier(supplierId);
      if (!existing) throw new HttpError(404, "Supplier not found.");
      const fields = parseSupplierPayload(await readJson(req));
      const risk = assessRisk(fields);
      const timestamp = nowIso();
      try {
        db.prepare(`
          UPDATE suppliers SET
            name = ?, registration_number = ?, contact_name = ?, contact_email = ?,
            contact_phone = ?, category = ?, location = ?, gst_number = ?,
            annual_spend = ?, gst_status = ?, business_license_status = ?,
            certification_name = ?, certification_status = ?, delivery_capability = ?,
            on_time_delivery = ?, quality_rating = ?, quality_complaints = ?,
            financial_stability = ?, compliance_status = ?, risk_score = ?,
            risk_level = ?, risk_payload = ?, updated_at = ?
          WHERE id = ?
        `).run(
          ...supplierInsertValues(fields),
          risk.score,
          risk.level,
          JSON.stringify(risk),
          timestamp,
          supplierId,
        );
      } catch (error) {
        if (String(error.message).includes("UNIQUE")) {
          throw new HttpError(409, "A supplier with this registration number already exists.", {
            registrationNumber: "This registration number is already registered.",
          });
        }
        throw error;
      }
      addAudit(user.id, "supplier_updated", "supplier", supplierId, {
        supplier: fields.name,
        risk: risk.level,
        score: risk.score,
        previousRisk: existing.riskLevel,
      });
      return sendJson(res, 200, { supplier: getSupplier(supplierId) });
    }
  }

  const decisionMatch = pathname.match(/^\/api\/suppliers\/(\d+)\/decision$/);
  if (decisionMatch && req.method === "POST") {
    const user = requireUser(req, ["manager"]);
    const supplierId = Number(decisionMatch[1]);
    const supplier = getSupplier(supplierId);
    if (!supplier) throw new HttpError(404, "Supplier not found.");

    const body = await readJson(req);
    const action = cleanText(body.action, 30);
    const note = cleanText(body.note, 500);
    if (!isEnum(action, ENUMS.decision)) {
      throw new HttpError(400, "Choose approve, reject or request documents.");
    }
    if ((action === "reject" || action === "request_docs") && note.length < 4) {
      throw new HttpError(400, "Add a short note for this decision.", {
        note: "A decision note is required.",
      });
    }
    if (action === "approve" && supplier.riskLevel === "high" && note.length < 8) {
      throw new HttpError(400, "High-risk approval requires a manager override note.", {
        note: "Explain why the high risk is acceptable.",
      });
    }

    const statusMap = {
      approve: "approved",
      reject: "rejected",
      request_docs: "docs_requested",
    };
    const timestamp = nowIso();
    db.exec("BEGIN");
    try {
      db.prepare(`
        UPDATE suppliers
        SET approval_status = ?, decision_note = ?, decided_by = ?, decided_at = ?, updated_at = ?
        WHERE id = ?
      `).run(statusMap[action], note || null, user.id, timestamp, timestamp, supplierId);
      db.prepare(`
        INSERT INTO decisions (supplier_id, action, note, decided_by, decided_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(supplierId, action, note || null, user.id, timestamp);
      addAudit(user.id, `decision_${action}`, "supplier", supplierId, {
        supplier: supplier.name,
        risk: supplier.riskLevel,
        score: supplier.riskScore,
        note: note || null,
      });
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return sendJson(res, 200, { supplier: getSupplier(supplierId) });
  }

  return false;
}

async function handleAdmin(req, res, pathname) {
  if (req.method === "GET" && pathname === "/api/users") {
    requireUser(req, ["admin"]);
    const users = db
      .prepare(`
        SELECT id, name, email, role, title, created_at AS createdAt, last_login_at AS lastLoginAt
        FROM users
        ORDER BY id ASC
      `)
      .all();
    return sendJson(res, 200, { users });
  }

  if (req.method === "POST" && pathname === "/api/users") {
    const actor = requireUser(req, ["admin"]);
    const body = await readJson(req);
    const name = cleanText(body.name, 100);
    const email = cleanText(body.email, 140).toLowerCase();
    const title = cleanText(body.title, 100);
    const role = cleanText(body.role, 20);
    const password = String(body.password || "");
    const errors = {};
    if (name.length < 2) errors.name = "Name is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email.";
    if (title.length < 2) errors.title = "Title is required.";
    if (!isEnum(role, ENUMS.role)) errors.role = "Choose manager or admin.";
    if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password)
    ) {
      errors.password = "Use at least 8 characters with upper, lower and numeric characters.";
    }
    if (Object.keys(errors).length) {
      throw new HttpError(400, "Please correct the highlighted fields.", errors);
    }

    try {
      const result = db.prepare(`
        INSERT INTO users (name, email, password_hash, role, title, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(name, email, hashPassword(password), role, title, nowIso());
      const id = Number(result.lastInsertRowid);
      addAudit(actor.id, "user_created", "user", id, { name, email, role });
      return sendJson(res, 201, {
        user: db
          .prepare(`
            SELECT id, name, email, role, title, created_at AS createdAt, last_login_at AS lastLoginAt
            FROM users WHERE id = ?
          `)
          .get(id),
      });
    } catch (error) {
      if (String(error.message).includes("UNIQUE")) {
        throw new HttpError(409, "A user with this email already exists.", {
          email: "This email is already in use.",
        });
      }
      throw error;
    }
  }

  if (req.method === "GET" && pathname === "/api/audit") {
    requireUser(req, ["admin"]);
    const entries = db
      .prepare(`
        SELECT a.id, a.action, a.entity_type AS entityType, a.entity_id AS entityId,
          a.details, a.created_at AS createdAt, u.name AS actorName, u.role AS actorRole
        FROM audit_log a
        LEFT JOIN users u ON u.id = a.actor_id
        ORDER BY datetime(a.created_at) DESC, a.id DESC
        LIMIT 80
      `)
      .all()
      .map((entry) => {
        let details = null;
        try {
          details = entry.details ? JSON.parse(entry.details) : null;
        } catch {
          details = entry.details;
        }
        return { ...entry, details };
      });
    return sendJson(res, 200, { entries });
  }

  return false;
}

async function handleApi(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD" && !mutationOriginAllowed(req)) {
    throw new HttpError(403, "Cross-site requests are not allowed.");
  }

  const pathname = decodeURIComponent(url.pathname);
  if (req.method === "GET" && pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, service: "praman", time: nowIso() });
  }

  const authResult = await handleAuth(req, res, pathname);
  if (authResult !== false) return authResult;

  const supplierResult = await handleSuppliers(req, res, pathname, url);
  if (supplierResult !== false) return supplierResult;

  const adminResult = await handleAdmin(req, res, pathname);
  if (adminResult !== false) return adminResult;

  throw new HttpError(404, "API route not found.");
}

async function serveStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    throw new HttpError(405, "Method not allowed.");
  }
  if (!existsSync(DIST_DIR)) {
    throw new HttpError(503, "Frontend build not found. Run npm run build first.");
  }

  let requestedPath = pathname === "/" ? "/index.html" : pathname;
  let filePath = resolve(DIST_DIR, `.${requestedPath}`);
  if (!filePath.startsWith(`${DIST_DIR}${sep}`) && filePath !== DIST_DIR) {
    throw new HttpError(403, "Forbidden.");
  }

  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw new Error("Not a file");
  } catch {
    filePath = join(DIST_DIR, "index.html");
  }

  const extension = extname(filePath).toLowerCase();
  const fileStat = await stat(filePath);
  const isAsset = filePath.includes(`${sep}assets${sep}`);
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
    "Content-Length": fileStat.size,
    "Cache-Control": isAsset ? "public, max-age=31536000, immutable" : "no-cache",
  });
  if (req.method === "HEAD") return res.end();
  createReadStream(filePath).pipe(res);
}

function applySecurityHeaders(res) {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
}

initDatabase();

export const appHandler = async (req, res) => {
  applySecurityHeaders(res);
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
    } else {
      await serveStatic(req, res, decodeURIComponent(url.pathname));
    }
  } catch (error) {
    if (res.headersSent) return res.end();
    if (error instanceof HttpError) {
      return sendJson(res, error.status, {
        error: error.message,
        ...(error.fields ? { fields: error.fields } : {}),
      });
    }
    console.error(error);
    return sendJson(res, 500, { error: "Something went wrong. Please try again." });
  }
};

const server = createServer(appHandler);

export { server };

if (!process.env.PRAMAN_NO_LISTEN) {
  server.listen(PORT, HOST, () => {
    console.log(`Praman is running at http://${HOST}:${PORT}`);
  });
}

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
