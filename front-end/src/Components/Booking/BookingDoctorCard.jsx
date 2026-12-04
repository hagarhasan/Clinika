import { Link } from "react-router-dom";
import {
  ArrowLeftRight,
  Banknote,
  Check,
  Clock,
  MapPin,
  UserRound,
} from "lucide-react";
import clinikaLogo from "../../assets/clinika-logo.png";


export default function BookingDoctorCard({ doctor, name, specialty, location, price, image }) {
  const specialtyText =
    typeof specialty === "object"
      ? specialty?.name || "Specialty unavailable"
      : specialty || "Specialty unavailable";

  const locationText =
    typeof location === "object"
      ? location?.city || location?.name || ""
      : location || "";

  return (
    <div className="booking-doctor-card">
      <div className="booking-doctor-info">
       <div
  className="booking-doctor-avatar"
  style={{
    position: "relative",
    width: "150px",
    height: "150px",
    minWidth: "150px",
    flex: "0 0 150px",
    backgroundColor: "#fff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: "12px",
    padding: "12px",
    boxSizing: "border-box",
  }}
>
  <img
    src={clinikaLogo}
    alt={name}
    style={{
      width: "100%",
      height: "100%",
      objectFit: "contain",
      objectPosition: "center",
    }}
    onError={(event) => {
      event.currentTarget.style.display = "none";
      event.currentTarget.nextElementSibling.style.display = "flex";
    }}
  />
          <div
            className="booking-avatar-placeholder"
            style={{
              display: image ? "none" : "flex",
            }}
          >
            <UserRound size={32} />
          </div>
          <span><Check size={11} /></span>
        </div>
        <div className="booking-doctor-details">
          <h3>{name}{Number(doctor?.rating_avg ?? doctor?.rating) >= 4.5 && <span className="top-rated">Top Rated</span>}</h3>
          <p className="doctor-specialty">{specialtyText}</p>
          <div className="doctor-meta">
            {locationText && <span><MapPin size={12} />{locationText}</span>}
            <span><Clock size={12} />30 Min Consultations</span>
            <strong><Banknote size={12} />{price} EGP / visit</strong>
          </div>
        </div>
      </div>
      <Link to="/doctors" className="change-doctor-btn btn btn-outline-primary">
        <ArrowLeftRight size={13} />
        Change Doctor
      </Link>
    </div>
  );
}
