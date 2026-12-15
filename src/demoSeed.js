import { assessRisk } from "../shared/risk.mjs";

export const demoAccounts = [
  {
    id: 1,
    name: "Ananya Deshmukh",
    email: "manager@praman.in",
    password: "Manager@2026",
    role: "manager",
    title: "Procurement Manager",
  },
  {
    id: 2,
    name: "Rohan Mehta",
    email: "admin@praman.in",
    password: "Admin@2026",
    role: "admin",
    title: "Supplier Governance Administrator",
  },
];

const rows = [
  ["Kalyani Precision Stampings", "U29253PN2009PTC134821", "Spare parts", "Pune, Maharashtra", "verified", "verified", "verified", "meets", 96, 4.7, 0, "high", "compliant", "approved", 124],
  ["Trident Circuit Systems", "U31900KA2011PTC058414", "Electronic components", "Bengaluru, Karnataka", "verified", "verified", "verified", "meets", 94, 4.5, 0, "high", "compliant", "approved", 98],
  ["Deccan Polycast Industries", "U27100TG2014PTC092601", "Raw materials", "Hyderabad, Telangana", "verified", "submitted", "verified", "conditional", 84, 3.8, 1, "moderate", "partial", "pending", 74],
  ["Shakti Wiring Systems", "U31909TN2010PTC077145", "Electronic components", "Chennai, Tamil Nadu", "verified", "verified", "submitted", "meets", 91, 4.2, 0, "moderate", "compliant", "docs_requested", 59],
  ["Nandi Elastomers", "U25209KA2016PTC094731", "Raw materials", "Mysuru, Karnataka", "submitted", "verified", "submitted", "conditional", 82, 3.4, 2, "moderate", "partial", "pending", 46],
  ["Astra Metalworks", "U27200JH2012PTC016922", "Raw materials", "Jamshedpur, Jharkhand", "verified", "verified", "verified", "meets", 88, 3.7, 1, "moderate", "compliant", "approved", 41],
  ["Pinnacle Sealing Technologies", "U25199GJ2015PTC083270", "Spare parts", "Ahmedabad, Gujarat", "submitted", "submitted", "missing", "conditional", 78, 3.1, 3, "low", "partial", "docs_requested", 33],
  ["Chola Brake Linings", "U34300TN2008PTC068992", "Spare parts", "Chennai, Tamil Nadu", "verified", "verified", "verified", "meets", 86, 4.3, 0, "moderate", "compliant", "approved", 27],
  ["Indus Battery Systems", "U31401PN2017PTC102208", "Electronic components", "Pune, Maharashtra", "verified", "verified", "submitted", "conditional", 74, 2.9, 2, "low", "partial", "pending", 24],
  ["Anant Polymers", "U24100GJ2013PTC075818", "Raw materials", "Vapi, Gujarat", "submitted", "missing", "missing", "conditional", 72, 2.6, 4, "low", "non_compliant", "rejected", 19],
  ["Satya Fasteners", "U28999GJ2007PTC051230", "Spare parts", "Rajkot, Gujarat", "verified", "verified", "verified", "meets", 92, 4.4, 1, "high", "compliant", "approved", 16],
  ["Meghna Precision Tools", "U29253MH2014PTC089315", "Spare parts", "Chhatrapati Sambhajinagar, Maharashtra", "verified", "verified", "submitted", "meets", 87, 3.9, 1, "moderate", "partial", "pending", 12],
  ["Varroc Lumen Components", "U31900MH2010PTC207161", "Electronic components", "Chhatrapati Sambhajinagar, Maharashtra", "verified", "verified", "verified", "meets", 95, 4.6, 0, "high", "compliant", "approved", 9],
  ["Sahyadri Steel Services", "U27100MH2018PTC112045", "Raw materials", "Nashik, Maharashtra", "verified", "submitted", "verified", "conditional", 83, 3.5, 2, "moderate", "partial", "pending", 7],
  ["Vijaya Logistics & Warehousing", "U63030MH2015PTC086109", "Logistics", "Nagpur, Maharashtra", "verified", "verified", "verified", "meets", 90, 4.1, 1, "high", "compliant", "approved", 5],
  ["Suryodaya Rubber Works", "U25190KL2012PTC031480", "Raw materials", "Kochi, Kerala", "verified", "verified", "submitted", "cannot_meet", 65, 2.8, 3, "low", "non_compliant", "rejected", 3],
  ["Orion Embedded Controls", "U31900TZ2019PTC032822", "Electronic components", "Coimbatore, Tamil Nadu", "verified", "submitted", "submitted", "meets", 89, 4.2, 0, "moderate", "compliant", "pending", 2],
];

const stamps = (days) => {
  const time = new Date(Date.now() - days * 86_400_000).toISOString();
  return { createdAt: time, updatedAt: time };
};

export function buildDemoSuppliers() {
  return rows.map((row, index) => {
    const [
      name,
      registrationNumber,
      category,
      location,
      gstStatus,
      businessLicenseStatus,
      certificationStatus,
      deliveryCapability,
      onTimeDelivery,
      qualityRating,
      qualityComplaints,
      financialStability,
      complianceStatus,
      approvalStatus,
      age,
    ] = row;
    const values = {
      gstStatus,
      businessLicenseStatus,
      certificationName: "IATF 16949",
      certificationStatus,
      deliveryCapability,
      onTimeDelivery,
      qualityRating,
      qualityComplaints,
      financialStability,
      complianceStatus,
    };
    const risk = assessRisk(values);
    const time = stamps(age);
    return {
      ...values,
      ...time,
      id: index + 1,
      name,
      registrationNumber,
      contactName: "Procurement contact",
      contactEmail: `contact${index + 1}@supplier.in`,
      contactPhone: `+91 98${String(100 + index * 7).padStart(6, "0")}`,
      gstNumber: `27AABCD${String(1000 + index * 13)}${String.fromCharCode(65 + (index % 26))}1Z5`,
      annualSpend: 2_900_000 + index * 480_000,
      approvalStatus,
      decisionNote: approvalStatus === "pending" ? null : "Recorded during demo setup.",
      decidedBy: 1,
      decidedByName: "Ananya Deshmukh",
      decidedAt: approvalStatus === "pending" ? null : time.updatedAt,
      createdBy: 1,
      createdByName: "Ananya Deshmukh",
      riskScore: risk.score,
      riskLevel: risk.level,
      riskFactors: risk.factors,
      riskSummary: risk.summary,
      riskRecommendations: risk.recommendations,
      riskOverride: risk.override,
    };
  });
}
