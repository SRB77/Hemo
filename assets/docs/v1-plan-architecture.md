# V1 System Architecture Blueprint: RaktSetu (रक्तसेतु)
**End-to-End Component Communication Map, State Management, API Contracts & Datastore Topology**

---

## Document Control
* **Document Version:** 1.0.0 (V1 Technical Architecture Blueprint)
* **Status:** Final & Approved for Implementation
* **Target Environment:** Node.js (v18+ LTS), React 18+ (Vite), MongoDB 7.0+, Redis 7.0+
* **Deployment Model:** Containerized (Docker Compose)

---

## 1. End-to-End Component Communication & Architecture Map

This diagram represents the complete communication map across the client, networking, API server, domain services, background queues, and datastores.

```mermaid
flowchart TD
    subgraph Client Layer [React 18+ Client]
        Components["UI Views & Components\n(WarRoom, DonorHub, Forms)"]
        Zustand["Zustand Global State\n(useAuthStore, useRequestStore, useDonorStore)"]
        Axios["Axios HTTP Client\n(Interceptors + Bearer JWT)"]
        SocketClient["Socket.IO Client\n(Auto-Reconnect + Audio Chime)"]
    end

    subgraph Network Layer [Protocols & Security]
        HTTP["HTTP / REST API (Port 5000)"]
        WSS["WebSockets / WSS (Port 5000)"]
        Security["CORS + Rate Limiter + JWT Validator"]
    end

    subgraph Backend Core [Express Modular Monolith]
        Router["Express Router\n(/api/auth, /api/request, /api/donor, /api/hospital)"]
        Controllers["Controllers\n(AuthCtrl, RequestCtrl, DonorCtrl, HospitalCtrl)"]
        
        subgraph Domain Services
            OTPService["OTP Service\n(Crypto Tokens + 300s TTL)"]
            GeoService["Geo-Matching Service\n($nearSphere + Blood Matrix)"]
            AtomicService["Atomic Claim Service\n(Redis DECR + Standby Queue)"]
            EscalationService["Escalation Coordinator\n(BullMQ Scheduler)"]
        end

        SocketServer["Socket.IO Gateway\n(Rooms: request_:id, donor_:id)"]
    end

    subgraph Background Processing [BullMQ Engine]
        DispatchQueue["BullMQ: emergencyDispatchQueue"]
        EscalationWorker["Escalation Worker\n(Ring 1: 3m -> Ring 2: 5m -> Ring 3: 7m)"]
        SweeperWorker["Sweeper Worker\n(15-min Hold Expiration & Heartbeats)"]
    end

    subgraph Data & Cache Tier [Datastores]
        MongoDB[("MongoDB 7.0\n- Users (2dsphere index)\n- EmergencyRequests\n- DonationAudits")]
        RedisDB[("Redis 7.0 (In-Memory)\n- req_:id:units_remaining (DECR)\n- req_:id:notified_donors (Set)\n- otp_:phone (300s TTL)\n- BullMQ Job State")]
    end

    %% Client Interactions
    Components <-->|Reads / Writes| Zustand
    Components -->|Triggers Actions| Axios
    Components <-->|Subscribes / Emits| SocketClient
    
    Axios -->|Sends Requests| HTTP
    SocketClient <-->|Bi-Directional Events| WSS
    
    HTTP --> Security --> Router --> Controllers
    WSS --> SocketServer
    
    Controllers --> DomainServices
    
    %% Service Connections
    OTPService <--> RedisDB
    GeoService --> MongoDB
    GeoService <--> RedisDB
    AtomicService <--> RedisDB
    AtomicService --> MongoDB
    AtomicService --> SocketServer
    EscalationService --> DispatchQueue
    
    %% Queue & Worker Connections
    DispatchQueue --> EscalationWorker & SweeperWorker
    EscalationWorker --> GeoService
    EscalationWorker --> SocketServer
    SweeperWorker --> AtomicService
    
    SocketServer --> WSS
```

---

## 2. Client-Side Architecture (Frontend Tier)

