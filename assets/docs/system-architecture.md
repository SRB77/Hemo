# Unified System Architecture: RaktSetu (रक्तसेतु)
**End-to-End Integration Blueprint: Frontend, Backend, Data Pipeline & Containerization**

---

## Document Control
* **Document Version:** 1.0.0 (Unified Master Technical Architecture)
* **Status:** Approved for Implementation
* **Target Environment:** Multi-Container Dockerized Architecture
* **Frontend:** React 18+ (Vite) + Tailwind CSS + Zustand + Socket.IO Client
* **Backend:** Node.js (v18+ LTS) / Express + Mongoose + BullMQ + Socket.IO Server
* **Datastores:** MongoDB 7.0+ (`2dsphere` geospatial engine) + Redis 7.0+ (Atomic Cache & Message Broker)

---

## 1. End-to-End System Integration Architecture

This diagram illustrates the complete, bi-directional data flow spanning client devices, the API and real-time gateways, business domain services, queues, datastores, and external mock providers.

```mermaid
flowchart TD
    subgraph Client Layer [Client Devices]
        RequesterUI["Requester Mobile Web\n(Live Emergency War Room)"]
        DonorUI["Donor Mobile Web\n(Smart-Link / Emergency Modal)"]
        HospitalUI["Hospital Desk Portal\n(Check-In & Requisition Viewer)"]
    end

    subgraph Network Gateway [Network & Gateway Layer]
        CORS["CORS & Helmet Security Guard"]
        RateLimiter["IP & Phone Rate Limiters"]
        AuthGuard["JWT Handshake & Route Protector"]
    end

    subgraph Backend Core [Node.js / Express Modular Monolith]
        ExpressRouter["Express API Router\n(/api/auth, /api/request, /api/donor)"]
        SocketGateway["Socket.IO Real-Time Gateway\n(Rooms: request_:id, donor_:id)"]
        
        subgraph Domain Services
            GeoService["Geo-Matching Engine\n($nearSphere + Blood Matrix)"]
            ClaimService["Atomic Claim Engine\n(Redis DECR + Standby Queue)"]
            EscalationService["Escalation Coordinator"]
            OTPService["JIT OTP Manager"]
        end
    end

    subgraph Job Processing Layer [BullMQ Engine]
        DispatchQueue["BullMQ dispatchQueue"]
        EscalationWorker["Escalation Worker\n(Ring 1: 3m -> Ring 2: 5m)"]
        SweeperWorker["Heartbeat & Hold Sweeper\n(15-min TTL & 10-min Heartbeat)"]
    end

    subgraph Persistence Layer [Datastores]
        MongoDB[("MongoDB 7.0\n- Users (2dsphere index)\n- EmergencyRequests\n- DonationAudits")]
        RedisDB[("Redis 7.0 (In-Memory)\n- BullMQ Job State\n- Atomic Slot Counters\n- Notified Deduplication Sets\n- 300s OTP TTL Cache")]
    end

    subgraph External Providers [External & Mock Gateways]
        SMSGateway["SMS / WhatsApp Gateway\n(Twilio / Fast2SMS / Console Mock)"]
        StorageEngine["Requisition Slip Storage\n(Local Uploads / Cloudinary / S3)"]
    end

    RequesterUI & DonorUI & HospitalUI <-->|HTTP / REST| CORS
    RequesterUI & DonorUI & HospitalUI <-->|WebSockets (WSS)| SocketGateway
    CORS --> RateLimiter --> AuthGuard --> ExpressRouter
    
    ExpressRouter --> DomainServices
    DomainServices --> MongoDB
    DomainServices --> RedisDB
    DomainServices --> DispatchQueue
    
    DispatchQueue --> EscalationWorker & SweeperWorker
    EscalationWorker --> GeoService
    EscalationWorker --> SocketGateway
    SweeperWorker --> ClaimService
    
    DomainServices --> SMSGateway
    DomainServices --> StorageEngine
    SocketGateway --> RequesterUI & DonorUI & HospitalUI
```

---

## 2. End-to-End Lifecycle Sequence (Life of an Emergency Request)

This sequence diagram details the real-world operational flow from **$T = 0\text{ seconds}$ (Patient relative posts an emergency)** to **Donation Completion at the Hospital**.

