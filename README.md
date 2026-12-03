# Clinika

**Verified Care Coordination, Real-Time Clinic Scheduling & Patient Health Hub**

Clinika is a full-featured healthcare coordination platform designed to bridge the gap between patients, doctors, and clinic administrators. Instead of relying on phone calls, manual appointment books, and scattered paper prescriptions, Clinika brings discovery, real-time booking, virtual or in-person consultations, clinical follow-ups, and clinic billing into one unified, privacy-first experience.

---

## Why Clinika? (The Idea)

Finding the right doctor and managing a visit is often unnecessarily stressful on both sides of the clinic desk:

- **For patients**, booking an appointment usually means calling multiple clinics just to ask who is available, guessing consultation fees, waiting in line, and trying not to lose paper prescriptions or visit notes afterward.
- **For doctors**, managing schedules across clinic locations, confirming or rescheduling requests, running online consultations, and keeping patient visit histories organized takes time away from actual care.
- **For clinic & platform operators**, maintaining trust means verifying every practitioner's credentials, keeping schedules accurate, and tracking subscriptions, commissions, and payouts without compromising patient privacy.

**Clinika solves this by turning care coordination into a clear, connected workflow:**
Patients discover verified specialists with transparent pricing and real-time slot availability, book in-person or video visits in seconds, and receive structured digital records and prescriptions in their personal health portal—while doctors manage their availability, patient visits, and earnings from one dedicated workspace.

> **Non-Diagnostic Platform Scope:** Clinika strictly administers appointment scheduling, verified practitioner directories, clinic coordination, and post-visit documentation. It is built to support real clinical workflows, not replace medical advice or diagnosis.

---

## Core Experiences

### 1. For Patients — From Discovery to Follow-Up
- **Smart Doctor Discovery:** Browse and filter verified specialists by medical specialty, doctor name, clinic location/city, consultation fee range, gender, rating, and live availability (*Today*, *Tomorrow*, *This Week*).
- **Real-Time Slot Selection:** View each doctor's verified credentials, clinical focus areas, languages spoken, clinic address, and upcoming working days—non-working days and full slots are automatically disabled so patients only pick genuinely open times.
- **In-Person & Video Consultations:** Book traditional clinic visits or schedule online video sessions with integrated meeting links.
- **Seamless Booking & Checkout:** In-person visits confirm smoothly against clinic schedules, while online consultations support secure card checkout with automatic slot holds and payment status verification.
- **Personal Health Portal:**
  - Track upcoming, completed, and cancelled appointments, or cancel/reschedule within clinic policy.
  - Access **Medical Records** (symptoms, diagnosis, treatment plans, doctor notes, and follow-up dates) anytime.
  - View **Digital Prescriptions** with structured medication details (dosage, frequency, duration, and instructions).
  - Receive timely in-app notifications and email reminders ahead of upcoming visits.
  - Leave verified reviews for doctors after completed consultations.

### 2. For Doctors — Practice Management & Clinical Workflow
- **Credentialed Onboarding:** Doctors apply with their medical license, specialty, education, and clinical background. Profiles remain private until reviewed and approved by an administrator.
- **Flexible Schedule & Time-Off Control:** Define recurring weekly working hours, consultation slot duration, fees, online consultation availability, and specific time-off blocks—the booking calendar updates in real time.
- **Appointment & Consultation Flow:**
  - Review incoming booking requests and accept or reject them with instant patient updates.
  - Attach or manage video consultation links for online appointments.
  - Issue **Medical Records & Prescriptions (`Records & Rx`)** directly from confirmed or completed appointments, automatically notifying the patient.
- **Billing & Earnings Transparency:**
  - Choose between a **Subscription Plan** (Weekly or Monthly) or a **Per-Visit Commission Plan**.
  - Monitor real-time earnings, inspect a line-by-line commission ledger (`due` vs. `paid`), and settle outstanding dues online.

