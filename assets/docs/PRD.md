# Product Requirements Document (PRD): RaktSetu (रक्तसेतु)
**Real-Time Emergency Blood Dispatch & Donor Logistics Platform**

---

## Document Control
* **Document Version:** 1.0.0 (Master Architecture & Product Specification)
* **Status:** Approved for Implementation
* **Author:** Lead Systems Architect & Senior Product Manager
* **Target Platforms:** Web-First Responsive (Mobile Web, Tablet, Desktop)
* **Core Technology Stack:** React (Vite), Node.js / Express, MongoDB (`2dsphere`), Redis, BullMQ, Socket.IO, Docker

---

## 1. Executive Summary & Vision

### 1.1 The Core Problem
In an acute medical crisis (trauma surgery, postpartum hemorrhage, thalassemia, or dengue thrombocytopenia), blood is required within 30 to 120 minutes. Today, patient relatives face a fragmented, high-friction nightmare:
1. **The WhatsApp Forward Chaos:** Broadcast messages are sent into family and community groups. They are slow, reach people in distant cities, broadcast unverified phone numbers, and suffer from zero coordination (either nobody shows up, or 10 people show up after the requirement is already met).
2. **The "Black Hole" Panic:** Relatives wait helplessly in hospital corridors with zero visibility into whether someone is actually coming, leading to extreme panic and wasted critical time.
3. **Liquidity Failure at 2 AM:** At odd hours, informal volunteer networks dry up. Platforms that rely solely on active volunteer responses leave families stranded with blank loading screens.
4. **Harassment and Privacy Breaches:** Publicly posting donor and requester phone numbers leads to relentless unsolicited calls, spam, and severe harassment risks—particularly for female donors.
5. **Medical Boundary Violations:** Willing volunteers travel across cities only to be turned away at the hospital blood bank due to recent medication, recent tattoos, or insufficient cooldown intervals.

### 1.2 The RaktSetu Mission
**RaktSetu** is an intelligent, high-speed, real-time emergency dispatch platform that connects verified patients and hospital transfusion units with nearby, eligible, and compatible donors within minutes. 

It replaces chaotic WhatsApp forwards with algorithmic radius escalation, atomic slot reservations, real-time WebSocket transparency, and an unbreakable 24/7 blood bank safety net.

---

## 2. Strategic Product Principles

1. **Sub-45-Second Time-to-Dispatch:** In an emergency, every second spent filling forms or remembering passwords is a failure. Onboarding must be Just-In-Time (JIT) using one-click phone OTP.
2. **Zero Dead Ends (The 24/7 Safety Net):** The platform will never leave a desperate family staring at an empty loader. If individual volunteers are unavailable, the system automatically pivots to verified local blood bank inventories and NGO emergency rosters.
3. **Radical Operational Transparency:** The waiting interface must actively kill the "Black Hole" sensation. Families see real-time micro-logs of algorithmic actions (e.g., *"Found 8 donors"*, *"Alerts delivered"*, *"2 opened the link"*).
4. **Zero Contact Exposure (Privacy-First):** Personal phone numbers and exact home addresses are never exposed to strangers. All coordination occurs via masked virtual relays or through the hospital blood bank desk.
5. **Coordination, Not Clinical Clearance:** RaktSetu facilitates physical arrival logistics. The physical hospital blood bank remains the final, inviolable medical gatekeeper for blood testing, typing, cross-matching, and donor clearance.

---

