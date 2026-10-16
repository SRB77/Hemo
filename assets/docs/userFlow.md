# RaktSetu: Complete User Flows & Experience Blueprint

This document specifies the end-to-end user flows, state machines, and interface logic for both **Donors** and **Emergency Requesters** on the RaktSetu web platform.

---

## Architectural Core: The Unified User Model

To ensure seamless UX, donors and requesters are not separated into disconnected databases. A single user can act as a lifesaver today and request blood for a family member tomorrow.

```typescript
// Unified User Entity
User {
  _id: ObjectId,
  phone: String,                  // Unique, indexed
  isPhoneVerified: Boolean,       // Verified via 4-digit SMS OTP
  name: String,
  bloodGroup: Enum,               // "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"
  roles: ["donor", "requester"],  // Dynamic role assignment
  location: {
    type: "Point",
    coordinates: [longitude, latitude] // 2dsphere index
  },
  isAvailableForEmergency: Boolean,
  lastDonatedAt: Date,            // For 90-day cooldown enforcement
  activeRequestCount24h: Number   // Anti-spam rate limiting (max 2 per 24 hours)
}
```

---

# PART I: The Donor Lifecycle Flow

## 1. Donor Flowchart

```mermaid
flowchart TD
    Start(["Donor Lands on RaktSetu"]) --> Register["Step 1: Registration\n(Name, Mobile, Blood Group, Location Pin)"]
    Register --> Verify["Step 2: Low-Friction Verification\n(4-Digit Phone OTP - Blood Group Self-Declared)"]
    Verify --> ProfileActive["Profile Active & Available Toggle ON"]
    
    Emergency["Emergency Blood Request Dispatched"] --> AlertRouter{"Is Browser Tab Open?"}
    
    AlertRouter -- Yes --> SocketAlert["In-App Audio Alarm & Modal (Socket.IO)"]
    AlertRouter -- No --> SMSAlert["SMS / WhatsApp Smart Link\n('Urgent: B+ needed 2.4 km away. Tap: raktsetu.in/a/xyz')"]
    
    SocketAlert --> ViewAlert["Step 3 & 4: Alert Screen\n(Hospital, Distance, Blood Group, Urgency)"]
    SMSAlert --> ViewAlert
    
    ViewAlert --> MedicalCheck{"10-Second Self-Screening Checkbox\n- Feeling healthy?\n- No donation in 90 days?\n- No tattoo/piercing in 6 months?"}
    
    MedicalCheck -- Fails --> Ineligible["Politely Ineligible Modal\n(Saves wasted hospital trip)"]
    MedicalCheck -- Passes --> ClickAccept["Donor Clicks 'Accept & Commit'"]
    
    ClickAccept --> CapacityCheck{"Is Primary Slot Available?"}
    
    CapacityCheck -- Yes --> PrimarySlot["Assigned Primary Slot\n(15-min Hold Countdown Started)"]
    CapacityCheck -- No --> StandbyQueue["Assigned to Standby Queue\n('Backup Lifesaver' - En route if primary cancels)"]
    
    PrimarySlot --> Heartbeat{"10-Minute Progress Check"}
    Heartbeat -- "I got stuck / Cancel" --> ReleaseSlot["No-Shame Cancel Pressed\n(Slot instantly released)"]
    Heartbeat -- "Still on the way" --> HospitalArrival["Arrives at Hospital Blood Bank"]
    
    ReleaseSlot --> PromoteStandby["Standby Donor Promoted to Primary Slot"]
    PromoteStandby --> HospitalArrival
    
    HospitalArrival --> DeskVerify["Step 5: Hospital Desk Verifies 4-Digit Code\n& Conducts Clinical Finger-Prick Screening"]
    DeskVerify --> DonationSuccess["Donation Completed Successfully"]
    DonationSuccess --> Cooldown["90-Day System Cooldown Locked\n(Zero whole-blood alerts for 90 days + Profile Badge)"]
```

## 2. Donor Flow Breakdown

### Step 1: Registration (Frictionless Onboarding)
* Full Name, Mobile Number, Blood Group, Location Pin (HTML5 Geolocation / manual pin), and Last Donation Date.

### Step 2: Verification (Practical & Safe)
* **Phone Verification via OTP:** Eliminates fake accounts and unreachable phone numbers.
* **Self-Declared Blood Group:** No need to dig up medical records. The hospital blood bank always performs independent grouping and cross-matching before phlebotomy.

