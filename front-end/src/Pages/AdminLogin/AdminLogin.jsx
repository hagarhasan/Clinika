import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { formatName } from "../../utils/format";
import {
  ShieldAlert,
  LockKeyhole,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Server,
  Activity,
  UserCheck,
} from "lucide-react";

import "./AdminLogin.css";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [rejectedRole, setRejectedRole] = useState(null);

  const { login, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setError("");
    setRejectedRole(null);
    setSubmitting(true);

    try {
      const user = await login({
        email: email.trim(),
        password,
        remember_me: rememberMe,
      });

      const actualRole = user?.role || "patient";

      // Strict enforcement: ONLY admin role can sign in through this portal
      if (actualRole !== "admin") {
        logout();
        setRejectedRole(actualRole);
        setError("non_admin_rejected");
        setSubmitting(false);
        return;
      }

      const rawName =
        user?.full_name ||
        `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
      const cleanName = formatName(rawName) || "Administrator";

      showToast({
        type: "success",
        title: "Admin Authenticated",
        message: `Welcome to the Clinika Control Panel, ${cleanName}.`,
      });

      navigate("/admin-dashboard", { replace: true });
    } catch (err) {
      if (err?.status === 0 || (!err?.status && err?.message?.includes("reach"))) {
        setError("Cannot reach the server. Check your connection and try again.");
        return;
      }
      if (err?.status === 401) {
        setError(err.message || "Invalid administrator credentials.");
        return;
      }
      setError(err?.message || "Could not authenticate administrator. Check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Helmet>
        <title>Admin Portal Login | Clinika</title>
      </Helmet>

      <main className="clinika-admin-login container-fluid min-vh-100 d-flex flex-column">
        <div className="container-xxl flex-grow-1 d-flex flex-column">
          <div className="row align-items-center justify-content-center g-4 g-xl-5 flex-grow-1 py-4">
            
            {/* LEFT SIDE: Brand & Infrastructure Info */}
            <section className="admin-login-left col-12 col-lg-6">
              <Link to="/" className="admin-login-back-home">
                <ArrowLeft size={16} />
                <span>Return to Main Site</span>
              </Link>

              <div className="admin-security-badge">
                <span className="admin-badge-dot"></span>
                RESTRICTED SYSTEM CONSOLE
              </div>

              <h1 className="admin-main-heading">
                Clinika Central
                <span>Administration Portal.</span>
              </h1>

              <p className="admin-intro-text">
                Authorized management console for clinical operations, practitioner verifications,
                patient record governance, and platform telemetry.
              </p>

              <div className="admin-features-grid">
                <div className="admin-feature-item">
                  <div className="admin-feature-icon">
                    <UserCheck size={18} />
                  </div>
                  <div className="admin-feature-content">
                    <h4>Practitioner Verification & Audits</h4>
                    <p>Approve medical licenses, verify credentials, and manage specialty listings.</p>
                  </div>
                </div>

                <div className="admin-feature-item">
                  <div className="admin-feature-icon">
                    <Activity size={18} />
                  </div>
                  <div className="admin-feature-content">
                    <h4>Clinical Operations & Scheduling</h4>
                    <p>Oversee appointments, booking disputes, and operational availability maps.</p>
                  </div>
                </div>

                <div className="admin-feature-item">
                  <div className="admin-feature-icon">
                    <Server size={18} />
                  </div>
                  <div className="admin-feature-content">
                    <h4>System Security & Audit Logging</h4>
                    <p>Encrypted data exchanges with immutable compliance tracking.</p>
                  </div>
                </div>
              </div>
            </section>

            {/* RIGHT SIDE: Dedicated Admin Login Card */}
            <section className="col-12 col-lg-6 col-xl-5">
              <div className="admin-card-container">
                <div className="admin-login-card">
                  
                  {/* Card Header */}
                  <div className="admin-card-header">
                    <div>
                      <h2>Admin Authentication</h2>
                      <p>Enter your administrative credentials to continue to the control panel.</p>
                    </div>
                    <span className="admin-restricted-pill">Restricted</span>
                  </div>

                  {/* Form */}
                  <form className="admin-login-form" onSubmit={handleAdminLogin}>
                    
                    {/* EMAIL */}
                    <div>
                      <div className="admin-field-header">
                        <label htmlFor="admin-email">Admin Email Address</label>
                        <span className="admin-field-hint">Institutional</span>
                      </div>
                      <div className="admin-input-group">
                        <span className="admin-input-icon">
                          <Mail size={17} />
                        </span>
                        <input
                          id="admin-email"
                          className="form-control"
                          type="email"
                          placeholder="Enter your admin email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                          autoComplete="username"
                        />
                      </div>
                    </div>

                    {/* PASSWORD */}
                    <div>
                      <div className="admin-field-header">
                        <label htmlFor="admin-password">Master Security Key</label>
                      </div>
                      <div className="admin-input-group">
                        <span className="admin-input-icon">
                          <KeyRound size={17} />
                        </span>
                        <input
                          id="admin-password"
                          className="form-control"
                          type={showPassword ? "text" : "password"}
                          placeholder="••••••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                          autoComplete="current-password"
                        />
                        <button
                          type="button"
                          className="admin-toggle-password"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                        >
                          {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    {/* REMEMBER ME */}
                    <div className="admin-remember-row">
                      <label className="admin-remember-check">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => setRememberMe(e.target.checked)}
                        />
                        <span>Maintain secure session</span>
                      </label>
                    </div>

                    {/* ERROR FEEDBACK */}
                    {error === "non_admin_rejected" ? (
                      <div className="alert alert-danger d-flex align-items-start gap-2 p-3 rounded-3" role="alert">
                        <ShieldAlert size={20} className="flex-shrink-0 text-danger mt-1" />
                        <div>
                          <strong>Access Denied:</strong> This account is registered as a{" "}
                          <span className="text-capitalize fw-bold">{rejectedRole || "standard"}</span> user.
                          This portal is strictly reserved for System Administrators.
                          <div className="mt-2">
                            <Link to="/login" className="btn btn-sm btn-outline-danger fw-semibold">
                              Go to Standard Login &rarr;
                            </Link>
                          </div>
                        </div>
                      </div>
                    ) : error ? (
                      <div className="alert alert-danger p-2 px-3 rounded-3 small" role="alert">
                        {error}
                      </div>
                    ) : null}

                    {/* SUBMIT BUTTON */}
                    <button
                      type="submit"
                      className="admin-submit-btn"
                      disabled={submitting}
                    >
                      <LockKeyhole size={17} />
                      <span>{submitting ? "Authenticating Admin…" : "Authenticate & Access Console"}</span>
                      <ArrowRight size={17} />
                    </button>
                  </form>

                  {/* REDIRECT TO REGULAR LOGIN */}
                  <div className="admin-standard-switch">
                    <span>Not an administrator?</span>
                    <Link to="/login">
                      Standard User Login <ArrowRight size={13} />
                    </Link>
                  </div>
                </div>

                <div className="admin-footer-note">
                  Protected by Clinika Security Protocol • All administrative actions are logged &amp; audited.
                </div>
              </div>
            </section>

          </div>
        </div>
      </main>
    </>
  );
}
