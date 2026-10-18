# Backend System Architecture Document: RaktSetu (रक्तसेतु)
**Server Topology, Geospatial Engine, Concurrency Locks, BullMQ Queues & Socket.IO Gateway**

---

## Document Control
* **Document Version:** 1.0.0 (Master Backend Technical Blueprint)
* **Target Environment:** Node.js (v18+ LTS) / Express
* **Database:** MongoDB 7.0+ (Mongoose ODM, `2dsphere` geospatial indexing)
* **In-Memory Cache & Message Broker:** Redis 7.0+
* **Background Job Queue:** BullMQ (v5.x)
* **Real-Time Communication:** Socket.IO (v4.x)
* **Deployment Orchestration:** Docker & Docker Compose

---

## 1. High-Level System Topology & Process Model

The RaktSetu backend is engineered as a **High-Performance Modular Monolith**. The Express HTTP server, Socket.IO gateway, and BullMQ worker engines operate within a coordinated process structure to minimize DevOps overhead while maintaining strict separation of concerns.

```
                          [ Client Layer (React SPA / Mobile Web) ]
                                      │                    ▲
                                 HTTP │ REST          WSS  │ Socket.IO
                                      ▼                    │
┌──────────────────────────────────────────────────────────┴─────────────────────────────┐
│                           Node.js / Express API Process                               │
│                                                                                        │
│  ┌───────────────────────┐   ┌───────────────────────┐   ┌──────────────────────────┐  │
│  │     API Gateway       │   │   Business Services   │   │     Socket.IO Gateway    │  │
│  │  - Rate Limiter       │   │  - GeoMatchService    │   │  - Auth Handshake        │  │
│  │  - JWT Auth Guard     │──>│  - AtomicClaimService │──>│  - Room: request_<id>    │  │
│  │  - Input Sanitization │   │  - EscalationService  │   │  - Room: donor_<id>      │  │
│  │  - Controllers        │   │  - OTPService         │   │  - Live Event Emitter    │  │
│  └───────────────────────┘   └───────────┬───────────┘   └──────────────────────────┘  │
│                                          │                                             │
└──────────────────────────────────────────┼─────────────────────────────────────────────┘
                                           │
                    ┌──────────────────────┴──────────────────────┐
                    │                                             │
             Disk I/O Path                                 Fast In-Memory Path
                    ▼                                             ▼
┌───────────────────────────────────────┐     ┌──────────────────────────────────────────┐
│           MongoDB Engine              │     │               Redis Engine               │
│                                       │     │                                          │
│  - Users (2dsphere geospatial index)  │     │  - BullMQ Queues (Delayed & Active jobs) │
│  - EmergencyRequests (Document state) │     │  - Atomic DECR Counters (Slot claim lock)│
│  - DonationAudits (Compliance log)    │     │  - Deduplication Sets (Notified donors)  │
│                                       │     │  - 300s OTP & 900s Hold TTL Caches       │
└───────────────────────────────────────┘     └────────────────────┬─────────────────────┘
                                                                   │
                                                                   ▼
                                              ┌──────────────────────────────────────────┐
                                              │          BullMQ Worker Engine            │
                                              │                                          │
                                              │  - Ring Escalation Worker (3m -> 5m)     │
                                              │  - Notification Fan-Out Worker           │
                                              │  - 10-Min Heartbeat & Expiry Sweeper     │
                                              └──────────────────────────────────────────┘
```

---

## 2. Directory Structure & Separation of Concerns

