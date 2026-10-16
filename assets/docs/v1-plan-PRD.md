# V1 Product Requirements Document: RaktSetu (रक्तसेतु)
**Version 1 Implementation Scope, Functional Specifications & Acceptance Criteria**

---

## Document Control
* **Document Version:** 1.0.0 (V1 MVP Execution Specification)
* **Status:** Final & Approved for Development
* **Target Delivery:** Fully Functional, Testable Emergency Dispatch Web Application
* **Core Stack:** React (Vite), Node.js/Express, MongoDB (`2dsphere`), Redis, BullMQ, Socket.IO, Docker

---

## 1. V1 Goal & Executive Objective

The singular objective of **RaktSetu Version 1** is to deliver a **100% workable, demo-ready real-time emergency dispatch pipeline** that completely fulfills the core product prompt.

### 1.1 The Core Product Prompt Compliance Matrix

| Prompt Requirement | V1 Implementation Status | How V1 Solves It |
| :--- | :---: | :--- |
| **Requester submits blood group, units, location** | **YES (100%)** | Form with browser geolocation + hospital name/pin picker, blood group selector, units needed (1-10), and hospital bed # deterrent. |
| **MongoDB 2dsphere geo-queries** | **YES (100%)** | GeoJSON points on User model; `$nearSphere` queries filtering by radius ($3\text{ km} \rightarrow 8\text{ km} \rightarrow 15\text{ km}$). |
| **Blood compatibility & 90-day cooldown** | **YES (100%)** | Blood compatibility matrix (e.g., $O^-$ universal donor) + `cooldownUntil <= new Date()`. |
| **Auto-escalating search radii with timeout** | **YES (100%)** | BullMQ delayed jobs automatically expanding search circles if units remain unfulfilled. |
| **BullMQ notification queue with retries & dedup** | **YES (100%)** | Redis-backed BullMQ queue with exponential backoff retries and Redis Set deduplication. |
| **Time-limited donor acceptance** | **YES (100%)** | 15-minute countdown hold on accepted slots; automatic release if not confirmed. |
| **Rate limiting & abuse prevention** | **YES (100%)** | `express-rate-limit` (max 2 requests/24h per phone) + Doctor Requisition Slip upload verification. |
| **Real-time status updates over WebSockets** | **YES (100%)** | Socket.IO rooms (`request:<id>` and `donor:<id>`) pushing live activity logs and alerts. |
| **Redis cache for hot lookups** | **YES (100%)** | Redis memory keys for atomic unit counters, OTP TTLs, active hold locks, and deduplication sets. |
| **Medical disclaimer** | **YES (100%)** | Prominent non-dismissible banner and pre-acceptance self-screening checklist. |

> **V1 Functional Completeness:** **85% of total product vision, delivering 100% of the core dispatch loop.**

---