```mermaid
sequenceDiagram
    autonumber
    actor Requester as Panicked Relative
    participant Web as React Web App
    participant API as Express API
    participant Redis as Redis Server
    participant BullMQ as BullMQ Worker
    participant Mongo as MongoDB (2dsphere)
    participant Socket as Socket.IO Gateway
    actor Donor as Nearby Donor
    actor Hospital as Hospital Desk

    %% Phase 1: Creation & JIT Onboarding
    Note over Requester,API: Phase 1: JIT Onboarding & Emergency Creation (< 45s)
    Requester->>Web: Enters Patient, Hospital, Bed #, Blood Group (B+), Phone
    Requester->>Web: Clicks "Dispatch Emergency Request"
    Web->>API: POST /api/auth/send-otp { phone }
    API->>Redis: SET otp:+919876543210 "4829" EX 300
    API-->>Requester: SMS with OTP
    Requester->>Web: Enters "4829"
    Web->>API: POST /api/request/create { payload + otp }
    API->>Redis: Verify OTP & Delete
    API->>Mongo: Create EmergencyRequest (Status: ACTIVE, unitsRemaining: 1)
    API->>Redis: SET req:req_101:units_remaining 1
    API->>BullMQ: Add 'dispatch-ring' { ring: 1, radius: 3000 }
    API-->>Web: HTTP 201 Created { requestId: "req_101", token: "JWT" }
    Web->>Web: Redirect to /request/req_101 (Live War Room)
    Web->>Socket: Join room "request:req_101"

    %% Phase 2: Ring 1 Dispatch & Real-Time Alerting
    Note over BullMQ,Donor: Phase 2: Ring 1 Geo-Match & Real-Time Notification
    BullMQ->>Mongo: $nearSphere query (lat, lng, 3000m, compatible: B+, O+, B-, O-)
    Mongo-->>BullMQ: Found 8 eligible active donors
    BullMQ->>Redis: SADD req:req_101:notified_donors [id1, id2... id8]
    BullMQ->>Socket: Emit 'activity:log' ("Dispatched alerts to 8 donors within 3 km")
    Socket-->>Web: War Room feed updates instantly
    BullMQ->>Socket: Emit 'emergency:incoming_alert' to room "donor:usr_55"
    Socket-->>Donor: Audio chime + Red Emergency Alert Modal pops up
    BullMQ->>BullMQ: Schedule delayed job 'escalate-ring' (Delay: 180s)

    %% Phase 3: Donor Acceptance & Atomic Claim
    Note over Donor,Web: Phase 3: 10-Second Pre-Screening & Atomic Lock
    Donor->>Donor: Ticks 3-point health check (No fever, no donation in 90d, no tattoos)
    Donor->>API: POST /api/donor/accept { requestId: "req_101", eta: 20 }
    API->>Redis: DECR req:req_101:units_remaining
    Redis-->>API: Returns 0 (Slot successfully secured!)
    API->>Redis: SET donor:usr_55:active_hold "req_101" EX 900 (15-min hold)
    API->>Mongo: Update request.acceptedDonors [{ donorId: usr_55, status: 'HOLD', token: '8294' }]
    API->>Socket: Emit 'slot:reserved' to room "request:req_101"
    Socket-->>Web: War Room radar updates: "Donor S. accepted! Reaching in 20 mins."
    API-->>Donor: HTTP 200 { status: 'PRIMARY', token: '8294', holdExpiresIn: 900 }

    %% Phase 4: Arrival & 90-Day Cooldown Enforcement
    Note over Donor,Hospital: Phase 4: Hospital Desk Check-in & Cooldown Lockout
    Donor->>Hospital: Arrives at Blood Bank & presents token "8294"
    Hospital->>API: POST /api/hospital/confirm-donation { requestId: "req_101", token: "8294" }
    API->>Mongo: Update EmergencyRequest (status: FULFILLED)
    API->>Mongo: Update User usr_55 (lastDonatedAt: NOW, cooldownUntil: NOW + 90 Days)
    API->>Mongo: Insert DonationAudit record
    API->>Socket: Emit 'request:fulfilled' to room "request:req_101"
    Socket-->>Web: War Room celebrates: "Request Complete! Blood Secured."
    API-->>Hospital: HTTP 200 OK (Donation confirmed, 90-day cooldown locked)
```

---

## 3. Containerization Architecture (`docker-compose.yml`)

The platform is fully containerized for local development and production deployment, orchestrating the web client, the API server, MongoDB, and Redis within an isolated bridge network.

```yaml
version: '3.8'

services:
  # Service 1: React Client (Vite Development Server / Nginx)
  client:
    build:
      context: ./client
      dockerfile: Dockerfile
    container_name: raktsetu-client
    ports:
      - "5173:5173"
    environment:
      - VITE_API_URL=http://localhost:5000/api
      - VITE_WS_URL=http://localhost:5000
    depends_on:
      - api
    networks:
      - raktsetu-network

  # Service 2: Node.js / Express API & WebSocket Server
  api:
    build:
      context: ./server
      dockerfile: Dockerfile
    container_name: raktsetu-api
    ports:
      - "5000:5000"
    environment:
      - PORT=5000
      - MONGO_URI=mongodb://mongodb:27017/raktsetu
      - REDIS_HOST=redis
      - REDIS_PORT=6379
      - JWT_SECRET=raktsetu_super_secret_jwt_key_2026
      - NODE_ENV=development
    depends_on:
      mongodb:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - raktsetu-network
    volumes:
      - ./server/uploads:/app/uploads

  # Service 3: MongoDB Database (with 2dsphere index support)
  mongodb:
    image: mongo:7.0
    container_name: raktsetu-mongodb
    ports:
      - "27017:27017"
    environment:
      - MONGO_INITDB_DATABASE=raktsetu
    volumes:
      - mongo_data:/data/db
    networks:
      - raktsetu-network
    healthcheck:
      test: echo 'db.runCommand("ping").ok' | mongosh localhost:27017/test --quiet
      interval: 10s
      timeout: 5s
      retries: 5

  # Service 4: Redis In-Memory Cache & Message Broker
  redis:
    image: redis:7.0-alpine
    container_name: raktsetu-redis
    ports:
      - "6379:6379"
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    networks:
      - raktsetu-network
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

networks:
  raktsetu-network:
    driver: bridge

volumes:
  mongo_data:
  redis_data:
```