## 3. User Personas & Pain Points

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                                 USER PERSONAS                                   │
├──────────────────────┬───────────────────────────────┬──────────────────────────┤
│ 1. The Panicked      │ 2. The Altruistic Donor       │ 3. The Hospital Desk     │
│    Requester         │                               │    Officer               │
│ (Patient Relative)   │ (Registered Volunteer)        │ (Blood Bank Staff)       │
├──────────────────────┼───────────────────────────────┼──────────────────────────┤
│ • High cortisol,     │ • Wants to save lives but has │ • Overworked, handling   │
│   time-critical      │   limited time.               │   multiple emergencies. │
│ • Non-technical,     │ • Fatigued by irrelevant      │ • Legally requires paper │
│   stressed at 2 AM.  │   alerts across the city.     │   doctor requisition     │
│ • Needs confirmation │ • Needs ironclad privacy and  │   slips (UHID/Bed #).    │
│   and clear next     │   a quick, polite self-screen │ • Needs 1-click token    │
│   steps immediately. │   before traveling.           │   verification.          │
└──────────────────────┴───────────────────────────────┴──────────────────────────┘
```

---

## 4. Unified Data Architecture & Models

To support dynamic dual-role switching (a donor today may need blood for a family member tomorrow), the system implements a **Unified User Model**.

### 4.1 Data Models (MongoDB Specifications)

#### A. User Model (`users` collection)
```typescript
interface IUser {
  _id: ObjectId;
  phone: string;                         // Indexed, unique E.164 format
  isPhoneVerified: boolean;
  name: string;
  bloodGroup: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
  roles: ('donor' | 'requester' | 'hospital_admin')[];
  location: {
    type: 'Point';
    coordinates: [number, number];       // [longitude, latitude] - 2dsphere indexed
  };
  addressText?: string;
  isAvailableForEmergency: boolean;      // Donor toggle (Default: true)
  lastDonatedAt?: Date;                  // Used for cooldown calculation
  cooldownUntil?: Date;                  // lastDonatedAt + 90 days
  activeRequestsCount24h: number;        // Rate limiting anti-abuse counter
  createdAt: Date;
  updatedAt: Date;
}
```

#### B. Emergency Request Model (`emergency_requests` collection)
```typescript
interface IEmergencyRequest {
  _id: ObjectId;
  requesterId: ObjectId;                 // Ref: User
  patientName: string;
  hospitalName: string;
  hospitalLocation: {
    type: 'Point';
    coordinates: [number, number];       // [longitude, latitude] - 2dsphere indexed
  };
  hospitalWardBed: string;               // Anti-prank deterrent field
  bloodGroup: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
  bloodComponent: 'WHOLE_BLOOD' | 'PLATELETS' | 'PACKED_RBC' | 'PLASMA';
  unitsNeeded: number;                   // 1 to 10 units
  unitsRemaining: number;                // Decremented atomically
  unitsFulfilled: number;
  urgency: 'IMMEDIATE_2HR' | 'WITHIN_TODAY';
  requisitionSlipUrl?: string;           // Optional doctor slip image
  verificationStatus: 'VERIFIED' | 'PROVISIONAL'; // Green vs. Yellow badge
  currentSearchRing: 1 | 2 | 3 | 4;     // Ring 1 (3km), Ring 2 (8km), Ring 3 (15km), Ring 4 (Failover)
  status: 'ACTIVE' | 'FULFILLED' | 'CANCELLED' | 'EXPIRED';
  acceptedDonors: {
    donorId: ObjectId;                   // Ref: User
    token: string;                       // 4-digit hospital check-in token
    status: 'HOLD' | 'EN_ROUTE' | 'ARRIVED' | 'DONATED' | 'CANCELLED';
    assignedSlot: 'PRIMARY' | 'STANDBY';
    etaMinutes: number;
    acceptedAt: Date;
    holdExpiresAt: Date;                 // 15-minute TTL
  }[];
  activityLogs: {
    timestamp: Date;
    message: string;
    level: 'INFO' | 'SUCCESS' | 'WARN';
  }[];
  createdAt: Date;
  expiresAt: Date;                       // Auto-expire after 12 hours
}
```

#### C. Redis Key-Value & Atomic Memory Schema
| Key Pattern | Data Type | TTL | Purpose |
| :--- | :--- | :--- | :--- |
| `otp:<phone>` | String | 300s (5 min) | Secure 4-digit verification code |
| `req:<id>:units_remaining` | Integer | Request Life | Atomic decrement (`DECRBY`) during race conditions |
| `req:<id>:notified_donors` | Set | Request Life | Set of donor IDs already notified (prevents duplicate spam) |
| `donor:<id>:active_hold` | String | 900s (15 min) | Prevents one donor from accepting multiple requests simultaneously |
| `user:<id>:ratelimit` | Integer | 86400s (24 hr)| Tracks request submissions per phone number |

---

## 5. End-to-End System Architecture

```mermaid
flowchart TD
    subgraph Client Layer
        WebClient["React Client (Vite + Tailwind)\n- Panicked Requester View\n- Active War Room Screen\n- Donor Response Portal"]
    end

    subgraph API Gateway & Application Layer
        Express["Node.js / Express API Server"]
        AuthMid["Auth & Rate-Limit Middleware"]
        SocketGateway["Socket.IO Gateway\n(Rooms: request_:id, donor_:id)"]
    end

    subgraph Service Layer
        ReqService["Emergency Request Service"]
        GeoService["Geo-Matching Engine ($nearSphere)"]
        AtomicService["Atomic Slot Claim Engine"]
    end

    subgraph Queue & Background Processing
        BullMQ["BullMQ Job Engine (Redis-backed)"]
        Worker1["Notification Dispatch Worker"]
        Worker2["Ring Escalation Worker (Delayed Jobs)"]
        Worker3["Heartbeat & Expiry Sweeper"]
    end

    subgraph Persistence Layer
        Mongo[("MongoDB Database\n- Users (2dsphere)\n- EmergencyRequests\n- AuditLogs")]
        RedisDB[("Redis Server\n- BullMQ State\n- Atomic Locks\n- OTP & Hot Cache")]
    end

    WebClient <-->|REST API| Express
    WebClient <-->|WebSockets| SocketGateway
    Express --> AuthMid --> ReqService
    ReqService --> GeoService
    GeoService --> Mongo
    ReqService --> AtomicService
    AtomicService --> RedisDB
    ReqService --> BullMQ
    BullMQ --> Worker1 & Worker2 & Worker3
    Worker1 --> SocketGateway
    Worker2 --> GeoService
    Worker3 --> ReqService
```

---

## 6. Functional Module Specifications

### Module 1: Just-In-Time (JIT) Onboarding & Request Creation
* **Objective:** Allow a family member to initiate an emergency broadcast in under 45 seconds without passwords or prior account registration.
* **Fields Collected:**
  1. Patient Full Name
  2. Hospital Name & Physical Address (auto-detected via HTML5 Geolocation with manual pin drag)
  3. Hospital Ward / Bed Number or IPD ID (MANDATORY deterrent against hoaxes)
  4. Blood Group & Component Needed
  5. Units Required (Default: 1, Max: 10)
  6. Urgency Flag (`Immediate < 2 hrs` vs `Today`)
  7. Requester Mobile Number
* **Process Flow:**
  1. User fills the form and taps **"Dispatch Emergency Request"**.
  2. Instant modal requests a 4-digit SMS OTP.
  3. Upon OTP entry, the backend performs an upsert on `User`, creates the `EmergencyRequest`, generates a JWT, and redirects the user directly to the **Live Emergency War Room** (`/request/:id`).
  4. Rate Limiter blocks numbers exceeding 2 active requests per 24-hour rolling window.

### Module 2: The Progressive Trust & Requisition Verification Engine
* **Context:** Hospital blood banks legally require an official signed Blood Requisition Form before releasing blood bags or bleeding replacement donors.
* **Mechanism:**
  * **Option A: Slip Uploaded at Creation:**
    * User takes a photo of the doctor's requisition form.
    * Request receives the **🛡️ "Verified Doctor's Requisition" (Green Badge)**.
    * Priority score is elevated in donor notification feeds.
  * **Option B: Slip Skipped (Acute Trauma):**
    * Request immediately dispatches with a **⚠️ "Provisional Request" (Yellow Badge)**.
    * Search radius escalation continues without waiting for documentation.
    * The War Room interface maintains an upload button allowing relatives to add the slip anytime.
  * **The Physical Firewall:** When a donor arrives at the hospital desk, staff verify the physical slip. If no slip or patient exists, the hospital marks the match "FRAUDULENT", permanently banning the requester's IP and phone number.

### Module 3: Geospatial Match & Blood Compatibility Engine
* **Blood Group Compatibility Matrix (Red Blood Cell / Whole Blood):**
  * $O^-$ $\rightarrow$ Universal Donor (Can donate to: $O^-, O^+, A^-, A^+, B^-, B^+, AB^-, AB^+$)
  * $O^+$ $\rightarrow$ Donates to: $O^+, A^+, B^+, AB^+$
  * $A^-$ $\rightarrow$ Donates to: $A^-, A^+, AB^-, AB^+$
  * $A^+$ $\rightarrow$ Donates to: $A^+, AB^+$
  * $B^-$ $\rightarrow$ Donates to: $B^-, B^+, AB^-, AB^+$
  * $B^+$ $\rightarrow$ Donates to: $B^+, AB^+$
  * $AB^-$ $\rightarrow$ Donates to: $AB^-, AB^+$
  * $AB^+$ $\rightarrow$ Universal Receiver (Donates strictly to: $AB^+$)
* **Query Implementation:**
  The engine queries MongoDB using `$nearSphere` on GeoJSON coordinates, filtering for:
  1. `bloodGroup` $\in$ Compatible Matrix.
  2. `isAvailableForEmergency == true`.
  3. `cooldownUntil <= new Date()`.
  4. `_id` $\notin$ `alreadyNotifiedSet`.
  5. Radius constrained to `currentSearchRing` ($3\text{ km} \rightarrow 8\text{ km} \rightarrow 15\text{ km}$).

### Module 4: BullMQ Ring Escalation Engine
* **Ring Hierarchy:**
  * **Ring 1:** $0\text{ to }3\text{ km}$ | Timeout: $180\text{ seconds (3 mins)}$
  * **Ring 2:** $3\text{ to }8\text{ km}$ | Timeout: $300\text{ seconds (5 mins)}$
  * **Ring 3:** $8\text{ to }15\text{ km}$ | Timeout: $420\text{ seconds (7 mins)}$
  * **Ring 4 (Failover):** 24/7 Verified Blood Banks & NGO Standby Call Directory
* **Execution Logic:**
  1. On request creation, BullMQ enqueues job `dispatch-ring-1`.
  2. Sockets/SMS notify matching Ring 1 donors.
  3. BullMQ enqueues delayed job `escalate-search` scheduled for $+180\text{ seconds}$.
  4. When the delayed job fires, it reads Redis key `req:<id>:units_remaining`.
     * If `units_remaining == 0`, job completes and exits.
     * If `units_remaining > 0`, it triggers `dispatch-ring-2`, logs to the War Room feed, and schedules the Ring 3 timer.
  5. **Deduplication:** BullMQ maintains a Redis Set of notified donor IDs to ensure no donor is alerted twice for the same emergency.

### Module 5: Concurrency, Atomic Slot Claim & Standby Queue
* **The Problem:** Preventing over-acceptance when 5 donors click "Accept" simultaneously for 1 unit.
* **The Solution:** Atomic Decrement with Standby Fallback:
  ```javascript
  // Atomic decrement in Redis
  const remaining = await redis.decr(`req:${requestId}:units_remaining`);
  
  if (remaining >= 0) {
    // Primary slot secured!
    assignSlot(donorId, 'PRIMARY', { ttl: 900 }); // 15-minute hold
    notifyWarRoom("Donor Accepted & En Route");
  } else {
    // Capacity reached! Assign to Standby queue
    assignSlot(donorId, 'STANDBY');
    notifyDonor("Slot filled! You are on Standby Lifesaver duty.");
  }
  ```
* **No-Shame Cancellation:** If an accepted donor encounters vehicle breakdown or delays, they tap a prominent **"I got stuck / Cannot make it"** button. The slot is released instantly without penalties, and the highest-priority **Standby Donor** is automatically promoted to Primary.
* **10-Minute Heartbeat:** At the 10-minute mark, the donor receives an in-app check-in: `[ Still on the way ]` / `[ Running late (+10m) ]` / `[ Need to cancel ]`. Failure to respond within 2 minutes releases the slot.

### Module 6: The Real-Time Emergency War Room UI (`/request/:id`)
Designed using crisis psychological principles to completely eliminate panic:
1. **Calming Color Palette:** Slate-gray, clean teal, and high-trust medical accents (avoiding aggressive flashing red).
2. **Progress Milestone Radar:**
   `[✓ Request Created] ──> [● Ring 1 Active (3km)] ──> [ ] Donor En Route ──> [ ] Hospital Completed`
3. **Radical Transparency (Live Activity Feed via Socket.IO):**
   * *02:14:10 AM* - Emergency broadcast created.
   * *02:14:15 AM* - 8 compatible B+ donors identified within 3 km.
   * *02:14:18 AM* - Emergency alert dispatched to 8 devices.
   * *02:15:02 AM* - 2 donors opened the dispatch link.
   * *02:16:11 AM* - Donor S. accepted! Reaching in approx. 20 minutes.
4. **Persistent 24/7 Safety Net:** Dedicated dialer cards for verified local blood banks and Red Cross helplines remain permanently visible right below the radar.
5. **Family Action Checklist:** Constructive tasks to channel nervous energy:
   * Keep Doctor's Requisition Slip & UHID ready.
   * Inform ward nursing station that replacement donors are dispatched.
   * Present 4-digit verification token to donor upon arrival.

### Module 7: Donor Response Hub & 10-Second Pre-Screening
* **Alert Delivery:**
  * Active Browser Tab: Socket.IO modal with high-priority audio chime.
  * Closed Tab: SMS / WhatsApp Smart Link (`raktsetu.in/a/:dispatchId`) opening the responsive web view directly with zero login barrier.
* **10-Second Pre-Screening Checkbox:**
  Before clicking "Accept & Commit", the donor must acknowledge:
  * [ ] I feel healthy today with no active cold, fever, or antibiotics.
  * [ ] I have not donated blood in the past 90 days.
  * [ ] I have not received a tattoo, piercing, or major surgery in the last 6 months.
* If any box is unchecked, the app politely indicates ineligibility, preventing a wasted hospital trip.

### Module 8: Hospital Verification Desk & Cooldown Enforcement
* **Check-In:** When the donor reaches the hospital blood bank, they present their 4-digit code.
* **Hospital Dashboard:** Staff enters the code and clicks **"Donation Successful"**.
* **Automatic Cooldown Lock:**
  * System updates donor's `lastDonatedAt = new Date()`.
  * Sets `cooldownUntil = new Date() + 90 days`.
  * Suppresses all whole-blood emergency alerts for this user for 90 days.
  * Issues a permanent "Lifesaver" milestone badge on the donor's profile.

---

## 7. Non-Functional Requirements (NFRs)

### 7.1 Performance & Latency SLAs
* **Geospatial Matching Query:** $\le 50\text{ ms}$ for a donor pool of 100,000 documents using `2dsphere` index.
* **Dispatch Pipeline Latency:** Time from OTP verification to first donor notification emission $\le 1.5\text{ seconds}$.
* **WebSocket Event Delivery:** $\le 200\text{ ms}$ under normal network conditions.
* **Cold-Start Load Time:** Web app initial bundle $\le 300\text{ KB}$ (gzipped); First Contentful Paint (FCP) $\le 1.2\text{ seconds}$ on 4G mobile networks.

### 7.2 Data Privacy & Security (Zero Exposure Architecture)
* **Contact Masking:** Neither requester nor donor phone numbers are exposed across the client interface.
* **Requisition Slip Handling:** Doctor requisition slips are stored in private cloud storage and rendered only via short-lived, signed expiring URLs (TTL: 15 minutes). Patient diagnostic notes are obscured in public feeds.
* **JWT Security:** Tokens signed using HMAC-SHA256 with 7-day expiration, stored in secure client storage or HttpOnly cookies.
* **Anti-Abuse Rate Limiting:** Max 2 requests per phone number per 24 hours. Max 5 OTP generation attempts per 15 minutes per IP address.

### 7.3 Fault Tolerance & High Availability
* **Redis Connection Resilience:** If Redis temporarily restarts, BullMQ pauses job polling and reconnects automatically without crashing the Express process.
* **WebSockets Fallback:** If WebSocket transport fails due to restrictive hospital firewall networks, Socket.IO automatically falls back to HTTP Long-Polling.

---

## 8. Release Roadmap (Phased Scope)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             RELEASE ROADMAP                                 │
├──────────────────────┬──────────────────────────────┬───────────────────────┤
│ VERSION 1 (MVP)      │ VERSION 2 (Expansion)        │ VERSION 3 (Ecosystem) │
├──────────────────────┼──────────────────────────────┼───────────────────────┤
│ • Web-First Responsive│ • Production SMS Gateway     │ • Real-time hospital  │
│   Client (React/Vite)│   (Twilio / Fast2SMS API).   │   blood inventory API │
│ • Just-In-Time OTP   │ • Live turn-by-turn map      │   synchronization.    │
│   Onboarding (< 45s).│   routing & traffic ETA.     │ • Community donation  │
│ • MongoDB 2dsphere   │ • Hospital Staff Portal for  │   drives & blood camp │
│   Radius Dispatch.   │   requisition approvals.     │   coordination.       │
│ • BullMQ Ring        │ • Automated voice call (IVR) │ • Predictive regional │
│   Escalation (3 rings│   fallback for Ring 3.       │   shortage forecasts. │
│ • Atomic Slot Claim  │ • Multi-component cooldowns  │ • Gamified donor      │
│   & Standby Queue.   │   (Platelets vs. Plasma).    │   loyalty & rewards.  │
│ • Live War Room Feed │                              │                       │
│   over WebSockets.   │                              │                       │
│ • 24/7 Blood Bank    │                              │                       │
│   Safety Net Dialer. │                              │                       │
│ • 10-Second Pre-Check│                              │                       │
│   & 90-Day Cooldown. │                              │                       │
└──────────────────────┴──────────────────────────────┴───────────────────────┘
```

---

## 9. Key Performance Indicators (KPIs)

1. **Median Time-to-First-Acceptance:** Target $< 7\text{ minutes}$ from emergency post to donor reservation.
2. **Request Fulfillment Rate:** $\ge 75\%$ of emergency requests fulfilled by registered donors or connected blood banks.
3. **No-Show Rate:** Under $15\%$ abandoned reservations, enabled by the 10-minute heartbeat check and Standby Queue promotions.
4. **Zero Safety Incidents:** $100\%$ masking of donor phone numbers and addresses.

---

## 10. Edge Case & Failure Mitigation Matrix

| Failure / Edge Case | System Response / Mitigation |
| :--- | :--- |
| **All donors within 15 km reject or sleep** | Request automatically pivots to Ring 4: Persistent 24/7 blood bank directory and NGO hotlines are surfaced with 1-tap dialers. |
| **Two donors click "Accept" simultaneously** | Redis atomic `DECR` executes: First donor gets `PRIMARY` slot with 15-min hold. Second donor is gracefully placed in `STANDBY` lifesaver queue. |
| **Primary donor gets stuck in traffic** | Donor taps "I got stuck / Cancel" $\rightarrow$ Slot instantly released without penalty $\rightarrow$ Standby donor is promoted automatically. |
| **Requester's phone battery dies** | Session state is persisted in MongoDB/Redis. Entering phone number and OTP on any device restores the live War Room immediately. |
| **Malicious user submits fake emergency** | Hospital physical firewall requires physical doctor requisition slip before drawing blood. Offending phone number and IP are permanently blacklisted. |
| **User requires Platelets instead of Whole Blood**| V1 handles Whole Blood default. V2 introduces component-specific matching with 15-day platelet cooldown schedules. |
