# Building HEMO: Real-Time Blood Emergency Dispatch (From Idea to V1)
### How I tackled concurrency, geospatial matching, and crisis UX for my final-year project

---

*By Soumya Ranjan*  
*Stack: React (Vite), Node.js, Express, MongoDB (2dsphere), Redis, BullMQ, Socket.IO, Docker*

---

## 1. The Spark: The 2 AM WhatsApp Forward Trap

We’ve all seen it on our phones: a forwarded WhatsApp message begging for blood at some hospital, followed by two random phone numbers and a desperate plea: *"Please forward to all groups."*

During a family emergency last year, I saw firsthand what happens on the other side of that forward. A relative needed blood late at night. The in-hospital blood bank was out of stock and asked us to arrange replacement donors. 

In panic, our family forwarded messages across dozens of WhatsApp groups. What followed was a total coordination disaster:
* **Zero geographical filter:** The message reached cousins 600 kilometers away who couldn't do anything.
* **The "Black Hole" panic:** Sitting in the hospital corridor, we had zero clue if anyone was actually coming. Every minute felt like an hour.
* **The privacy mess:** My uncle's personal phone number was forwarded across the open internet, leading to spam calls weeks later.
* **The wasted trips:** Two well-meaning volunteers arrived at 4 AM, only for the hospital to turn them away—one had taken antibiotics the day before, and the other had donated blood three weeks earlier.

Blood banks exist. Willing donors exist. But **the informal communication bridge completely breaks down during an emergency.**

That night stayed with me. For my final-year engineering project, I decided to fix this by building **HEMO**: a real-time, algorithmic dispatch platform connecting families and hospitals with nearby, verified, eligible blood donors in minutes.

---

## 2. The Vision: Phasing the Product (V1 vs. V2 & V3)

The biggest trap when building healthcare software is trying to build everything on Day 1. If you try to build AI shortage prediction, hospital ERP integrations, and mobile apps all at once, you will never ship anything that works.

I sat down and broke HEMO into a strict three-phase roadmap:

| Phase | Focus | Core Deliverables |
| :--- | :--- | :--- |
| **V1 (Built & Functional)** | **The Emergency Core** | Sub-45s JIT phone OTP onboarding, MongoDB `2dsphere` geo-dispatch, BullMQ multi-ring escalation ($3\text{km} \rightarrow 8\text{km} \rightarrow 15\text{km}$), Redis atomic slot locking, Live War Room via Socket.IO, 24/7 blood bank safety net dialer, 10s medical pre-screen, and 90-day cooldown lock. |
| **V2 (Next Milestones)** | **Automation & Production Gateways** | Real SMS/WhatsApp carrier APIs (Twilio/Fast2SMS), live map routing with traffic-adjusted ETAs, hospital transfusion desk web portal, automated IVR phone calls for Ring 3. |
| **V3 (Ecosystem)** | **National Integration** | Live hospital blood bank inventory sync (e-RaktKosh integration), regional shortage forecasting, community donation drives, and digital donor badges. |

### The Golden Rule: Coordination $\neq$ Clinical Screening
Right from the start, I set a strict boundary: **HEMO is a logistics coordinator, not a medical authority.**  
Software cannot test hemoglobin, check veins, or screen for infectious diseases. HEMO's job is simply to get willing, eligible people to the hospital door. The physical hospital blood bank remains the final, mandatory medical gatekeeper.

---

## 3. Full-Stack Software Architecture

I chose a **Modular Monolith** architecture. Keeping the Express API, Socket.IO gateway, and BullMQ worker engines coordinated in a single clean codebase kept development fast and eliminated distributed deployment headaches.

![HEMO Full-Stack Architecture](./docs/images/architecture.png)