---

## 4. Environment Variables & Secret Configuration

### 4.1 Backend Environment (`server/.env`)
```bash
# Server Networking
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173

# Database & Datastores
MONGO_URI=mongodb://localhost:27017/raktsetu
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Security & Tokens
JWT_SECRET=c9f8a84b12e3456789abcdef0123456789abcdef0123456789abcdef01234567
JWT_EXPIRATION=7d

# File Storage (Doctor Requisition Slips)
UPLOAD_DIR=uploads/
MAX_FILE_SIZE_BYTES=5242880 # 5 MB

# Escalation Timing Settings (Milliseconds)
RING_1_TIMEOUT_MS=180000    # 3 Minutes
RING_2_TIMEOUT_MS=300000    # 5 Minutes
RING_3_TIMEOUT_MS=420000    # 7 Minutes
HOLD_DURATION_SECONDS=900   # 15 Minutes
```

### 4.2 Frontend Environment (`client/.env`)
```bash
VITE_API_URL=http://localhost:5000/api
VITE_WS_URL=http://localhost:5000
VITE_APP_NAME="RaktSetu"
```

---

## 5. Comprehensive Failure Modes & Disaster Recovery Matrix

| Potential Failure Mode | Technical Impact | Architectural Mitigation Strategy |
| :--- | :--- | :--- |
| **Redis Server Crash / Restart** | BullMQ workers pause; in-memory slot locks lost. | Redis runs with `appendonly yes` (AOF persistence). On boot, BullMQ auto-resumes stalled jobs. Express checks MongoDB state as the source of truth if Redis key is missing. |
| **MongoDB Network Partition** | Inability to write new requests or read donor lists. | Mongoose connection pool implements automatic reconnection buffering (`bufferCommands: true`, `reconnectInterval: 1000ms`). Requests return `HTTP 503` with immediate 24/7 blood bank hotline cards. |
| **Donor Drops Connection (Subway / Tunnel)** | Socket.IO disconnects; donor cannot send heartbeat. | 10-Minute Sweeper Worker detects missing heartbeat after $+120\text{s}$ grace period. The slot is automatically released, and the Standby donor is promoted. |
| **Requester Browser Refresh / Battery Outage** | Active WebSocket connection drops. | Auth token & Request ID are stored in `localStorage` via Zustand `persist`. Reloading the page or entering phone number restores the exact War Room state via `GET /api/request/:id`. |
| **SMS Gateway Outage (Twilio / Fast2SMS)** | OTP cannot be delivered via carrier network. | Fallback to secondary gateway provider; for local development and demos, OTP is logged to server stdout and returned in mock debug headers. |
| **Mass Prank Attack (DDoS / Hoaxes)** | Flooding database with fake emergency requests. | 1. Rate limiter restricts phone/IP to max 2 active requests/24h.<br>2. Mandatory hospital bed/ward number required.<br>3. Hospital staff physical verification before blood donation. |

---

## 6. Testing & Quality Assurance Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             TESTING SUITE                                   │
├──────────────────────┬──────────────────────────────┬───────────────────────┤
│ Unit Tests (Vitest)  │ Integration Tests (Supertest)│ End-to-End Tests      │
├──────────────────────┼──────────────────────────────┼───────────────────────┤
│ • Blood compatibility│ • JIT Request creation       │ • Full War Room loop  │
│   matrix logic.      │   with OTP validation.       │   via Playwright /    │
│ • Haversine distance │ • Atomic slot reservation    │   automated client    │
│   calculations.      │   concurrency test.          │   simulation.         │
│ • Pre-screening      │ • MongoDB 2dsphere geo-query │ • WebSocket event     │
│   checklist validator│   accuracy under radius.     │   reception check.    │
└──────────────────────┴──────────────────────────────┴───────────────────────┘
```

---

## 7. Architectural Compliance & Sign-Off

This document finalizes the entire engineering blueprint across all tiers:
1. **[PRD.md](file:///Users/soumyaranjan/Desktop/projects/HEMO/PRD.md):** Defines product scope, personas, and emergency rules.
2. **[frontend-architecture.md](file:///Users/soumyaranjan/Desktop/projects/HEMO/frontend-architecture.md):** Defines client-side state, views, and Socket listeners.
3. **[backend-architecture.md](file:///Users/soumyaranjan/Desktop/projects/HEMO/backend-architecture.md):** Defines models, geo-queries, BullMQ queues, and REST APIs.
4. **[system-architecture.md](file:///Users/soumyaranjan/Desktop/projects/HEMO/system-architecture.md):** Unifies data flows, sequence lifecycles, Docker environments, and disaster recovery.