### Step 3: Alert Delivery (The Closed-Browser Solution)
* **Active Tab:** Instant Socket.IO modal with audio alarm.
* **Closed Tab:** Automated SMS/WhatsApp with a secure smart link (`raktsetu.in/a/:dispatchId`). Tapping the link opens the responsive web view directly with zero login barriers.

### Step 4: 10-Second Self-Screening Checklist
Before a donor can accept:
* [ ] Feeling healthy today (no fever, cold, or active antibiotics).
* [ ] Have not donated blood within the past 90 days.
* [ ] No new tattoos, piercings, or major surgeries in the last 6 months.

### Step 5: Handling Delays & Standby Queue
* **No-Shame Cancel:** 1-tap cancellation button with zero penalty so donors don't ghost when stuck in traffic.
* **10-Minute Heartbeat:** In-app check-in (`Still en route` / `Running late` / `Cancel`).
* **Standby Queue:** Subsequent acceptors are designated "Standby Lifesavers" and automatically promoted if the primary donor cancels or times out.

### Step 6: Hospital Verification & 90-Day Cooldown
* Donor presents their 4-digit confirmation token at the hospital blood bank desk.
* Hospital staff confirms donation on the hospital portal.
* The system locks the donor into a **90-day cooldown**, silencing all emergency whole-blood alerts during that window.

---

# PART II: The Requester (Patient's Family) Flow

## 1. Requester Journey Flowchart

```mermaid
flowchart TD
    Arrival(["Panicked Family Lands on RaktSetu at 2 AM"]) --> RedButton["Clicks 'Request Emergency Blood Now'"]
    RedButton --> FormEntry["Fills Emergency Form (< 45s)\n- Patient Name\n- Hospital Name & Location\n- Hospital Ward / Bed # (Deterrent)\n- Blood Group & Units\n- Requester Phone Number"]
    
    FormEntry --> JIT_OTP["1-Click Just-In-Time Phone OTP Modal"]
    JIT_OTP --> AutoUser["Backend Creates User Record &\nInitializes EmergencyRequest Record"]
    
    AutoUser --> SlipOption{"Doctor's Requisition Slip Upload"}
    
    SlipOption -- Photo Uploaded --> GreenBadge["🛡️ Verified Doctor's Slip Badge\n(High Priority in Donor Alert Feeds)"]
    SlipOption -- Skipped / Later --> YellowBadge["⚠️ Provisional / Pending Slip Badge\n(Standard Priority - Zero Dispatch Delay)"]
    
    GreenBadge --> WarRoom["Redirect to Live Emergency War Room (/request/:id)"]
    YellowBadge --> WarRoom
    
    WarRoom --> Ring1["Dispatch Ring 1 (0 to 3 km) via BullMQ"]
    Ring1 --> ActivityLog["Live System Activity Feed via WebSockets\n('Found 8 donors' -> 'Dispatched' -> '2 opened alert')"]
    
    WarRoom --> SafetyNet["Persistent 1-Tap 24/7 Blood Bank Directory"]
```

## 2. Requester Flow Breakdown

### Step 1: Just-In-Time (JIT) Onboarding (< 45 Seconds)
In an emergency, users cannot tolerate registration walls, passwords, or multi-step surveys.
1. The requester lands on the home page and hits the primary action button: **"Request Emergency Blood"**.
2. **Core Fields Form:**
   * Patient Name
   * Hospital Name & City (auto-detected location pin)
   * Hospital Ward / Bed Number or IPD ID (acts as an immediate deterrent against pranksters)
   * Blood Group & Units Needed (1 to 10)
   * Requester Contact Mobile Number
3. **1-Click OTP Verification:** Upon clicking "Dispatch Request", a 4-digit SMS OTP modal pops up. Entering the code immediately verifies the phone, creates the `User` document in the background, and starts the dispatch queue.

### Step 2: The Progressive Trust & Requisition Slip System
Legally and clinically, licensed blood banks cannot issue blood without a doctor's signed requisition slip.

| Badge State | Condition | Impact on Dispatch |
| :--- | :--- | :--- |
| **🛡️ Verified Requisition Slip (Green)** | Photo of signed doctor's slip uploaded at creation or en route. | Displayed prominently on donor alert modals; yields highest donor acceptance rates. |
| **⚠️ Provisional Slip (Yellow)** | Requester skips upload to save seconds in acute trauma. | Request dispatches immediately with zero delay. Requesters can upload the photo anytime while search escalates. |