### Why This Tech Stack?
* **React 18 (Vite) + Zustand:** A medical emergency app must load instantly on bad hospital 4G. Vite keeps the bundle tiny ($< 300\text{ KB}$ gzipped). Zustand gives us fast global state with zero Redux boilerplate, and updates smoothly even from outside React components when WebSocket events arrive.
* **Node.js & Express:** The non-blocking event loop handles thousands of active, waiting WebSocket connections without breaking a sweat.
* **MongoDB with `2dsphere`:** Instead of running slow SQL `JOIN`s across five tables while a patient is bleeding out, MongoDB stores each emergency request as a single, self-contained document. Its native `2dsphere` index computes spherical distances on Earth in under 30 milliseconds.
* **Redis 7.0 & BullMQ:** In-memory speed for atomic slot reservations (`DECR`) and reliable delayed job scheduling that survives server restarts.

### Project Folder Structure
To keep the code clean and maintainable, I used strict separation of concerns:

```text
server/
├── src/
│   ├── config/              # MongoDB & Redis client connections
│   ├── models/              # Mongoose schemas (User, EmergencyRequest, DonationAudit)
│   ├── routes/              # Clean URL endpoints (/auth, /request, /donor, /hospital)
│   ├── controllers/         # HTTP request/response handlers
│   ├── services/            # Pure business logic (geoMatch, atomicClaim, escalation, otp)
│   ├── middlewares/         # JWT verification, rate limiters, input validation
│   ├── queues/              # BullMQ queue schedulers & background workers
│   ├── sockets/             # Socket.IO connection manager & real-time room emitters
│   └── utils/               # Blood compatibility matrix & distance helpers
├── server.js                # Bootstrap entrypoint
└── docker-compose.yml       # Local multi-container setup (Client, API, Mongo, Redis)
```

---

## 4. The Database Model (MongoDB ERD)

Instead of splitting users into separate "Donor" and "Requester" tables, HEMO uses a **Unified User Model**. A donor today could easily have a family emergency tomorrow.

![HEMO Database ERD](./docs/images/database_erd.png)

### Key Database Highlights:
1. **Compound 2dsphere Index:** `{ location: "2dsphere", bloodGroup: 1, isAvailableForEmergency: 1, cooldownUntil: 1 }` allows finding active, eligible donors within radius in a single fast query.
2. **Embedded Subdocuments:** Accepted donor records and real-time activity logs live directly inside the `EmergencyRequest` document, giving the War Room sub-millisecond read times.
3. **Audit History:** Successful donations generate an immutable `DonationAudit` record for hospital compliance.

---

## 5. How V1 Works Under the Hood

The diagram below maps out what happens from the second a family member hits submit to the moment blood is donated:

![HEMO Operational Sequence Flow](./docs/images/sequence_flow.png)

### 1. Sub-45-Second Onboarding (Zero Passwords)
Nobody in an emergency remembers passwords. The requester enters basic patient details, hospital name, bed number (which acts as a strong deterrent against fake requests), and their phone number. A 4-digit SMS OTP pops up, and verifying it creates their account in the background and launches the request immediately.

### 2. The Anti-"Black Hole" War Room
Instead of a spinning loader that makes people think the app froze, the Live War Room displays a real-time activity feed powered by WebSockets:
* *02:14 AM* — Request created.
* *02:14 AM* — Found 8 compatible B+ donors within 3 km.
* *02:15 AM* — Alerts delivered to 8 phones.
* *02:16 AM* — Donor S. accepted! Reaching in approx. 20 mins.

### 3. The 24/7 Safety Net (Zero Dead Ends)
If no donors are awake or available nearby, the app never shows an empty screen. Directly beneath the search radar, persistent 1-tap call buttons connect the family to local hospital blood banks and 24/7 Red Cross helplines.

### 4. Concurrency: The Atomic Slot Lock & Standby Queue
What happens if four donors tap "Accept" at the exact same second for one unit of blood?
* Naive code causes over-booking, and donors get turned away at the hospital.
* HEMO uses an atomic Redis decrement (`DECR req:<id>:units_remaining`).
* The first donor secures the **Primary Slot** with a 15-minute countdown hold and a 4-digit check-in token.
* Later donors are gracefully placed in a **Standby Lifesaver Queue** (*"A donor is en route. You are backup lifesaver #1"*).