```text
server/
├── src/
│   ├── config/                      # Infrastructure & Environment Configuration
│   │   ├── db.js                    # MongoDB connection with retry logic & events
│   │   ├── redis.js                 # Redis client singleton (ioredis)
│   │   └── environment.js           # Validated environment variables (dotenv/zod)
│   │
│   ├── models/                      # Mongoose Schema Definitions
│   │   ├── User.js                  # Unified User (Donor + Requester + 2dsphere)
│   │   ├── EmergencyRequest.js      # Emergency Request lifecycle & embedded donor array
│   │   └── DonationAudit.js         # Immutable donation compliance records
│   │
│   ├── routes/                      # Route Signposts (URL definitions only)
│   │   ├── auth.routes.js           # /api/auth
│   │   ├── request.routes.js        # /api/request
│   │   ├── donor.routes.js          # /api/donor
│   │   └── hospital.routes.js       # /api/hospital
│   │
│   ├── controllers/                 # HTTP Request/Response Handlers
│   │   ├── auth.controller.js       # OTP send/verify, token issuance
│   │   ├── request.controller.js    # JIT request creation, slip upload, cancel
│   │   ├── donor.controller.js      # Availability toggle, accept, heartbeat
│   │   └── hospital.controller.js   # Requisition verification, donation confirmation
│   │
│   ├── services/                    # Pure Domain Business Logic (No req/res objects)
│   │   ├── geoMatch.service.js      # MongoDB 2dsphere query execution & compatibility
│   │   ├── atomicClaim.service.js   # Redis atomic slot reservation & standby queue
│   │   ├── escalation.service.js    # Multi-ring radius expansion logic
│   │   └── otp.service.js           # Secure random token generation & Redis verification
│   │
│   ├── middlewares/                 # Pipeline Interceptors & Security Guards
│   │   ├── auth.middleware.js       # JWT validation & user attachment
│   │   ├── rateLimiter.middleware.js# IP & phone rate limiters
│   │   ├── validate.middleware.js   # Joi / express-validator schemas
│   │   └── errorHandler.middleware.js# Centralized error handler & crash guard
│   │
│   ├── queues/                      # BullMQ Queue Setup & Schedulers
│   │   ├── queueManager.js          # Queue definitions (dispatchQueue, sweeperQueue)
│   │   └── workers/                 # Worker Processors
│   │       ├── escalationWorker.js  # Ring escalation timeout handler
│   │       └── sweeperWorker.js     # Hold expiration & heartbeat cleaner
│   │
│   ├── sockets/                     # Real-Time WebSockets Engine
│   │   ├── socketServer.js          # Socket.IO initialization & handshake auth
│   │   └── socketEmitter.js         # Helper methods to emit events to rooms
│   │
│   └── utils/                       # Shared Helpers & Mathematical Tools
│       ├── bloodMatrix.js           # Universal donor/recipient compatibility rules
│       ├── geoUtils.js              # Haversine distance & coordinate validators
│       └── logger.js                # Structured logging (Winston / Pino)
│
├── server.js                        # Bootstrap Entrypoint (Initializes HTTP + Sockets)
├── package.json
├── docker-compose.yml
└── .env.example
```

---

## 3. Database Architecture & Data Modeling (MongoDB)

### 3.1 Unified User Schema (`models/User.js`)
* **Index Strategy:** Compound index on `{ location: "2dsphere", bloodGroup: 1, isAvailableForEmergency: 1, cooldownUntil: 1 }` enables sub-30ms execution across hundreds of thousands of documents.

```javascript
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  phone: {
    type: String,
    required: true,
    unique: true,
    index: true,
    match: /^\+[1-9]\d{1,14}$/ // E.164 international format
  },
  isPhoneVerified: { type: Boolean, default: false },
  name: { type: String, trim: true, default: 'Anonymous Donor' },
  bloodGroup: {
    type: String,
    required: true,
    enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
    index: true
  },
  roles: {
    type: [String],
    enum: ['donor', 'requester', 'hospital_admin'],
    default: ['donor']
  },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true
    }
  },
  isAvailableForEmergency: { type: Boolean, default: true, index: true },
  lastDonatedAt: { type: Date, default: null },
  cooldownUntil: { type: Date, default: null, index: true },
  activeRequestsCount24h: { type: Number, default: 0 }
}, { timestamps: true });

// Primary Geospatial Compound Index
userSchema.index({ 
  location: '2dsphere', 
  bloodGroup: 1, 
  isAvailableForEmergency: 1, 
  cooldownUntil: 1 
});

export const User = mongoose.model('User', userSchema);
```

### 3.2 Emergency Request Schema (`models/EmergencyRequest.js`)
Stores the lifecycle state of a blood crisis, maintaining an immutable activity audit log and donor state transitions.