### Step 3: Abuse Prevention (The Physical Hospital Firewall)
Even if a spammer verifies an OTP and posts a fake request:
* **The Physical Firewall:** When a donor arrives at the hospital blood bank desk, the technician demands the physical requisition slip with the patient's UHID. If no such patient exists, no blood is drawn and the matter is rejected.
* **Automated Blacklist:** Any phone number or IP address associated with an unverified no-patient report is permanently blacklisted.
* **Rate Limiting:** Maximum 2 emergency requests per verified phone number per 24 hours.

---

# PART III: The Live Emergency "War Room" (Waiting Screen)

The War Room screen (`/request/:id`) is engineered based on crisis psychology to eliminate the **"Black Hole Effect"** (the terrifying sensation that a request vanished into thin air).

## 1. Visual Layout & Components

```
+---------------------------------------------------------------------------------+
|  [● Live Pulse] Searching within 3 km of City Care Hospital                     |
|  "Your request is actively being dispatched to compatible donors."              |
+---------------------------------------------------------------------------------+
|                                                                                 |
|  1. PROGRESS RADAR & MILESTONE BAR                                              |
|  [✓ Request Verified] ──> [● Ring 1 (3km)] ──> [ ] Donor En Route ──> [ ] Done  |
|                                                                                 |
|  2. RADICAL TRANSPARENCY: LIVE ACTIVITY FEED (Socket.IO)                        |
|  • 01:14:02 AM - Found 8 compatible B+ donors within 3 km.                     |
|  • 01:14:15 AM - Dispatched emergency alerts to 8 phones via SMS/Push.          |
|  • 01:15:30 AM - 2 nearby donors opened the alert.                              |
|  • 01:16:10 AM - Donor S. accepted! Reaching in approx. 20 mins.               |
|                                                                                 |
|  3. PERSISTENT 24/7 BLOOD BANK SAFETY NET (Zero Dead Ends)                      |
|  "While our system searches for donors, you can call nearby verified banks:"   |
|  [ 📞 Call City Red Cross Blood Bank (+91-98765-XXXXX) ]                       |
|  [ 📞 Call Central Hospital Transfusion Desk (+91-98111-XXXXX) ]               |
|                                                                                 |
|  4. CONSTRUCTIVE ACTION CHECKLIST (Channels Nervous Energy)                     |
|  ✓ Keep patient's Doctor Requisition Slip & UHID card ready                     |
|  ✓ Inform the ward nurse that replacement donors are being dispatched           |
|  ✓ Show the 4-digit match token to the donor when they arrive                   |
+---------------------------------------------------------------------------------+
```

## 2. Key UX Principles
1. **Calming, Clinical Color Palette:** Soft teals, slate grays, and clean medical whites—no flashing emergency red animations that elevate heart rates.
2. **Live Operational Feed:** Micro-updates pushed over WebSockets inform the family of every algorithmic step, drastically lowering anxiety.
3. **Smooth Escalation Messaging:** If Ring 1 expires without an acceptance, the UI smoothly transitions:  
   *"Expanding search radius to 8 km to reach 19 additional donors. Your request has top priority."*

---

# PART IV: Request State Machine & Escalation Engine

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> DISPATCHING_RING_1: OTP Verified (0-3 km)
    
    DISPATCHING_RING_1 --> DISPATCHING_RING_2: Timeout (3 mins) & Units Remaining
    DISPATCHING_RING_2 --> DISPATCHING_RING_3: Timeout (5 mins) & Units Remaining
    DISPATCHING_RING_3 --> FAILOVER_HOTLINES: Timeout (7 mins) & No Donors Found
    
    DISPATCHING_RING_1 --> DONOR_RESERVED: Donor Accepts (Redis DECR > 0)
    DISPATCHING_RING_2 --> DONOR_RESERVED: Donor Accepts
    DISPATCHING_RING_3 --> DONOR_RESERVED: Donor Accepts
    
    DONOR_RESERVED --> DONOR_EN_ROUTE: 10-min Heartbeat Confirmed
    DONOR_RESERVED --> STANDBY_PROMOTED: Donor Cancels / Times out
    
    STANDBY_PROMOTED --> DONOR_EN_ROUTE: Standby Confirmed
    
    DONOR_EN_ROUTE --> COMPLETED: Hospital Desk Enters 4-Digit Token
    COMPLETED --> [*]: 90-Day Cooldown Triggered
```
