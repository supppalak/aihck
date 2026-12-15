import { Lightbulb, ShieldAlert } from "lucide-react";
import { RiskBadge, formatMoney } from "./common.jsx";

export default function RiskPanel({ supplier }) {
  const score = Number(supplier.riskScore || 0);
  const factors = supplier.riskFactors || [];
  const recommendations = supplier.riskRecommendations || [];
  const drivers = [...factors]
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
    .slice(0, 6);

  return (
    <aside className="risk-panel">
      <div className="risk-panel-header">
        <span className="section-kicker">Automated assessment</span>
        <RiskBadge level={supplier.riskLevel} score={score} />
      </div>

      <div className="score-display">
        <strong>{score}</strong>
        <span>out of 100 risk points</span>
      </div>
      <div className="risk-scale" aria-label={`Risk score ${score} out of 100`}>
        <span className="risk-zone zone-low" />
        <span className="risk-zone zone-medium" />
        <span className="risk-zone zone-high" />
        <span className="risk-marker" style={{ left: `${Math.max(1, Math.min(99, score))}%` }} />
      </div>
      <div className="risk-scale-labels">
        <span>0</span>
        <span>30</span>
        <span>60</span>
        <span>100</span>
      </div>

      <p className="risk-summary">{supplier.riskSummary}</p>
      {supplier.riskOverride ? (
        <div className="inline-alert">
          <ShieldAlert size={16} strokeWidth={1.9} aria-hidden="true" />
          <span>Missing mandatory certification forces a high-risk flag.</span>
        </div>
      ) : null}

      <div className="risk-subsection">
        <h3>Why this score</h3>
        <ul className="factor-list">
          {drivers.map((factorItem) => (
            <li key={factorItem.id}>
              <span className={`factor-points ${factorItem.points > 0 ? "negative" : factorItem.points < 0 ? "positive" : "neutral"}`}>
                {factorItem.points > 0 ? `+${factorItem.points}` : factorItem.points}
              </span>
              <span>
                <strong>{factorItem.label}</strong>
                <small>{factorItem.detail}</small>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="risk-subsection">
        <h3>Recommended next steps</h3>
        <ul className="recommendation-list">
          {recommendations.map((item) => (
            <li key={item}>
              <Lightbulb size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <dl className="risk-footnotes">
        <div>
          <dt>Annual spend</dt>
          <dd>{formatMoney(supplier.annualSpend)}</dd>
        </div>
        <div>
          <dt>Last evidence change</dt>
          <dd>{new Date(supplier.updatedAt).toLocaleDateString("en-IN")}</dd>
        </div>
      </dl>
    </aside>
  );
}
