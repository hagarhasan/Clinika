import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Star,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { register, registerDoctor } from "../../api/authApi";
import { useAuth } from "../../context/AuthContext";
import { useSpecialties } from "../../hooks/useReferenceData";
import PlanPicker from "../../Components/billing/PlanPicker";
import { goToCheckout } from "../../utils/billing";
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
  const [specialtyId, setSpecialtyId] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [yearsOfExperience, setYearsOfExperience] = useState("");
  const [consultationFee, setConsultationFee] = useState("");
  const [billingPlan, setBillingPlan] = useState(null);
  const [planInvalid, setPlanInvalid] = useState(false);
  const [doctorDone, setDoctorDone] = useState(null);
  const specialtiesQuery = useSpecialties();
  const specialties = Array.isArray(specialtiesQuery.data?.data)
    ? specialtiesQuery.data.data
    : [];

  useEffect(() => {
    if (!token) return;

    if (role === "doctor") {
      navigate("/doctor-dashboard", { replace: true });
    } else if (role === "admin") {
      navigate("/admin-dashboard", { replace: true });
    } else {
      navigate("/patient-dashboard", { replace: true });
    }
  }, [navigate, token, role]);

  const handleRegister = async (event) => {
    event.preventDefault();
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
      if (yearsOfExperience !== "") {
        data.years_of_experience = Number(yearsOfExperience);
      }
      if (consultationFee !== "") {
        data.consultation_fee = Number(consultationFee);
      }
      data.billing_plan = billingPlan;
    }

    setLoading(true);

    try {
      if (accountType === "patient") {
        await register(data);
        setSuccess("Account created successfully! You can now sign in.");
      } else {
        const response = await registerDoctor(data);
        const billing = response?.billing || {};

        if (billing.checkout_url) {
          setSuccess("Request received. Taking you to the secure payment page…");
          setDoctorDone({ plan: billingPlan, redirecting: true });
          goToCheckout(billing.checkout_url);
          return;
        }

        setDoctorDone({
          plan: billingPlan,
          message: response?.message,
          paymentError: billing.payment_error || "",
        });
      }
    } catch (registrationError) {
      setError(registrationError?.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Helmet>
        <title>Create Account | Clinika</title>
      </Helmet>

      <main className="register-page py-4 py-lg-5">
        <div className="container-xl">
          <Link
            to="/"
            className="link-secondary text-decoration-none d-inline-flex align-items-center gap-2 mb-4"
          >
            <ArrowLeft size={17} aria-hidden="true" />
            <span>Back to Home</span>
          </Link>

          <header className="register-intro d-flex flex-column flex-md-row justify-content-between align-items-md-end gap-4 p-3 p-md-4 p-lg-5 mb-4 mb-lg-5">
            <div>
              <span className="badge rounded-pill bg-primary-subtle text-primary-emphasis border border-primary-subtle px-3 py-2">
                <ShieldCheck size={14} className="me-1" aria-hidden="true" />
                Secure healthcare access
              </span>
              <h1 className="display-6 fw-bold mt-3 mb-2">
                Create your <span className="text-primary">Clinika</span> account
              </h1>
              <p className="text-body-secondary mb-0">
                Manage your healthcare appointments and connect with verified
                practitioners.
              </p>
            </div>

            <div className="d-flex align-items-center gap-3 bg-body border rounded-3 p-3 shadow-sm">
              <span className="d-inline-flex align-items-center justify-content-center rounded-3 bg-primary-subtle text-primary p-3">
                <ShieldCheck size={22} aria-hidden="true" />
              </span>
              <div>
                <strong className="d-block">Egyptian Medical Syndicate</strong>
                <span className="small text-body-secondary">
                  Verified practitioners
                </span>
              </div>
            </div>
          </header>

          <div className="row g-4 align-items-start">
            <section className="col-12 col-lg-7 col-xl-8" aria-label="Create account">
              <div className="row g-3 mb-3">
                <div className="col-12 col-md-6">
                  <button
                    type="button"
                    className={`register-account-type btn w-100 h-100 text-start p-3 ${
                      accountType === "patient" ? "is-selected" : ""
                    }`}
                    onClick={() => setAccountType("patient")}
                    aria-pressed={accountType === "patient"}
                  >
                    <span className="d-flex align-items-start gap-3">
                      <span className="register-account-icon d-inline-flex align-items-center justify-content-center rounded-3 p-2">
                        <UserRound size={22} aria-hidden="true" />
                      </span>
                      <span>
                        <strong className="d-block">Patient account</strong>
                        <span className="small d-block mt-1">
                          Book visits and manage your appointments.
                        </span>
                      </span>
                    </span>
                  </button>
                </div>

                <div className="col-12 col-md-6">
                  <button
                    type="button"
                    className={`register-account-type btn w-100 h-100 text-start p-3 ${
                      accountType === "doctor" ? "is-selected" : ""
                    }`}
                    onClick={() => setAccountType("doctor")}
                    aria-pressed={accountType === "doctor"}
                  >
                    <span className="d-flex align-items-start gap-3">
                      <span className="register-account-icon d-inline-flex align-items-center justify-content-center rounded-3 p-2">
                        <Stethoscope size={22} aria-hidden="true" />
                      </span>
                      <span>
                        <strong className="d-block">Doctor account</strong>
                        <span className="small d-block mt-1">
                          Join our verified network and manage your clinic.
                        </span>
                      </span>
                    </span>
                  </button>
                </div>
              </div>

              <div className="card register-panel overflow-hidden">
                <div className="card-body register-panel-heading p-3 p-md-4 border-bottom">
                  <div className="d-flex align-items-center justify-content-between gap-3">
                    <div>
                      <h2 className="h4 fw-bold mb-1">
                        {accountType === "patient" ? "Patient details" : "Doctor details"}
                      </h2>
                      <p className="text-body-secondary mb-0">
                        {accountType === "patient"
                          ? "Create an account to book appointments."
                          : "Create your verified practitioner account."}
                      </p>
                    </div>
                    <span className="d-none d-sm-inline-flex align-items-center justify-content-center rounded-circle bg-primary-subtle text-primary p-3">
                      <ShieldCheck size={21} aria-hidden="true" />
                    </span>
                  </div>
                </div>

                <form className="card-body p-3 p-md-4" onSubmit={handleRegister}>
                  <div className="mb-3">
                    <label className="form-label fw-semibold" htmlFor="register-name">
                      Full legal name <span className="text-danger">*</span>
                    </label>
                    <input
                      id="register-name"
                      className="form-control"
                      type="text"
                      autoComplete="name"
                      placeholder="e.g. Youssef Tarek El-Sayed"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      required
                    />
                  </div>

                  <div className="row g-3 mb-3">
                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold" htmlFor="register-email">
                        Email address <span className="text-danger">*</span>
                      </label>
                      <div className="input-group">
                        <span className="input-group-text">
                          <Mail size={17} aria-hidden="true" />
                        </span>
                        <input
                          id="register-email"
                          className="form-control"
                          type="email"
                          autoComplete="email"
                          placeholder="name@domain.com"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold" htmlFor="register-phone">
                        Egyptian mobile number <span className="text-danger">*</span>
                      </label>
                      <div className="input-group">
                        <span className="input-group-text">EG +20</span>
                        <input
                          id="register-phone"
                          className="form-control"
                          type="tel"
                          autoComplete="tel-national"
                          placeholder="101 234 5678"
                          value={phone}
                          onChange={(event) => setPhone(event.target.value)}
                          required
                        />
                      </div>
                      <div className="form-text">Enter your 10-digit mobile number.</div>
                    </div>
                  </div>

                  {accountType === "doctor" && (
                    <div className="row g-3 mb-3">
                      <div className="col-12 col-md-6">
                        <label className="form-label fw-semibold" htmlFor="register-specialty">
                          Specialty <span className="text-danger">*</span>
                        </label>
                        <select
                          id="register-specialty"
                          className="form-select"
                          value={specialtyId}
                          onChange={(event) => setSpecialtyId(event.target.value)}
                          required
                        >
                          <option value="">
                            {specialtiesQuery.isLoading
                              ? "Loading specialties…"
                              : "Select your specialty"}
                          </option>
                          {specialties.map((specialty) => (
                            <option key={specialty.id} value={specialty.id}>
                              {specialty.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-12 col-md-6">
                        <label className="form-label fw-semibold" htmlFor="register-license">
                          Medical license number <span className="text-danger">*</span>
                        </label>
                        <input
                          id="register-license"
                          className="form-control"
                          type="text"
                          autoComplete="off"
                          placeholder="Syndicate license number"
                          value={licenseNumber}
                          onChange={(event) => setLicenseNumber(event.target.value)}
                          required
                          minLength={3}
                        />
                      </div>

                      <div className="col-12 col-md-6">
                        <label className="form-label fw-semibold" htmlFor="register-years">
                          Years of experience
                        </label>
                        <input
                          id="register-years"
                          className="form-control"
                          type="number"
                          min="0"
                          max="70"
                          placeholder="e.g. 8"
                          value={yearsOfExperience}
                          onChange={(event) => setYearsOfExperience(event.target.value)}
                        />
                      </div>

                      <div className="col-12 col-md-6">
                        <label className="form-label fw-semibold" htmlFor="register-fee">
                          Consultation fee (EGP)
                        </label>
                        <input
                          id="register-fee"
                          className="form-control"
                          type="number"
                          min="0"
                          placeholder="e.g. 300"
                          value={consultationFee}
                          onChange={(event) => setConsultationFee(event.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  <div className="row g-3 mb-3">
                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold" htmlFor="register-password">
                        Password <span className="text-danger">*</span>
                      </label>
                      <div className="input-group">
                        <span className="input-group-text">
                          <LockKeyhole size={17} aria-hidden="true" />
                        </span>
                        <input
                          id="register-password"
                          className="form-control"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="At least 8 characters"
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          required
                          minLength={8}
                        />
                        <button
                          type="button"
                          className="btn btn-outline-secondary"
                          onClick={() => setShowPassword((visible) => !visible)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          aria-pressed={showPassword}
                        >
                          {showPassword ? (
                            <EyeOff size={17} aria-hidden="true" />
                          ) : (
                            <Eye size={17} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      <div className="form-text">Use at least 8 characters.</div>
                    </div>

                    <div className="col-12 col-md-6">
                      <label className="form-label fw-semibold" htmlFor="register-confirm">
                        Confirm password <span className="text-danger">*</span>
                      </label>
                      <div className="input-group">
                        <span className="input-group-text">
                          <LockKeyhole size={17} aria-hidden="true" />
                        </span>
                        <input
                          id="register-confirm"
                          className="form-control"
                          type={showConfirmPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="Re-enter your password"
                          value={confirmPassword}
                          onChange={(event) => setConfirmPassword(event.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="btn btn-outline-secondary"
                          onClick={() => setShowConfirmPassword((visible) => !visible)}
                          aria-label={
                            showConfirmPassword
                              ? "Hide confirm password"
                              : "Show confirm password"
                          }
                          aria-pressed={showConfirmPassword}
                        >
                          {showConfirmPassword ? (
                            <EyeOff size={17} aria-hidden="true" />
                          ) : (
                            <Eye size={17} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {accountType === "doctor" && (
                    <div className="mb-3">
                      <label className="form-label fw-semibold">
                        Choose a payment plan <span className="text-danger">*</span>
                      </label>
                      <PlanPicker
                        value={billingPlan}
                        onChange={(value) => {
                          setBillingPlan(value);
                          setPlanInvalid(false);
                        }}
                        disabled={loading || Boolean(doctorDone)}
                        invalid={planInvalid}
                      />
                    </div>
                  )}

                  <div className="form-check mb-3">
                    <input
                      id="register-terms"
                      className="form-check-input"
                      type="checkbox"
                      required
                    />
                    <label className="form-check-label" htmlFor="register-terms">
                      I agree to the <Link to="/terms">Terms of Service</Link> and{" "}
                      <Link to="/privacy">Privacy Policy</Link>, and understand Clinika is a
                      non-diagnostic scheduling system.
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="register-submit btn btn-primary btn-lg w-100 d-flex align-items-center justify-content-center gap-2"
                    disabled={loading || Boolean(doctorDone)}
                  >
                    <span>
                      {loading
                        ? "Creating account…"
                        : `Create ${accountType === "patient" ? "Patient" : "Doctor"} Account`}
                    </span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </button>

                  {error && (
                    <div className="alert alert-danger mt-3 mb-0" role="alert">
                      {error}
                    </div>
                  )}

                  {success && (
                    <div className="alert alert-success mt-3 mb-0" role="status">
                      {success}
                    </div>
                  )}

                  {doctorDone && !doctorDone.redirecting && (
                    <div className="alert alert-info mt-3 mb-0" role="status">
                      <h3 className="h6 fw-bold">Your request was received</h3>
                      <p className="mb-2">
                        {doctorDone.message ||
                          "You will be able to sign in once an admin approves your account."}
                      </p>
                      {doctorDone.paymentError && (
                        <p className="mb-2">{doctorDone.paymentError}</p>
                      )}
                      <ol className="mb-2">
                        <li>An admin reviews your license details.</li>
                        <li>
                          {doctorDone.plan === "commission"
                            ? "Once approved you can sign in and start receiving bookings. Nothing to pay upfront."
                            : "Once approved and your subscription is paid, patients can find and book you."}
                        </li>
                      </ol>
                      <Link to="/" className="alert-link">
                        Back to Home
                      </Link>
                    </div>
                  )}
                </form>
              </div>

              <p className="text-center text-body-secondary mt-4 mb-0">
                Already have a Clinika account?{" "}
                <Link to="/login" className="fw-semibold">
                  Sign in
                </Link>
              </p>
            </section>

            <aside className="col-12 col-lg-5 col-xl-4">
              <div className="card register-panel overflow-hidden">
                <div className="card-body d-flex align-items-center justify-content-between gap-3">
                  <span className="small fw-semibold text-body-secondary text-uppercase">
                    Trust &amp; transparency
                  </span>
                  <span className="d-inline-flex align-items-center gap-1 fw-semibold text-warning">
                    <Star size={15} fill="currentColor" aria-hidden="true" />
                    4.9/5.0
                  </span>
                </div>

                <div className="register-doctor-media">
                  <div className="ratio ratio-16x9">
                    <img
                      className="register-doctor-photo"
                      src="https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=700"
                      alt="Female doctor in a medical clinic"
                    />
                    <div className="register-doctor-caption d-flex flex-column justify-content-end p-3">
                      <strong className="text-white">Dr. Salma Mansour, MD</strong>
                      <span className="small text-white">
                        Consultant Cardiologist · New Cairo
                      </span>
                    </div>
                  </div>
                  <span className="position-absolute top-0 end-0 m-3 badge rounded-pill bg-body text-primary p-2">
                    <BadgeCheck size={17} aria-label="Verified practitioner" />
                  </span>
                </div>

                <div className="list-group list-group-flush">
                  <div className="list-group-item d-flex align-items-start gap-3 py-3">
                    <span className="d-inline-flex align-items-center justify-content-center rounded-3 bg-primary-subtle text-primary p-2">
                      <Mail size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <strong className="d-block">Appointment confirmations</strong>
                      <span className="small text-body-secondary">
                        Receive verified booking details and appointment schedules.
                      </span>
                    </div>
                  </div>

                  <div className="list-group-item d-flex align-items-start gap-3 py-3">
                    <span className="d-inline-flex align-items-center justify-content-center rounded-3 bg-primary-subtle text-primary p-2">
                      <LockKeyhole size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <strong className="d-block">Protected account data</strong>
                      <span className="small text-body-secondary">
                        Your credentials and appointments stay protected.
                      </span>
                    </div>
                  </div>

                  <div className="list-group-item d-flex align-items-start gap-3 py-3">
                    <span className="d-inline-flex align-items-center justify-content-center rounded-3 bg-primary-subtle text-primary p-2">
                      <BadgeCheck size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <strong className="d-block">Verified practitioners</strong>
                      <span className="small text-body-secondary">
                        Connect with accredited medical specialists across Egypt.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </div>

          <footer className="d-flex flex-column flex-sm-row justify-content-between align-items-center gap-3 border-top mt-4 mt-lg-5 pt-3 small text-body-secondary">
            <span>© 2025 Clinika Health, Inc. All rights reserved.</span>
            <nav className="d-flex flex-wrap justify-content-center gap-3" aria-label="Legal">
              <Link to="/privacy">Privacy Policy</Link>
              <Link to="/terms">Terms of Service</Link>
              <Link to="/contact">Support</Link>
            </nav>
          </footer>
        </div>
      </main>
    </>
  );
}