```javascript
import mongoose from 'mongoose';

const acceptedDonorSubSchema = new mongoose.Schema({
  donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  token: { type: String, required: true }, // 4-digit check-in token
  slotType: { type: String, enum: ['PRIMARY', 'STANDBY'], default: 'PRIMARY' },
  status: { 
    type: String, 
    enum: ['HOLD', 'EN_ROUTE', 'ARRIVED', 'DONATED', 'CANCELLED'], 
    default: 'HOLD' 
  },
  etaMinutes: { type: Number, default: 20 },
  acceptedAt: { type: Date, default: Date.now },
  holdExpiresAt: { type: Date, required: true }
}, { _id: false });

const emergencyRequestSchema = new mongoose.Schema({
  requesterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  patientName: { type: String, required: true, trim: true },
  hospitalName: { type: String, required: true, trim: true },
  hospitalLocation: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], required: true } // [lng, lat]
  },
  hospitalWardBed: { type: String, required: true }, // Prank deterrent
  bloodGroup: { 
    type: String, 
    required: true, 
    enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
    index: true 
  },
  bloodComponent: { 
    type: String, 
    enum: ['WHOLE_BLOOD', 'PLATELETS', 'PACKED_RBC', 'PLASMA'], 
    default: 'WHOLE_BLOOD' 
  },
  unitsNeeded: { type: Number, required: true, min: 1, max: 10 },
  unitsRemaining: { type: Number, required: true },
  unitsFulfilled: { type: Number, default: 0 },
  urgency: { type: String, enum: ['IMMEDIATE_2HR', 'WITHIN_TODAY'], default: 'IMMEDIATE_2HR' },
  requisitionSlipUrl: { type: String, default: null },
  verificationStatus: { 
    type: String, 
    enum: ['VERIFIED', 'PROVISIONAL'], 
    default: 'PROVISIONAL',
    index: true
  },
  currentSearchRing: { type: Number, enum: [1, 2, 3, 4], default: 1 },
  status: { 
    type: String, 
    enum: ['ACTIVE', 'FULFILLED', 'CANCELLED', 'EXPIRED'], 
    default: 'ACTIVE',
    index: true
  },
  acceptedDonors: [acceptedDonorSubSchema],
  activityLogs: [{
    timestamp: { type: Date, default: Date.now },
    message: { type: String, required: true },
    level: { type: String, enum: ['INFO', 'SUCCESS', 'WARN'], default: 'INFO' }
  }],
  expiresAt: { type: Date, default: () => new Date(Date.now() + 12 * 3600 * 1000) } // 12-hour TTL
}, { timestamps: true });

emergencyRequestSchema.index({ hospitalLocation: '2dsphere' });

export const EmergencyRequest = mongoose.model('EmergencyRequest', emergencyRequestSchema);
```

---

## 4. Geospatial Matching Engine (`services/geoMatch.service.js`)

When a dispatch event executes for Ring $N$, the matching service runs an optimized MongoDB `$nearSphere` query filtering for blood compatibility, active cooldowns, and deduplicating already-notified users:

```javascript
import { User } from '../models/User.js';
import { getCompatibleDonorGroups } from '../utils/bloodMatrix.js';
import { redisClient } from '../config/redis.js';

export async function findEligibleDonors(requestId, hospitalCoordinates, patientBloodGroup, maxDistanceMeters, limit = 25) {
  const [lng, lat] = hospitalCoordinates;
  const compatibleGroups = getCompatibleDonorGroups(patientBloodGroup);

  // 1. Fetch already notified donor IDs from Redis Set (Deduplication)
  const notifiedKey = `req:${requestId}:notified_donors`;
  const notifiedIds = await redisClient.smembers(notifiedKey);

  // 2. Query MongoDB 2dsphere
  const query = {
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: maxDistanceMeters
      }
    },
    bloodGroup: { $in: compatibleGroups },
    isAvailableForEmergency: true,
    $or: [
      { cooldownUntil: null },
      { cooldownUntil: { $lte: new Date() } }
    ]
  };

  // Exclude previously notified donors
  if (notifiedIds.length > 0) {
    query._id = { $nin: notifiedIds };
  }

  const eligibleDonors = await User.find(query)
    .select('_id name phone bloodGroup location')
    .limit(limit)
    .lean();

  // 3. Add newly identified donors to Redis deduplication set
  if (eligibleDonors.length > 0) {
    const newIds = eligibleDonors.map(d => d._id.toString());
    await redisClient.sadd(notifiedKey, ...newIds);
    await redisClient.expire(notifiedKey, 43200); // 12-hour TTL
  }

  return eligibleDonors;
}
```