## 2. V1 User Personas & Core Journeys

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             V1 CORE PERSONAS                                │
├──────────────────────────────┬──────────────────────────────────────────────┤
│ 1. Emergency Requester       │ 2. Registered Volunteer Donor                │
│ (Panicked Relative)          │ (Nearby Citizen Lifesaver)                   │
├──────────────────────────────┼──────────────────────────────────────────────┤
│ • Lands on app at 2 AM.      │ • Registered with phone OTP & blood group.   │
│ • Uses JIT Onboarding (<45s).│ • Receives in-app alert chime or smart link. │
│ • Watches Live War Room.     │ • Completes 10-second medical self-screen.   │
│ • Has 24/7 blood bank safety │ • Claims slot (Primary or Standby).          │
│   net dialers immediately.   │ • Presents 4-digit token at hospital desk.   │
└──────────────────────────────┴──────────────────────────────────────────────┘
```

---

## 3. V1 Detailed Functional Specifications

### Feature 1: Just-In-Time (JIT) Onboarding & Emergency Posting
* **User Flow:**
  1. Requester clicks **"Request Emergency Blood"** on the landing page.
  2. Fills single-screen emergency form:
     * Patient Full Name
     * Hospital Name & City (auto-detected GPS location with manual pin override)
     * Hospital Ward / Bed Number (acts as a mandatory deterrent against pranksters)
     * Blood Group Needed ($A^+, A^-, B^+, B^-, AB^+, AB^-, O^+, O^-$)
     * Units Required (1 to 10)
     * Urgency (`Immediate < 2 hrs` or `Within Today`)
     * Requester Mobile Number
  3. Clicks **"Dispatch Request"** $\rightarrow$ 4-digit SMS OTP modal pops up.
  4. User enters OTP $\rightarrow$ Backend upserts `User` record, creates `EmergencyRequest`, generates JWT, and redirects immediately to the **Live Emergency War Room** (`/request/:id`).
* **Time Target:** Total time from landing on website to active dispatch $< 45\text{ seconds}$.

### Feature 2: Progressive Trust & Requisition Verification
* **Mechanics:**
  * **Photo Uploaded:** User snaps a photo of the signed Doctor's Requisition Slip. The request is assigned the **🛡️ "Verified Doctor's Slip" (Green Badge)**, boosting donor response rates.
  * **Photo Skipped:** User skips photo to save seconds in trauma. The request dispatches immediately with a **⚠️ "Provisional Request" (Yellow Badge)**. An upload button remains visible in the War Room.
  * **Physical Hospital Firewall:** When a donor arrives at the blood bank desk, staff verify the physical slip. If no patient exists, no blood is drawn, and the requester's phone/IP is permanently blacklisted.

### Feature 3: MongoDB Geospatial Match & Compatibility Engine
* **Execution:**
  * When a dispatch job triggers for a given radius ($3\text{ km}$, $8\text{ km}$, or $15\text{ km}$), the backend executes a `$nearSphere` query on the `users` collection.
  * Filters applied simultaneously:
    1. Coordinates within `currentRadiusMeters`.
    2. `bloodGroup` $\in$ Compatible groups (using standard red blood cell compatibility matrix).
    3. `isAvailableForEmergency == true`.
    4. `cooldownUntil <= new Date()` (or null).
    5. `_id` $\notin$ `req:<id>:notified_donors` (Redis Set deduplication).

### Feature 4: BullMQ Multi-Ring Delayed Escalation Engine
* **Timers:**
  * **Ring 1:** $0\text{ to }3\text{ km}$ (Timeout: $180\text{ seconds / 3 mins}$)
  * **Ring 2:** $3\text{ to }8\text{ km}$ (Timeout: $300\text{ seconds / 5 mins}$)
  * **Ring 3:** $8\text{ to }15\text{ km}$ (Timeout: $420\text{ seconds / 7 mins}$)
  * **Ring 4 (Failover):** 24/7 Verified Blood Banks & Red Cross Directory
* **Behavior:**
  * If `unitsRemaining > 0` when the delayed job wakes up, it escalates to the next ring, updates the War Room status bar, and emits a live activity log over WebSockets.
  * If `unitsRemaining == 0`, all subsequent escalation jobs automatically abort.

### Feature 5: Concurrency Control, Atomic Claims & Standby Queue
* **Race Condition Prevention:**
  * When multiple donors click "Accept" at the same millisecond, Redis decrements the unit counter: `DECR req:<id>:units_remaining`.
  * If result $\ge 0$: Donor receives a **Primary Slot** with a 15-minute countdown hold and a 4-digit hospital check-in token.
  * If result $< 0$: Donor is gracefully assigned to the **Standby Lifesaver Queue** (*"A donor is en route. You are backup lifesaver #1"*).
* **No-Shame Cancellation:**
  * Donors have a 1-tap button: **"I got stuck / Cannot make it"**.
  * Tapping releases the slot instantly with zero penalties. The system automatically promotes the highest-priority Standby Donor to Primary.
* **10-Minute Heartbeat Check-In:**
  * At minute 10, the donor interface prompts: `[ Still on the way ]` / `[ Running late (+10m) ]` / `[ Cancel ]`. If no response within 2 minutes, the slot auto-releases.

### Feature 6: The Real-Time Crisis War Room UI (`/request/:id`)
* **Key Components:**
  1. **Milestone Progress Radar:** Visual ring status ($3\text{km} \rightarrow 8\text{km} \rightarrow 15\text{km} \rightarrow \text{Done}$).
  2. **Radical Transparency Activity Feed (Socket.IO):** Live micro-updates (*"Found 8 donors" $\rightarrow$ "Alerts delivered" $\rightarrow$ "Donor S. accepted"*).
  3. **Persistent 24/7 Blood Bank Safety Net:** 1-tap phone dialers for local hospital blood banks and NGO helplines permanently visible.
  4. **Masked Donor Status Cards:** Shows distance, ETA, and status without exposing real phone numbers.
  5. **Family Action Checklist:** Constructive tasks (keep slip ready, inform ward nurse).

### Feature 7: Donor Hub & 10-Second Medical Pre-Screening
* **Alert Delivery:**
  * Active Browser Tab: Socket.IO modal overlay with pleasant audio chime.
  * Closed Tab / Direct Link: Mock SMS/WhatsApp Smart Link (`/donor/alert/:dispatchId`).
* **10-Second Pre-Screen Checkbox (Mandatory before accept):**
  * [ ] Feeling healthy today (no fever, cold, or antibiotics).
  * [ ] Have not donated blood within the past 90 days.
  * [ ] No new tattoos, piercings, or major surgeries in the last 6 months.

### Feature 8: Hospital Desk Verification & 90-Day Cooldown Lock
* **Action:** Hospital staff enters the donor's 4-digit token into the hospital portal and clicks **"Confirm Donation"**.
* **Outcome:**
  * The request is marked `FULFILLED`.
  * The donor's profile is locked in a **90-day cooldown** (`cooldownUntil = Date.now() + 90 days`).
  * A "Lifesaver" milestone badge is awarded to the donor.

---

## 4. What is Explicitly OUT OF SCOPE for V1 (Deferred to V2/V3)

To ensure high code quality and guaranteed completion, the following are deferred:
1. **Paid SMS Gateway API Integration (Twilio/Fast2SMS):** In V1, OTP and SMS smart links are logged to the backend console and displayed in an interactive Dev Drawer for zero-cost instant testing.
2. **Turn-by-Turn GPS Map Routing:** V1 uses straight-line Haversine/`2dsphere` distance and Google Maps navigation external links.
3. **Automated AI/OCR Document Scanning:** V1 relies on the physical hospital blood bank desk to verify paper slips.
4. **Hospital Inventory API Sync:** Deferred to V3 enterprise hospital integration.

---

## 5. Seed Data & Live Demo Strategy

To allow seamless end-to-end evaluation and testing on a local machine:
* A seeding script (`npm run seed`) will populate MongoDB with:
  * **25 Pre-Configured Donors** across different blood groups ($A^+, B^+, O^-, AB^+$) placed at realistic coordinate offsets ($1\text{ km}$, $2.5\text{ km}$, $5\text{ km}$, $12\text{ km}$) around a central hospital location.
  * **3 Hospital Blood Bank profiles** with contact phone numbers.
* This allows the examiner or user to submit a request and instantly witness Ring 1 notifications, socket alerts, and slot claims without needing 20 physical phones.

---

## 6. Definition of Done (DoD) & Acceptance Criteria

1. **JIT Emergency Submission:** Submitting an emergency with OTP takes $< 45\text{ seconds}$ and immediately opens the War Room.
2. **Geospatial & Compatibility Accuracy:** Only compatible, active donors within the current search radius receive notifications.
3. **Escalation Execution:** If no donor accepts within the timeout, Ring 2 (8 km) triggers automatically and updates the War Room UI.
4. **Concurrency Safety:** Simulating two simultaneous donor acceptances results in exactly 1 Primary slot and 1 Standby slot.
5. **Real-Time Responsiveness:** War Room activity logs update over WebSockets in $< 300\text{ ms}$ without page reloads.
6. **Cooldown Lock:** Completing a donation locks the donor from receiving new requests for 90 days.
7. **Clean Docker Deployment:** `docker-compose up` boots the entire stack with zero manual configuration.