### 2.1 State Management (Zustand Stores)
We use Zustand to manage client-side state cleanly without the overhead of Redux or unnecessary Context re-renders.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            ZUSTAND GLOBAL STORES                            │
├──────────────────────┬──────────────────────────────┬───────────────────────┤
│ useAuthStore         │ useRequestStore              │ useDonorStore         │
├──────────────────────┼──────────────────────────────┼───────────────────────┤
│ • user: Object       │ • activeRequest: Object      │ • isAvailable: bool   │
│ • token: JWT string  │ • unitsRemaining: number     │ • activeHold: Object  │
│ • isAuth: boolean    │ • currentRing: 1 | 2 | 3     │ • isStandby: boolean  │
│ • setAuth()          │ • activityLogs: Array        │ • cooldownDate: Date  │
│ • logout()           │ • addLog(entry)              │ • triggerAlert(modal) │
│ (Persisted in        │ • decrementUnits()           │ • releaseHold()       │
│  localStorage)       │ • setRing(ringNumber)        │                       │
└──────────────────────┴──────────────────────────────┴───────────────────────┘
```

### 2.2 Axios HTTP Networking & Interceptors
* **Base URL:** `http://localhost:5000/api`
* **Request Interceptor:** Automatically pulls the JWT token from `useAuthStore` and injects:  
  `Authorization: Bearer <token>`
* **Response Interceptor:**
  * `401 Unauthorized` $\rightarrow$ Clears auth store and redirects to login/home.
  * `429 Too Many Requests` $\rightarrow$ Triggers emergency modal displaying the 24/7 blood bank helpline dialer.

### 2.3 Socket.IO Client Architecture
* **Connection Lifecycle:** Initialized once in `socketClient.js`. If the connection drops, it automatically attempts reconnection with exponential backoff (`reconnectionDelay: 1000ms`, `reconnectionAttempts: 10`).
* **Room Management:**
  * Requester automatically joins `room:join_request` with payload `{ requestId }`.
  * Donor automatically joins their private room based on authenticated JWT user ID.

---

## 3. Client-to-Backend Interface (REST API Contracts)

All endpoints accept and return JSON with standard HTTP status codes.

### 3.1 Authentication & JIT Onboarding
```
POST /api/auth/send-otp
Headers: Content-Type: application/json
Body: { "phone": "+919876543210" }
Response (200 OK):
{
  "success": true,
  "message": "OTP sent successfully (valid for 5 minutes)",
  "debugOtp": "4829" // Included in development mode only
}
```

```
POST /api/auth/verify-otp
Headers: Content-Type: application/json
Body: { "phone": "+919876543210", "otp": "4829" }
Response (200 OK):
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "_id": "65f2a1b9c...",
    "phone": "+919876543210",
    "roles": ["requester"],
    "isPhoneVerified": true
  }
}
```

### 3.2 Emergency Request Management
```
POST /api/request/create
Headers: 
  Content-Type: application/json
  Authorization: Bearer <JWT_TOKEN>
Body:
{
  "patientName": "Sunita Devi",
  "hospitalName": "City Care Hospital",
  "hospitalCoordinates": [77.2090, 28.6139], // [longitude, latitude]
  "hospitalWardBed": "ICU Bed 4",
  "bloodGroup": "B+",
  "bloodComponent": "WHOLE_BLOOD",
  "unitsNeeded": 2,
  "urgency": "IMMEDIATE_2HR"
}
Response (201 Created):
{
  "success": true,
  "requestId": "65f2a281c9...",
  "status": "ACTIVE",
  "currentRing": 1,
  "warRoomUrl": "/request/65f2a281c9..."
}
```

```
GET /api/request/:id
Headers: Authorization: Bearer <JWT_TOKEN>
Response (200 OK):
{
  "success": true,
  "request": {
    "_id": "65f2a281c9...",
    "patientName": "Sunita Devi",
    "hospitalName": "City Care Hospital",
    "bloodGroup": "B+",
    "unitsNeeded": 2,
    "unitsRemaining": 1,
    "unitsFulfilled": 1,
    "currentSearchRing": 1,
    "verificationStatus": "VERIFIED",
    "acceptedDonors": [
      {
        "donorMaskedName": "Rahul S.",
        "status": "EN_ROUTE",
        "etaMinutes": 15,
        "slotType": "PRIMARY"
      }
    ],
    "activityLogs": [
      {
        "timestamp": "2026-11-21T14:35:10.000Z",
        "message": "Ring 1 (3 km) dispatched: Alerted 8 donors."
      }
    ]
  }
}
```

