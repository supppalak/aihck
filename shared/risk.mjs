const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const factor = (id, severity, label, detail, points) => ({
  id,
  severity,
  label,
  detail,
  points,
});

const optionFactor = (value, config, id, label) => {
  const entry = config[value];
  if (!entry) return factor(id, "neutral", label, "Not recorded", 0);
  return factor(id, entry.severity, label, entry.detail, entry.points);
};

export function assessRisk(input) {
  let score = 15;
  const factors = [];

  const push = (item) => {
    factors.push(item);
    score += item.points;
  };

  push(
    optionFactor(
      input.gstStatus,
      {
        missing: {
          points: 14,
          severity: "critical",
          detail: "GST registration has not been submitted.",
        },
        submitted: {
          points: 6,
          severity: "warning",
          detail: "GST registration is submitted and awaiting verification.",
        },
        verified: {
          points: -3,
          severity: "positive",
          detail: "GST registration has been verified.",
        },
      },
      "gst",
      "GST registration",
    ),
  );

  push(
    optionFactor(
      input.businessLicenseStatus,
      {
        missing: {
          points: 14,
          severity: "critical",
          detail: "Business licence has not been submitted.",
        },
        submitted: {
          points: 6,
          severity: "warning",
          detail: "Business licence is submitted and awaiting verification.",
        },
        verified: {
          points: -3,
          severity: "positive",
          detail: "Business licence has been verified.",
        },
      },
      "license",
      "Business licence",
    ),
  );

  const certificationMissing = input.certificationStatus === "missing";
  push(
    optionFactor(
      input.certificationStatus,
      {
        missing: {
          points: 35,
          severity: "critical",
          detail: `${input.certificationName || "Mandatory certification"} is missing.`,
        },
        submitted: {
          points: 10,
          severity: "warning",
          detail: `${input.certificationName || "Mandatory certification"} is awaiting verification.`,
        },
        verified: {
          points: -3,
          severity: "positive",
          detail: `${input.certificationName || "Mandatory certification"} has been verified.`,
        },
      },
      "certification",
      "Required certification",
    ),
  );

  push(
    optionFactor(
      input.deliveryCapability,
      {
        cannot_meet: {
          points: 15,
          severity: "critical",
          detail: "Current capacity cannot meet the required delivery schedule.",
        },
        conditional: {
          points: 6,
          severity: "warning",
          detail: "Delivery schedule can only be met with conditions.",
        },
        meets: {
          points: 0,
          severity: "neutral",
          detail: "Delivery capacity meets the required schedule.",
        },
      },
      "delivery-capability",
      "Delivery capability",
    ),
  );

  const onTime = Number(input.onTimeDelivery ?? 0);
  const onTimeBand =
    onTime < 70
      ? { points: 12, severity: "critical", detail: `${onTime}% on-time delivery is below the 70% threshold.` }
      : onTime < 85
        ? { points: 6, severity: "warning", detail: `${onTime}% on-time delivery is below the 85% target.` }
        : onTime < 95
          ? { points: 0, severity: "neutral", detail: `${onTime}% on-time delivery meets the baseline target.` }
          : { points: -4, severity: "positive", detail: `${onTime}% on-time delivery exceeds the target.` };
  push(factor("on-time", onTimeBand.severity, "On-time delivery", onTimeBand.detail, onTimeBand.points));

  const rating = Number(input.qualityRating ?? 0);
  const ratingBand =
    rating < 3
      ? { points: 12, severity: "critical", detail: `Quality rating of ${rating.toFixed(1)}/5 indicates recurring issues.` }
      : rating < 4
        ? { points: 5, severity: "warning", detail: `Quality rating of ${rating.toFixed(1)}/5 has room to improve.` }
        : rating < 4.5
          ? { points: 0, severity: "neutral", detail: `Quality rating of ${rating.toFixed(1)}/5 meets the quality baseline.` }
          : { points: -3, severity: "positive", detail: `Quality rating of ${rating.toFixed(1)}/5 is strong.` };
  push(factor("quality-rating", ratingBand.severity, "Quality performance", ratingBand.detail, ratingBand.points));

  const complaints = Number(input.qualityComplaints ?? 0);
  const complaintBand =
    complaints >= 4
      ? { points: 20, severity: "critical", detail: `${complaints} quality complaints recorded in the review period.` }
      : complaints === 3
        ? { points: 14, severity: "critical", detail: "3 quality complaints recorded in the review period." }
        : complaints === 2
          ? { points: 8, severity: "warning", detail: "2 quality complaints recorded in the review period." }
          : complaints === 1
            ? { points: 3, severity: "warning", detail: "1 quality complaint recorded in the review period." }
            : { points: 0, severity: "positive", detail: "No quality complaints recorded in the review period." };
  push(factor("quality-complaints", complaintBand.severity, "Quality complaint history", complaintBand.detail, complaintBand.points));

  push(
    optionFactor(
      input.financialStability,
      {
        low: {
          points: 12,
          severity: "critical",
          detail: "Financial stability is rated low.",
        },
        moderate: {
          points: 5,
          severity: "warning",
          detail: "Financial stability is rated moderate.",
        },
        high: {
          points: -2,
          severity: "positive",
          detail: "Financial stability is rated high.",
        },
      },
      "financial",
      "Financial stability",
    ),
  );

  push(
    optionFactor(
      input.complianceStatus,
      {
        non_compliant: {
          points: 20,
          severity: "critical",
          detail: "Supplier does not meet minimum compliance standards.",
        },
        partial: {
          points: 9,
          severity: "warning",
          detail: "Supplier partially meets minimum compliance standards.",
        },
        compliant: {
          points: -4,
          severity: "positive",
          detail: "Supplier meets minimum compliance standards.",
        },
      },
      "compliance",
      "Compliance",
    ),
  );

  const normalizedScore = clamp(Math.round(score), 0, 100);
  const level =
    certificationMissing || normalizedScore >= 60
      ? "high"
      : normalizedScore >= 30
        ? "medium"
        : "low";

  const concerns = factors
    .filter((item) => item.points > 0)
    .sort((a, b) => b.points - a.points);
  const strengths = factors
    .filter((item) => item.points < 0)
    .sort((a, b) => a.points - b.points);

  const levelLabel = level === "high" ? "High Risk" : level === "medium" ? "Medium Risk" : "Low Risk";
  let summary;
  if (certificationMissing) {
    summary = `Classified ${levelLabel} because ${input.certificationName || "the mandatory certification"} is missing.`;
    if (concerns.length > 1) {
      summary += ` ${concerns[1].label} also adds risk.`;
    }
  } else if (level === "high") {
    summary = `Classified ${levelLabel} due to ${concerns.slice(0, 2).map((item) => item.label.toLowerCase()).join(" and ")}.`;
  } else if (level === "medium") {
    summary = concerns.length
      ? `Classified ${levelLabel}. ${concerns[0].label} is the largest open concern.`
      : `Classified ${levelLabel} based on the current evidence.`;
  } else {
    summary = strengths.length
      ? `Classified ${levelLabel}. Verified documentation and ${strengths[0].label.toLowerCase()} support approval.`
      : `Classified ${levelLabel}. No material risk factors were identified.`;
  }

  const recommendations = [];
  if (certificationMissing) recommendations.push(`Request ${input.certificationName || "the mandatory certification"} before approval.`);
  if (input.gstStatus !== "verified") recommendations.push("Complete GST registration verification.");
  if (input.businessLicenseStatus !== "verified") recommendations.push("Complete business licence verification.");
  if (input.deliveryCapability !== "meets" || onTime < 85) recommendations.push("Review delivery capacity and mitigation plan.");
  if (complaints >= 2) recommendations.push("Open a quality corrective-action review.");
  if (input.complianceStatus !== "compliant") recommendations.push("Confirm minimum compliance evidence.");
  if (!recommendations.length) recommendations.push("Proceed with standard approval and periodic monitoring.");

  return {
    score: normalizedScore,
    level,
    factors,
    summary,
    recommendations,
    override: certificationMissing,
  };
}