---

## 5. Concurrency Engine & Atomic Slot Locks (`services/atomicClaim.service.js`)

In an emergency, race conditions occur when multiple donors click "Accept" simultaneously. To prevent over-acceptance and avoid turning donors away at the hospital, we use an atomic reservation engine backed by Redis.

```mermaid
sequenceDiagram
    autonumber
    actor Donor as Donor Browser
    participant API as Express API
    participant Redis as Redis Server
    participant Mongo as MongoDB
    participant Socket as Socket.IO Gateway

    Donor->>API: POST /api/donor/accept { requestId, donorId }
    API->>Redis: DECR req:<requestId>:units_remaining
    alt Counter >= 0 (Primary Slot Available)
        Redis-->>API: returns remaining >= 0
        API->>Redis: SET donor:<donorId>:active_hold (TTL 900s)
        API->>Mongo: Push donor to acceptedDonors (PRIMARY, HOLD)
        API->>Socket: Emit 'slot:reserved' to room request:<id>
        API-->>Donor: HTTP 200 { status: 'PRIMARY', token: '4819', holdExpiresIn: 900 }
    else Counter < 0 (All Primary Slots Filled)
        Redis-->>API: returns remaining < 0
        API->>Mongo: Push donor to acceptedDonors (STANDBY)
        API-->>Donor: HTTP 200 { status: 'STANDBY', message: 'You are backup lifesaver.' }
    end
```

### 5.1 Cancellation & Standby Auto-Promotion Logic
If a Primary donor taps **"I got stuck / Cancel"**:
1. Redis atomic increment: `INCR req:<requestId>:units_remaining`.
2. Mongo updates donor status to `'CANCELLED'`.
3. System finds the earliest `'STANDBY'` donor in `acceptedDonors`.
4. If found:
   * Redis decrements counter again.
   * Promotes Standby donor to `'PRIMARY'`.
   * Triggers targeted Socket alert: `standby:promoted` to `donor:<standbyDonorId>`.
   * Updates War Room feed: *"Standby donor promoted to primary slot."*

---

## 6. Background Queue Engine (BullMQ + Redis)

We decouple time-based escalation from the HTTP lifecycle using **BullMQ**.

```
[ New Request Created ]
           │
           ▼
  (BullMQ: dispatchQueue)
  ├── Job: 'dispatch-ring' { ring: 1, radius: 3000 }
  └── Delayed Job: 'escalate-ring' { ring: 2, radius: 8000 } (Delay: 180s)
           │
           ▼
  [ 180s Timer Expires ] ──> Worker Checks Redis: units_remaining == 0?
                                   │
                    ┌──────────────┴──────────────┐
                    ▼                             ▼
              [ YES: Done ]             [ NO: Escalate ]
            (Cancel escalations)        (Trigger Ring 2 + Schedule Ring 3 at +300s)
```

