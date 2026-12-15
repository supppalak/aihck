import test from "node:test";
import assert from "node:assert/strict";
import { assessRisk } from "../shared/risk.mjs";

const strongSupplier = {
  gstStatus: "verified",
  businessLicenseStatus: "verified",
  certificationName: "IATF 16949",
  certificationStatus: "verified",
  deliveryCapability: "meets",
  onTimeDelivery: 97,
  qualityRating: 4.8,
  qualityComplaints: 0,
  financialStability: "high",
  complianceStatus: "compliant",
};

test("complete documentation and strong performance classify as low risk", () => {
  const result = assessRisk(strongSupplier);
  assert.equal(result.level, "low");
  assert.ok(result.score < 20);
});

test("a missing mandatory certification forces a high-risk classification", () => {
  const result = assessRisk({ ...strongSupplier, certificationStatus: "missing" });
  assert.equal(result.level, "high");
  assert.equal(result.override, true);
  assert.match(result.summary, /mandatory|IATF 16949/i);
});

test("repeated quality complaints increase the risk score", () => {
  const clean = assessRisk({ ...strongSupplier, qualityComplaints: 0 });
  const repeated = assessRisk({ ...strongSupplier, qualityComplaints: 4 });
  assert.ok(repeated.score > clean.score);
});

test("poor delivery performance increases the risk score", () => {
  const reliable = assessRisk(strongSupplier);
  const poor = assessRisk({
    ...strongSupplier,
    deliveryCapability: "cannot_meet",
    onTimeDelivery: 62,
  });
  assert.ok(poor.score > reliable.score);
});

test("incomplete documentation and poor performance outrank a clean supplier", () => {
  const clean = assessRisk(strongSupplier);
  const weak = assessRisk({
    gstStatus: "missing",
    businessLicenseStatus: "missing",
    certificationName: "ISO 9001",
    certificationStatus: "submitted",
    deliveryCapability: "conditional",
    onTimeDelivery: 78,
    qualityRating: 2.7,
    qualityComplaints: 3,
    financialStability: "low",
    complianceStatus: "partial",
  });
  assert.equal(weak.level, "high");
  assert.ok(weak.score > clean.score);
});
