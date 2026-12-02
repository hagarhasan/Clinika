import { useState, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate } from "react-router-dom";
import { register, registerDoctor } from "../../api/authApi";
import { useAuth } from "../../context/AuthContext";
import { useSpecialties } from "../../hooks/useReferenceData";
import PlanPicker from "../../Components/billing/PlanPicker";
import { goToCheckout } from "../../utils/billing";
import "../../Components/billing/billing.css";
import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  UserRound,
  Stethoscope,
  Mail,
  LockKeyhole,
  BadgeCheck,
  Eye,
  EyeOff,
  Star,
} from "lucide-react";

import "./Register.css";

export default function Register() {
  const navigate = useNavigate();
  const { token, role } = useAuth();
  const [accountType, setAccountType] = useState("patient");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Doctor-only fields (the backend requires specialty and license number)
  const [specialtyId, setSpecialtyId] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [yearsOfExperience, setYearsOfExperience] = useState("");
  const [consultationFee, setConsultationFee] = useState("");
  const [billingPlan, setBillingPlan] = useState(null);
  const [planInvalid, setPlanInvalid] = useState(false);
  const [doctorDone, setDoctorDone] = useState(null);
  const specialtiesQuery = useSpecialties();
  const specialties = Array.isArray(specialtiesQuery.data?.data) ? specialtiesQuery.data.data : [];
useEffect(() => {
  if (token) {
    if (role === "doctor") {
      navigate("/doctor-dashboard", { replace: true });
    } else if (role === "admin") {
      navigate("/admin-dashboard", { replace: true });
    } else {
      navigate("/patient-dashboard", { replace: true });
    }
  }
}, [navigate, token, role]);
  const handleRegister = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    const nameParts = fullName.trim().split(/\s+/);

    if (nameParts.length < 2) {
      setError("Please enter your first and last name.");
      return;
    }

    if (accountType === "doctor" && !billingPlan) {
      setPlanInvalid(true);
      setError("Please choose how you want to pay Clinika.");
      return;
    }

    const data = {
      full_name: fullName.trim(),
      first_name: nameParts[0],
      last_name: nameParts.slice(1).join(" "),
      email,
      password,
      phone: phone.startsWith("+20") ? phone : `+20${phone}`,
    };

    if (accountType === "doctor") {
      data.specialty_id = Number(specialtyId) || specialtyId;
      data.license_number = licenseNumber.trim();
      if (yearsOfExperience !== "") data.years_of_experience = Number(yearsOfExperience);
      if (consultationFee !== "") data.consultation_fee = Number(consultationFee);
      data.billing_plan = billingPlan;
    }

    setLoading(true);

    try {
      if (accountType === "patient") {
        await register(data);
        setSuccess("Account created successfully! You can now sign in.");
      } else {
        const res = await registerDoctor(data);
        const billing = res?.billing || {};
        if (billing.checkout_url) {
          setSuccess("Request received. Taking you to the secure payment page…");
          setDoctorDone({ plan: billingPlan, redirecting: true });
          goToCheckout(billing.checkout_url);
          return;
        }
        setDoctorDone({
          plan: billingPlan,
          message: res?.message,
          paymentError: billing.payment_error || "",
        });
      }
    } catch (err) {
      setError(
        err?.message ||
        "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Helmet>
        <title>Create Account | Clinika</title>
      </Helmet>

      <main className="register-page">

        {/* Back to Home */}
        <Link to="/" className="register-back-home">
          <ArrowLeft size={16} />
          <span>Back to Home</span>
        </Link>

        {/* Page Header */}
        <header className="register-header">

          <div className="register-header-content">

            <span className="register-badge">
              <ShieldCheck size={14} />
              SECURE HEALTHCARE ACCESS
            </span>

            <h1>Create Your Clinika Account</h1>

            <p>
              Join Clinika to manage your healthcare appointments
              easily and connect with certified practitioners.
            </p>

          </div>

          <div className="register-syndicate">

            <span className="syndicate-icon">
              <ShieldCheck size={23} />
            </span>

            <div>
              <strong>Egyptian Medical Syndicate</strong>
              <small>Verified Practitioners</small>
            </div>

          </div>

        </header>

        {/* Main Content */}
        <div className="register-layout">

          {/* LEFT SIDE */}
          <section className="register-left">

            {/* Account Type */}
            <div className="register-account-types">

              {/* Patient */}
              <button
                type="button"
                className={`register-type ${
                  accountType === "patient" ? "selected" : ""
                }`}
                onClick={() => setAccountType("patient")}
              >

                <span className="register-type-icon">
                  <UserRound size={22} />
                </span>

                <span className="register-type-content">

                  <strong>
                    Patient Account

                    {accountType === "patient" && (
                      <small className="active-label">
                        ACTIVE
                      </small>
                    )}
                  </strong>

                  <small>
                    Book visits &amp; view consultation schedules
                  </small>

                </span>

              </button>

              {/* Doctor */}
              <button
                type="button"
                className={`register-type ${
                  accountType === "doctor" ? "selected" : ""
                }`}
                onClick={() => setAccountType("doctor")}
              >

                <span className="register-type-icon">
                  <Stethoscope size={22} />
                </span>

                <span className="register-type-content">

                  <strong>
                    Doctor Account

                    {accountType === "doctor" && (
                      <small className="active-label">
                        ACTIVE
                      </small>
                    )}
                  </strong>

                    <small>
                    Join our verified medical network &amp; manage clinic slots
                  </small>

                </span>

              </button>

            </div>

            {/* Registration Form Card */}
            <div className="register-form-card">

              {/* Form Heading */}
              <div className="register-form-heading">

                <div>

                  <h2>
                    {accountType === "patient"
                      ? "Patient Details"
                      : "Doctor Details"}
                  </h2>

                  <p>
                    {accountType === "patient"
                      ? "Instant booking access with zero scheduling fees"
                      : "Create your verified practitioner account"}
                  </p>

                </div>

                <span className="register-shield">
                  <ShieldCheck size={22} />
                </span>

              </div>

              {/* Form */}
              <form className="register-form" onSubmit={handleRegister}>

                {/* Full Name */}
                <div className="register-field">

                  <label htmlFor="register-name">
                    Full Legal Name <span>*</span>
                  </label>

                  <input
                    id="register-name"
                    type="text"
                    placeholder="e.g. Youssef Tarek El-Sayed"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />

                </div>

                {/* Email */}
                <div className="register-field">

                  <label htmlFor="register-email">
                    Email Address <span>*</span>
                  </label>

                  <div className="register-input-wrapper">
                    <Mail size={16} />

                    <input
                      id="register-email"
                      type="email"
                      placeholder="name@domain.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>

                </div>

                {/* Phone */}
                <div className="register-field">

                  <label htmlFor="register-phone">
                    Egyptian Mobile Number <span>*</span>
                  </label>

                  <div className="register-phone-input">

                    <span className="register-country-code">
                      EG +20
                    </span>

                    <input
                      id="register-phone"
                      type="tel"
                      placeholder="101 234 5678"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                    />

                  </div>

                  <small className="register-hint">
                    Standard 10-digit number (e.g. 10xxxxxxxx)
                  </small>

                </div>

                {accountType === "doctor" && (
                  <>
                    <div className="register-field">
                      <label htmlFor="register-specialty">
                        Specialty <span>*</span>
                      </label>
                      <select
                        id="register-specialty"
                        value={specialtyId}
                        onChange={(e) => setSpecialtyId(e.target.value)}
                        required
                      >
                        <option value="">
                          {specialtiesQuery.isLoading ? "Loading…" : "Select your specialty"}
                        </option>
                        {specialties.map((sp) => (
                          <option key={sp.id} value={sp.id}>{sp.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="register-field">
                      <label htmlFor="register-license">
                        Medical License Number <span>*</span>
                      </label>
                      <input
                        id="register-license"
                        type="text"
                        placeholder="Syndicate license number"
                        value={licenseNumber}
                        onChange={(e) => setLicenseNumber(e.target.value)}
                        required
                        minLength={3}
                      />
                    </div>

                    <div className="register-field">
                      <label htmlFor="register-years">Years of Experience</label>
                      <input
                        id="register-years"
                        type="number"
                        min="0"
                        max="70"
                        placeholder="e.g. 8"
                        value={yearsOfExperience}
                        onChange={(e) => setYearsOfExperience(e.target.value)}
                      />
                    </div>

                    <div className="register-field">
                      <label htmlFor="register-fee">Consultation Fee (EGP)</label>
                      <input
                        id="register-fee"
                        type="number"
                        min="0"
                        placeholder="e.g. 300"
                        value={consultationFee}
                        onChange={(e) => setConsultationFee(e.target.value)}
                      />
                    </div>
                  </>
                )}

                {/* Password */}
                <div className="register-field">

                  <label htmlFor="register-password">
                    Password <span>*</span>
                  </label>

                  <div className="register-password-input">

                    <LockKeyhole size={16} />

                    <input
                      id="register-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="At least 8 characters with numbers"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={8}
                    />

                    <button
                      type="button"
                      className="register-password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>

                  </div>

                  <div className="register-password-strength">
                    <span></span>
                  </div>

                  <small className="register-hint">
                    Too short
                  </small>

                </div>

                {/* Confirm Password */}
                <div className="register-field">

                  <label htmlFor="register-confirm">
                    Confirm Password <span>*</span>
                  </label>

                  <div className="register-password-input">

                    <LockKeyhole size={16} />

                    <input
                      id="register-confirm"
                      type={
                        showConfirmPassword
                          ? "text"
                          : "password"
                      }
                      placeholder="Re-enter your password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />

                    <button
                      type="button"
                      className="register-password-toggle"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      aria-label="Toggle confirm password visibility"
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={16} />
                      ) : (
                        <Eye size={16} />
                      )}
                    </button>

                  </div>

                </div>

                {accountType === "doctor" && (
                  <div className="register-field">
                    <label>
                      How would you like to pay Clinika? <span>*</span>
                    </label>
                    <PlanPicker
                      value={billingPlan}
                      onChange={(v) => { setBillingPlan(v); setPlanInvalid(false); }}
                      disabled={loading || Boolean(doctorDone)}
                      invalid={planInvalid}
                    />
                  </div>
                )}

                {/* Terms */}
                <label className="register-terms">

                  <input
                    type="checkbox"
                    required
                  />

                  <span>
                    I agree to the{" "}
                    <Link to="/terms">
                      Terms of Service
                    </Link>
                    ,{" "}
                    <Link to="/privacy-policy">
                      Privacy Policy
                    </Link>
                    , and understand Clinika is a
                    non-diagnostic scheduling system.
                  </span>

                </label>

                {/* Submit Button */}
                <button
                  type="submit"
                  className="register-submit"
                  disabled={loading || Boolean(doctorDone)}
                >

                  <span>
                    {loading
                      ? "Creating Account..."
                      : `Create ${accountType === "patient"
                          ? "Patient"
                          : "Doctor"} Account`}
                  </span>

                  <ArrowRight size={17} />

                </button>

                {error && (
                  <p className="register-error" role="alert">
                    {error}
                  </p>
                )}

                {doctorDone && !doctorDone.redirecting && (
                  <div className="bl-doctor-done" role="status">
                    <h3>Your request was received</h3>
                    <p>{doctorDone.message || "You will be able to sign in once an admin approves your account."}</p>
                    {doctorDone.paymentError && <p>{doctorDone.paymentError}</p>}
                    <ol>
                      <li>An admin reviews your license details.</li>
                      <li>{doctorDone.plan === "commission"
                        ? "Once approved you can sign in and start receiving bookings. Nothing to pay upfront."
                        : "Once approved and your subscription is paid, patients can find and book you."}</li>
                    </ol>
                    <p style={{ marginTop: "0.7rem" }}><Link to="/">Back to Home</Link></p>
                  </div>
                )}

                {success && (
                  <p className="register-success" role="status">
                    {success}
                  </p>
                )}

              </form>

            </div>

            {/* Login Link */}
            <div className="register-login-prompt">

              <span>
                Already have a Clinika account?
              </span>

              <Link to="/login">
                Sign In to Patient or Doctor Portal
              </Link>

            </div>

          </section>

          {/* RIGHT SIDE */}
          <aside className="register-right">

            <div className="register-trust-card">

              {/* Trust Header */}
              <div className="register-trust-heading">

                <span>TRUST &amp; TRANSPARENCY</span>

                <strong>
                  <Star size={13} fill="currentColor" />
                  4.9/5.0
                </strong>

              </div>

              {/* Doctor Image */}
              <div className="register-doctor-image">

                <img
                  src="https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=700"
                  alt="Female doctor in a medical clinic"
                />

                <div className="register-doctor-caption">

                  <strong>
                    Dr. Salma Mansour, MD
                  </strong>

                  <small>
                    Consultant Cardiologist · New Cairo
                  </small>

                </div>

                <span className="register-doctor-verified">
                  <BadgeCheck size={17} />
                </span>

              </div>

              {/* Benefit 1 */}
              <div className="register-benefit">

                <span className="benefit-icon">
                  <Mail size={18} />
                </span>

                <div>

                  <strong>
                    Email Appointment Confirmation
                  </strong>

                  <p>
                    Receive verified booking details and appointment
                    schedule directly to your email.
                  </p>

                </div>

              </div>

              {/* Benefit 2 */}
              <div className="register-benefit">

                <span className="benefit-icon">
                  <LockKeyhole size={18} />
                </span>

                <div>

                  <strong>
                    Protected Account Data
                  </strong>

                  <p>
                    Industry standard encryption for your credentials
                    and appointments.
                  </p>

                </div>

              </div>

              {/* Benefit 3 */}
              <div className="register-benefit register-benefit-highlight">

                <span className="benefit-icon">
                  <BadgeCheck size={18} />
                </span>

                <div>

                  <strong>
                    Certified Syndicate Practitioners
                  </strong>

                  <p>
                    Connecting patients with accredited medical
                    specialists across Egypt.
                  </p>

                </div>

              </div>

            </div>

          </aside>

        </div>

        {/* Footer */}
        <footer className="register-bottom">

          <span>
            © 2025 Clinika Health, Inc. All rights reserved.
          </span>

          <div>

            <Link to="/privacy-policy">
              Privacy Policy
            </Link>

            <span>•</span>

            <Link to="/terms">
              Terms of Service
            </Link>

            <span>•</span>

            <Link to="/contact">
              Support
            </Link>

          </div>

        </footer>

      </main>
    </>
  );
}
