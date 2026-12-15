import { useState } from "react";
import {
  ArrowRight,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileCheck2,
  LockKeyhole,
  ShieldCheck,
  Timer,
} from "lucide-react";

const demoAccounts = [
  {
    label: "Procurement manager",
    email: "manager@praman.in",
    password: "Manager@2026",
    hint: "Assess and approve suppliers",
  },
  {
    label: "Administrator",
    email: "admin@praman.in",
    password: "Admin@2026",
    hint: "Manage access and audit history",
  },
];

const proofPoints = [
  {
    Icon: FileCheck2,
    title: "Document checks",
    body: "GST, licence and mandatory certification status are captured in one record.",
  },
  {
    Icon: Timer,
    title: "Delivery evidence",
    body: "Capacity and on-time performance feed the same transparent score.",
  },
  {
    Icon: ClipboardCheck,
    title: "Decision trail",
    body: "Every approval, rejection and document request stays attributable.",
  },
];

export default function LoginPage({ onLogin, theme, onToggleTheme }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const signIn = async (nextEmail, nextPassword) => {
    setError("");
    setSubmitting(true);
    try {
      await onLogin({ email: nextEmail, password: nextPassword });
    } catch (loginError) {
      setError(loginError.message || "Sign-in failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-story">
        <div className="login-story-top">
          <div className="brand-lockup brand-lockup-light">
            <span className="brand-mark" aria-hidden="true">P</span>
            <span className="brand-name">PRAMAN</span>
          </div>
          <button className="theme-button theme-button-light" type="button" onClick={onToggleTheme}>
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
        </div>

        <div className="login-story-content">
          <span className="section-kicker kicker-light">Supplier assurance workspace</span>
          <h1>Every supplier decision, backed by evidence.</h1>
          <p>
            Bring registration, certification, delivery and quality signals into one explainable
            risk assessment before you approve a supplier.
          </p>

          <div className="proof-list">
            {proofPoints.map(({ Icon, title, body }) => (
              <div className="proof-item" key={title}>
                <span className="proof-icon" aria-hidden="true"><Icon size={18} strokeWidth={1.8} /></span>
                <span>
                  <strong>{title}</strong>
                  <small>{body}</small>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="login-story-footer">
          <ShieldCheck size={16} strokeWidth={1.8} aria-hidden="true" />
          <span>Role-based access. Transparent scoring. Complete decision history.</span>
        </div>
      </section>

      <section className="login-form-side">
        <div className="login-card">
          <div className="login-card-header">
            <span className="section-kicker">Secure access</span>
            <h2>Sign in to Praman</h2>
            <p>Use your procurement account to continue.</p>
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              signIn(email, password);
            }}
            noValidate
          >
            <div className="field">
              <label htmlFor="login-email">Work email</label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="login-password">Password</label>
              <div className="password-input">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={17} strokeWidth={1.8} /> : <Eye size={17} strokeWidth={1.8} />}
                </button>
              </div>
            </div>
            {error ? <p className="form-alert" role="alert">{error}</p> : null}
            <button type="submit" className="button button-primary button-full" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign in"}
              {!submitting ? <ArrowRight size={17} strokeWidth={2} aria-hidden="true" /> : null}
            </button>
          </form>

          <div className="demo-section">
            <div className="demo-heading">
              <LockKeyhole size={14} strokeWidth={1.8} aria-hidden="true" />
              <span>Demo accounts</span>
            </div>
            {demoAccounts.map((account) => (
              <button
                type="button"
                className="demo-account"
                key={account.email}
                onClick={() => signIn(account.email, account.password)}
                disabled={submitting}
              >
                <span>
                  <strong>{account.label}</strong>
                  <small>{account.hint}</small>
                </span>
                <span className="demo-credential">{account.email}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