### 6.1 Worker Implementation (`queues/workers/escalationWorker.js`)
```javascript
import { Worker } from 'bullmq';
import { redisConnection } from '../../config/redis.js';
import { redisClient } from '../../config/redis.js';
import { EmergencyRequest } from '../../models/EmergencyRequest.js';
import { findEligibleDonors } from '../../services/geoMatch.service.js';
import { emitToRequestRoom, emitToDonorRoom } from '../../sockets/socketEmitter.js';
import { dispatchQueue } from '../queueManager.js';

export const escalationWorker = new Worker('emergencyDispatchQueue', async (job) => {
  const { requestId, ring, radiusMeters } = job.data;

  // 1. Check if emergency has already been fulfilled
  const remaining = await redisClient.get(`req:${requestId}:units_remaining`);
  if (remaining !== null && parseInt(remaining, 10) <= 0) {
    return { status: 'ABORTED_FULFILLED' };
  }

  const request = await EmergencyRequest.findById(requestId);
  if (!request || request.status !== 'ACTIVE') {
    return { status: 'ABORTED_INACTIVE' };
  }

  // 2. Execute Geospatial Match for current ring
  const matchedDonors = await findEligibleDonors(
    requestId,
    request.hospitalLocation.coordinates,
    request.bloodGroup,
    radiusMeters
  );

  // 3. Notify Donors via WebSockets (or SMS fallback)
  for (const donor of matchedDonors) {
    emitToDonorRoom(donor._id.toString(), 'emergency:incoming_alert', {
      requestId: request._id,
      patientName: request.patientName,
      hospitalName: request.hospitalName,
      bloodGroup: request.bloodGroup,
      unitsNeeded: request.unitsRemaining,
      urgency: request.urgency
    });
  }

  // 4. Update War Room Activity Log
  const logMsg = `Ring ${ring} (${radiusMeters / 1000} km) dispatched: Alerted ${matchedDonors.length} compatible donors.`;
  request.currentSearchRing = ring;
  request.activityLogs.push({ timestamp: new Date(), message: logMsg });
  await request.save();

  emitToRequestRoom(requestId.toString(), 'ring:escalated', {
    newRing: ring,
    radiusKm: radiusMeters / 1000,
    donorsAlerted: matchedDonors.length,
    message: logMsg
  });

  // 5. Schedule Next Ring Escalation if not at final ring
  if (ring === 1) {
    await dispatchQueue.add('escalate-ring', {
      requestId,
      ring: 2,
      radiusMeters: 8000
    }, { delay: 180 * 1000, jobId: `esc_${requestId}_ring_2` });
  } else if (ring === 2) {
    await dispatchQueue.add('escalate-ring', {
      requestId,
      ring: 3,
      radiusMeters: 15000
    }, { delay: 300 * 1000, jobId: `esc_${requestId}_ring_3` });
  } else if (ring === 3) {
    // Ring 4: Persistent Blood Bank Failover
    emitToRequestRoom(requestId.toString(), 'activity:log', {
      timestamp: new Date(),
      message: 'Reached maximum 15 km radius. Automated failover activated: displaying 24/7 emergency blood bank contacts.'
    });
  }

  return { ring, alertedCount: matchedDonors.length };
}, { connection: redisConnection });
```

---

## 7. Real-Time WebSockets Architecture (Socket.IO)

### 7.1 Room Topologies & Security
* **Auth Guard:** All WebSocket handshakes must validate a JWT token in `socket.handshake.auth.token`. Anonymous connections are restricted strictly to read-only War Room views.
* **Room Matrix:**
  * `request:<requestId>`: Subscribed to by the patient family and en-route donors.
  * `donor:<donorId>`: Dedicated private room for pushing targeted emergency modals.

### 7.2 WebSocket Event Catalog
| Event Name | Direction | Room Target | Payload Schema |
| :--- | :--- | :--- | :--- |
| `room:join_request` | Client $\rightarrow$ Server | N/A | `{ requestId: string }` |
| `activity:log` | Server $\rightarrow$ Client | `request:<id>` | `{ timestamp: string, message: string, level: string }` |
| `ring:escalated` | Server $\rightarrow$ Client | `request:<id>` | `{ newRing: number, radiusKm: number, donorsAlerted: number }` |
| `slot:reserved` | Server $\rightarrow$ Client | `request:<id>` | `{ unitsRemaining: number, donorMaskedName: string }` |
| `emergency:incoming_alert` | Server $\rightarrow$ Client | `donor:<id>` | `{ requestId, hospitalName, bloodGroup, units, urgency }` |
| `standby:promoted` | Server $\rightarrow$ Client | `donor:<id>` | `{ requestId, token: string, message: string }` |

---