### 5. The "No-Shame" Cancellation
If a primary donor gets stuck in traffic or has a flat tire, they have a big, visible button: **"I got stuck / Cancel"**. Tapping it releases the slot instantly with zero penalty, and the system automatically promotes the standby donor without losing critical time.

### 6. BullMQ Multi-Ring Escalation
If units remain unfulfilled, a delayed BullMQ job wakes up automatically:
* **Ring 1:** $0\text{ to }3\text{ km}$ (waits 3 minutes)
* **Ring 2:** $3\text{ to }8\text{ km}$ (waits 5 minutes)
* **Ring 3:** $8\text{ to }15\text{ km}$ (waits 7 minutes)
* **Ring 4:** Automatic failover to 24/7 emergency blood bank hotlines.

Redis Sets track already-notified donor IDs so nobody receives duplicate alerts.

### 7. Hospital Verification & The 90-Day Lockout
The donor arrives at the blood bank and shares their 4-digit token. The staff verifies it, draws the blood, and marks it complete. The system immediately locks the donor into a **90-day cooldown**, silencing whole-blood emergency alerts for that period to protect their health.

---

## 6. The REST API at a Glance

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/send-otp` | Public | Generates 4-digit code in Redis (300s TTL). |
| `POST` | `/api/auth/verify-otp` | Public | Verifies OTP, upserts User, returns JWT. |
| `POST` | `/api/request/create` | Protected (JIT) | Creates emergency request, sets Redis counter, triggers Ring 1. |
| `GET` | `/api/request/:id` | Public / Auth | Powers the Live War Room radar and masked donor status cards. |
| `POST` | `/api/request/:id/upload-slip` | Protected | Uploads doctor slip photo (upgrades request from Yellow to Green badge). |
| `POST` | `/api/donor/accept` | Protected (Donor) | Atomic Redis claim; returns Primary hold or Standby queue. |
| `POST` | `/api/donor/cancel-hold` | Protected (Donor) | Releases reserved slot without penalty; promotes standby donor. |
| `POST` | `/api/hospital/confirm-donation`| Protected (Admin) | Validates 4-digit token; locks 90-day donor cooldown. |

---

## 7. What V1 Accomplished & What’s Next

With Version 1 complete, the core emergency dispatch loop is 100% functional:
* **Sub-45s time to dispatch** without password friction.
* **Sub-30ms geospatial search** using MongoDB `2dsphere`.
* **Zero race conditions** using Redis atomic locks.
* **Zero dead ends** thanks to the 24/7 blood bank safety net.
* **Complete privacy protection** with masked contact relays.
* **Built-in Seeding Script:** I wrote a local seeder (`npm run seed`) that populates MongoDB with 25 mock donors distributed across $1\text{km}$, $2.5\text{km}$, $5\text{km}$, and $12\text{km}$ rings around a central hospital coordinate, allowing live local testing of all four rings!

### What's Next in V2:
1. Connecting real SMS/WhatsApp carrier APIs (Twilio / Fast2SMS) for smart links.
2. Integrating Mapbox for live turn-by-turn routing and traffic ETAs.
3. A dedicated hospital staff portal with QR code check-in.

---

## 8. Final Verdict: What This Project Taught Me

Building HEMO was one of the most rewarding engineering challenges of my college journey. It taught me three valuable lessons:

1. **Simple Atomic Primitives Beat Complex Architecture:** Before reaching for complex distributed transactions or two-phase commits, a single in-memory Redis `DECR` and BullMQ delayed job solved our race conditions and multi-ring escalation in a few lines of clean code.
2. **Software Cannot Replace Clinical Boundaries:** As engineers, we love automating everything. But in healthcare, matching donors is logistics; testing blood is medicine. Software must respect the physical hospital desk as the ultimate safety check.
3. **Build for Crisis Psychology:** When someone uses your app at 2 AM, they are anxious and terrified. Eliminate every password, kill every spinning loader, show them real-time progress, and never leave them with a blank screen.

When an emergency strikes, software shouldn't get in the way—it should bridge the gap to the nearest lifesaver.

---
*The complete source code, schemas, and architecture documentation for HEMO are open-source and maintained in our project repository.*