### 3. For Administrators — Trust, Operations & Financial Governance
- **Dedicated Admin Portal:** Administrators sign in through a segregated `/admin-login` portal separate from the patient and doctor login flow.
- **Practitioner Verification:** Review pending doctor applications, inspect credentials, and approve or reject listings with automated email notifications.
- **Clinic & Catalog Management:** Manage medical specialties, clinic locations, user accounts, appointments, contact inquiries, and admin team permissions.
- **Billing & Revenue Oversight:** Track all-time and monthly subscription income, active or expiring doctor plans, commission ledgers, online payments, and refunds.
- **Operational Audits & Reporting:** Monitor platform metrics and immutable activity logs for compliance and accountability.

---

## Built Around Trust, Privacy & Usability

- **Strict Medical Privacy:** Clinical records and prescriptions are accessible **only** to the patient and the authorized doctors they have booked appointments with. Platform administrators manage operations and audit logs, but **cannot read private medical records or prescriptions**.
- **Verified Directory Guarantees:** Only active, admin-approved doctors appear in search results and accept bookings. Built-in safeguards also prevent doctors from booking appointments with themselves.
- **Light & Dark Mode Everywhere:** Full theme switching across both the public website and all three dashboards, saved automatically to match user preference.
- **Responsive Across Devices:** Designed to work cleanly across desktop monitors, laptops, and mobile screens.

---

## Project Architecture & Tech Overview

While Clinika is built around real healthcare workflows, the codebase is cleanly split into two parts:

```text
Clinika/
├── front-end/   # Patient, Doctor, Admin portals & public booking experience
└── Backend/     # REST API, scheduling engine, auth, billing & notifications
```

- **Frontend (`front-end/`):** React, React Router, TanStack Query, Bootstrap, Lucide Icons, and custom theme/dashboard styling built with Vite.
- **Backend (`Backend/`):** Node.js & Express REST API backed by PostgreSQL (Neon), with Zod validation, JWT role-based authentication, Paymob payment integration (plus a mock gateway for local demos), Resend transactional emails, Cloudinary image uploads, and interactive Swagger API documentation.

---

## Running Locally

### 1. Start the Backend API

1. Navigate to the backend folder and install dependencies:
   ```bash
   cd Backend
   npm install
   ```
2. Create a `.env` file based on [`.env.example`](Backend/.env.example) and configure your PostgreSQL `DATABASE_URL` and `SECRET_KEY` (other integrations such as Resend, Cloudinary, and Paymob are optional or support mock/fallback behavior in development).
3. Initialize the database schema and optionally seed demo data (specialties, clinic, sample doctors, and an admin account):
   ```bash
   npm run db:migrate
   npm run seed
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
   The API runs on `http://localhost:8000` with interactive Swagger documentation at `http://localhost:8000/docs`. For full backend configuration details, see [`Backend/README.md`](Backend/README.md).

### 2. Start the Frontend App

1. Open a new terminal in `front-end/` and install dependencies:
   ```bash
   cd front-end
   npm install
   ```
2. Optionally create a `.env` file based on [`front-end/.env.example`](front-end/.env.example) pointing `VITE_API_URL` to your local backend:
   ```env
   VITE_API_URL=http://localhost:8000
   ```
3. Launch the development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

---

## Key Routes at a Glance

| Area | Route | Purpose |
|---|---|---|
| Public | `/` | Landing page, specialty explorer & quick doctor search |
| Public | `/doctors` | Filterable verified doctor directory |
| Public | `/doctors/doctor_profile/:id` | Doctor bio, credentials, reviews & real-time slot picker |
| Auth | `/login` & `/register` | Patient & Doctor authentication and onboarding |
| Auth | `/admin-login` | Dedicated Administrator sign-in portal |
| Portals | `/patient-dashboard` | Patient appointments, medical records & prescriptions |
| Portals | `/doctor-dashboard` | Doctor schedule, visit workflow, Records & Rx, and billing |
| Portals | `/admin-dashboard` | Verification, catalog, reports, billing & team management |