### 3.3 Donor Response & Slot Claim
```
POST /api/donor/accept
Headers:
  Content-Type: application/json
  Authorization: Bearer <JWT_TOKEN>
Body:
{
  "requestId": "65f2a281c9...",
  "preScreenConfirmed": true,
  "etaMinutes": 20
}
Response (200 OK - Primary Slot Secured):
{
  "success": true,
  "status": "PRIMARY",
  "token": "4819", // 4-digit check-in token for hospital
  "holdExpiresInSeconds": 900,
  "message": "Slot locked for 15 minutes. Please proceed to City Care Hospital."
}

Response (200 OK - Standby Slot Assigned):
{
  "success": true,
  "status": "STANDBY",
  "message": "All primary slots filled. You are Standby Lifesaver #1."
}
```

```
POST /api/donor/cancel-hold
Headers:
  Content-Type: application/json
  Authorization: Bearer <JWT_TOKEN>
Body: { "requestId": "65f2a281c9...", "reason": "TRAFFIC_DELAY" }
Response (200 OK):
{
  "success": true,
  "message": "Slot released instantly without penalty. Thank you for notifying us."
}
```

### 3.4 Hospital Desk Verification
```
POST /api/hospital/confirm-donation
Headers:
  Content-Type: application/json
  Authorization: Bearer <HOSPITAL_JWT_TOKEN>
Body:
{
  "requestId": "65f2a281c9...",
  "token": "4819"
}
Response (200 OK):
{
  "success": true,
  "message": "Donation verified and recorded.",
  "cooldownUntil": "2027-02-19T14:35:10.000Z" // 90-day cooldown locked
}
```

---

## 4. Real-Time WebSockets Event Protocol (Socket.IO)

* **Handshake Authentication:**
  ```javascript
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (token) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.userId = decoded.userId;
      } catch (err) { /* Allow anonymous read-only access to War Room */ }
    }
    next();
  });
  ```
* **Room Matrix:**
  * `request:<requestId>`: Subscribed by relatives and en-route donors.
  * `donor:<donorId>`: Subscribed by individual donors for targeted dispatch alerts.

### 4.1 Event Catalog
| Event Identifier | Emitter | Listener | Room / Target | Payload Data |
| :--- | :--- | :--- | :--- | :--- |
| `room:join_request` | Client | Server | N/A | `{ "requestId": string }` |
| `activity:log` | Server | Client | `request:<id>` | `{ "timestamp": Date, "message": string, "level": "INFO" }` |
| `ring:escalated` | Server | Client | `request:<id>` | `{ "newRing": number, "radiusKm": number, "donorsAlerted": number }` |
| `slot:reserved` | Server | Client | `request:<id>` | `{ "unitsRemaining": number, "donorMaskedName": string }` |
| `emergency:incoming_alert`| Server | Client | `donor:<id>` | `{ "requestId": string, "hospitalName": string, "bloodGroup": string, "units": number }` |
| `standby:promoted` | Server | Client | `donor:<id>` | `{ "requestId": string, "token": string, "message": string }` |
| `request:fulfilled` | Server | Client | `request:<id>` | `{ "requestId": string, "message": string }` |

---

## 5. Backend Service Architecture & Inter-Component Communication