## 8. REST API Contracts & Endpoint Specifications

### 8.1 Authentication Endpoints (`/api/auth`)
* `POST /api/auth/send-otp`  
  * **Body:** `{ "phone": "+919876543210" }`  
  * **Response (200):** `{ "success": true, "message": "OTP dispatched (valid for 5 mins)" }`
* `POST /api/auth/verify-otp`  
  * **Body:** `{ "phone": "+919876543210", "otp": "4829" }`  
  * **Response (200):** `{ "success": true, "token": "JWT_STRING", "user": { "_id", "phone", "roles" } }`

### 8.2 Emergency Request Endpoints (`/api/request`)
* `POST /api/request/create` (Authenticated or JIT with OTP)  
  * **Body:**
    ```json
    {
      "patientName": "Sunita Devi",
      "hospitalName": "City Care Hospital",
      "hospitalCoordinates": [77.2090, 28.6139],
      "hospitalWardBed": "ICU Bed 4",
      "bloodGroup": "B+",
      "bloodComponent": "WHOLE_BLOOD",
      "unitsNeeded": 2,
      "urgency": "IMMEDIATE_2HR"
    }
    ```
  * **Response (201):** `{ "success": true, "requestId": "req_101", "warRoomUrl": "/request/req_101" }`
* `GET /api/request/:id`  
  * **Response (200):** Full `EmergencyRequest` document with masked donor names.
* `POST /api/request/:id/upload-slip` (Multer multipart photo upload)  
  * **Response (200):** `{ "verificationStatus": "VERIFIED", "slipUrl": "https://..." }`

### 8.3 Donor Action Endpoints (`/api/donor`)
* `POST /api/donor/accept` (Protected: Donor)  
  * **Body:** `{ "requestId": "req_101", "preScreenConfirmed": true, "etaMinutes": 20 }`  
  * **Response (200):** `{ "status": "PRIMARY", "token": "8294", "holdExpiresAt": "..." }`
* `POST /api/donor/cancel-hold` (Protected: Donor)  
  * **Body:** `{ "requestId": "req_101", "reason": "TRAFFIC_DELAY" }`  
  * **Response (200):** `{ "success": true, "message": "Slot released without penalty." }`
* `POST /api/donor/heartbeat` (Protected: Donor)  
  * **Body:** `{ "requestId": "req_101", "status": "EN_ROUTE", "updatedEta": 10 }`

### 8.4 Hospital Administration Endpoints (`/api/hospital`)
* `POST /api/hospital/confirm-donation` (Protected: Hospital Admin)  
  * **Body:** `{ "requestId": "req_101", "token": "8294", "donorId": "usr_55" }`  
  * **Response (200):** `{ "success": true, "cooldownLockedUntil": "2026-08-15T00:00:00.000Z" }`

---

## 9. Security, Rate Limiting & Abuse Prevention

1. **Anti-Spam Request Rate Limiter:**
   ```javascript
   import rateLimit from 'express-rate-limit';

   export const emergencyCreationLimiter = rateLimit({
     windowMs: 24 * 60 * 60 * 1000, // 24 hours
     max: 2, // Maximum 2 active emergency broadcasts per IP / Phone
     message: { error: 'Daily emergency request limit reached. Please call our 24/7 hospital liaison.' }
   });
   ```
2. **OTP Abuse Limiter:** Maximum 5 OTP requests per 15 minutes per IP.
3. **Helmet & CORS:** Strict CORS origin lockdown to client domain; security headers enforced.

---

## 10. Disaster Recovery & Health Observability

* **Health Endpoint (`GET /api/health`):**
  Checks MongoDB connection state (`readyState === 1`), Redis `PING`, and BullMQ worker connectivity. Returns `HTTP 200 { status: 'HEALTHY' }` or `HTTP 503 { status: 'DEGRADED' }`.
* **Graceful Process Shutdown:**
  Listens for `SIGTERM` and `SIGINT`:
  1. Stops accepting new HTTP connections.
  2. Drains active BullMQ worker jobs.
  3. Closes Socket.IO client connections.
  4. Disconnects Mongoose and Redis cleanly.