The backend enforces a strict uni-directional dependency rule:
`Routes -> Middlewares -> Controllers -> Services -> Models / Redis / Queues`

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       BACKEND SERVICE RESPONSIBILITIES                      │
├──────────────────────┬──────────────────────────────┬───────────────────────┤
│ 1. geoMatch.service  │ 2. atomicClaim.service       │ 3. escalation.service │
├──────────────────────┼──────────────────────────────┼───────────────────────┤
│ • Computes blood     │ • Executes Redis atomic DECR │ • Schedules BullMQ    │
│   compatibility map. │   on units counter.          │   delayed jobs.       │
│ • Runs MongoDB       │ • Handles Primary vs Standby │ • Evaluates timeouts  │
│   $nearSphere query. │   slot assignment.           │   (3m -> 5m -> 7m).   │
│ • Deduplicates with  │ • Promotes Standby donor on  │ • Emits WebSocket     │
│   Redis Sets.        │   Primary cancellation.      │   activity logs.      │
└──────────────────────┴──────────────────────────────┴───────────────────────┘
```

---

## 6. Datastore & In-Memory State Mapping

### 6.1 MongoDB Collections & Indexes
1. **`users` Collection:**
   * GeoJSON field: `location: { type: "Point", coordinates: [lng, lat] }`
   * **Compound Index:** `{ location: "2dsphere", bloodGroup: 1, isAvailableForEmergency: 1, cooldownUntil: 1 }`
2. **`emergency_requests` Collection:**
   * GeoJSON field: `hospitalLocation: { type: "Point", coordinates: [lng, lat] }`
   * Index: `{ hospitalLocation: "2dsphere", status: 1 }`
3. **`donation_audits` Collection:**
   * Index: `{ donorId: 1, donationDate: -1 }`

### 6.2 Redis Keys, Types & TTL Specifications
| Key Pattern | Redis Type | Expiration (TTL) | Purpose |
| :--- | :--- | :--- | :--- |
| `otp:<phone>` | String | `300 seconds (5 min)` | Fast-path OTP verification |
| `req:<id>:units_remaining` | Integer | Request Lifetime | Atomic decrement counter (`DECR`) |
| `req:<id>:notified_donors` | Set (`SADD`) | `43200 seconds (12h)` | Prevents duplicate alerts to same donor |
| `donor:<id>:active_hold` | String | `900 seconds (15 min)`| Blocks a donor from holding multiple requests |
| `rl:<ip_or_phone>` | Integer | `86400 seconds (24h)` | Rate-limiting tracker |

---

## 7. Background Queue Engine (BullMQ Specifications)

* **Queue Name:** `emergencyDispatchQueue`
* **Connection:** Shared `ioredis` instance with `maxRetriesPerRequest: null`.
* **Job Definition 1: `dispatch-ring`**
  * Dispatches immediate notifications for Ring $N$.
  * Emits WebSockets to matched donor rooms.
  * Schedules the delayed escalation job.
* **Job Definition 2: `escalate-ring`**
  * Delayed job scheduled with `{ delay: RING_TIMEOUT_MS, jobId: "esc_req101_ring2" }`.
  * Wakes up and checks `req:<id>:units_remaining`.
  * If $> 0$: Triggers `dispatch-ring` for Ring $N+1$.
  * If $\le 0$: Aborts escalation cleanly.
* **Worker Resilience:**
  * `attempts: 3`
  * `backoff: { type: 'exponential', delay: 1000 }`
  * Auto-removes completed jobs after 1 hour (`removeOnComplete: { age: 3600 }`).

---

## 8. Docker Multi-Container Architecture

```mermaid
flowchart LR
    Host["Host Machine (macOS / Linux)"] --> Bridge["Docker Bridge Network: raktsetu-network"]
    
    subgraph Docker Stack
        ClientCont["raktsetu-client\n(React Vite on :5173)"]
        ApiCont["raktsetu-api\n(Node/Express on :5000)"]
        MongoCont["raktsetu-mongodb\n(Mongo 7.0 on :27017)"]
        RedisCont["raktsetu-redis\n(Redis 7.0-alpine on :6379)"]
    end
    
    Bridge <--> ClientCont
    Bridge <--> ApiCont
    Bridge <--> MongoCont
    Bridge <--> RedisCont
    
    ApiCont -->|Mongoose connection| MongoCont
    ApiCont -->|ioredis connection| RedisCont
    ClientCont -->|Proxies API/WS| ApiCont
```

---

## 9. Architectural Sign-Off

This document, combined with **[v1-plan-PRD.md](file:///Users/soumyaranjan/Desktop/projects/HEMO/v1-plan-PRD.md)**, forms the complete, airtight, actionable specification required to build RaktSetu Version 1 without ambiguity.
