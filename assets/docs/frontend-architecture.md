# Frontend System Architecture Document: RaktSetu (रक्तसेतु)
**Client-Side Design, Component Hierarchy, State Management & Real-Time Gateway**

---

## Document Control
* **Document Version:** 1.0.0
* **Target Platforms:** Mobile Web (PWA-ready), Tablet, Desktop Browsers
* **Primary Framework:** React 18+ (Vite)
* **Styling & Design System:** Tailwind CSS + Lucide Icons
* **Global State Management:** Zustand (with LocalStorage persistence)
* **Real-Time Client:** Socket.IO Client (v4.x)
* **HTTP Client:** Axios (with Interceptors)

---

## 1. Architectural Principles & Crisis UX Goals

1. **Sub-Second First Contentful Paint (FCP):** In a trauma emergency, users on weak hospital 4G connections cannot wait for 2MB bundles. Target bundle size $\le 300\text{ KB}$ (gzipped) using Vite code-splitting.
2. **Crash-Proof Crisis Interface (Zero White Screens):** Medical emergencies cannot tolerate unhandled React exceptions. Every critical view is wrapped in resilient **Error Boundaries** with persistent offline recovery states.
3. **Eliminating the "Black Hole" Panic:** The UI utilizes calming slate, teal, and clean medical white tones instead of high-stress flashing red animations. Every background backend activity is immediately reflected via real-time WebSocket state updates.
4. **Zero-Session-Loss Architecture:** If a user’s phone battery dies or their browser tab crashes, the active session is persisted in local storage. Reloading the page or entering the phone number immediately restores the **Live Emergency War Room**.

---

## 2. Route & Screen Hierarchy

```mermaid
flowchart TD
    AppRoot["App Root (Router + Global Providers)"]
    
    AppRoot --> LandingPage["1. Landing Page ('/')\n- Pulsing Red Emergency CTA\n- Lifesaver Donor CTA\n- Medical Disclaimer Banner"]
    
    AppRoot --> RequestPortal["2. Emergency Request Form ('/request/new')\n- Patient & Hospital Details\n- Ward / Bed # Deterrent\n- 1-Click JIT Phone OTP Modal"]
    
    AppRoot --> WarRoom["3. Live Emergency War Room ('/request/:id')\n- Search Radar & Milestone Bar\n- Live WebSocket Activity Feed\n- Masked Donor Status Cards\n- Persistent 24/7 Blood Bank Safety Net\n- Family Action Checklist"]
    
    AppRoot --> DonorHub["4. Donor Dashboard ('/donor/dashboard')\n- Emergency Availability Switch\n- Cooldown Status & Days Remaining\n- Donation History & Badges"]
    
    AppRoot --> DonorAlert["5. Smart-Link Alert View ('/donor/alert/:dispatchId')\n- Hospital Distance & Urgency Card\n- 10-Second Self-Screening Checkbox\n- Accept (15-min hold) / Decline Buttons\n- Standby Queue Prompts"]
    
    AppRoot --> HospitalPortal["6. Hospital Desk Portal ('/hospital/dashboard')\n- 4-Digit Token Verification Input\n- Requisition Slip Viewer\n- 'Donation Successful' Cooldown Trigger"]
```

---

## 3. Component Architecture & Directory Structure

```text
src/
├── assets/                  # Icons, medical SVGs, audio chime (alert.mp3)
├── components/              # Reusable UI Design System
│   ├── common/              # Primitives
│   │   ├── Button.jsx       # With loading spinners & double-click protection
│   │   ├── Input.jsx        # With validation feedback
│   │   ├── Modal.jsx        # Accessible dialog wrapper
│   │   ├── Badge.jsx        # Green (Verified) vs. Yellow (Provisional)
│   │   └── Disclaimer.jsx   # Non-dismissible medical disclaimer banner
│   │
│   ├── warRoom/             # Emergency War Room Subcomponents
│   │   ├── MilestoneRadar.jsx     # Visual Ring 1 -> Ring 2 -> Ring 3 progress
│   │   ├── LiveActivityFeed.jsx   # Auto-scrolling WebSocket event log
│   │   ├── DonorStatusCard.jsx    # Masked donor details (ETA, status)
│   │   ├── BloodBankSafetyNet.jsx # 1-tap phone dialer for backup blood banks
│   │   └── RequisitionUploader.jsx# Doctor slip photo upload modal
│   │
│   └── donor/               # Donor Subcomponents
│       ├── AlertModal.jsx         # Incoming dispatch overlay with audio chime
│       ├── PreScreenChecklist.jsx # 10-second medical eligibility check
│       ├── HeartbeatPrompt.jsx    # 10-minute check-in modal
│       └── CooldownWidget.jsx     # Circular progress countdown to next donation
│
├── pages/                   # Top-level Route Views
│   ├── HomePage.jsx
│   ├── CreateRequestPage.jsx
│   ├── WarRoomPage.jsx
│   ├── DonorDashboardPage.jsx
│   ├── SmartLinkAlertPage.jsx
│   └── HospitalDashboardPage.jsx
│
├── context/ or stores/      # Zustand Global Stores
│   ├── useAuthStore.js      # User identity, JWT, phone verification
│   ├── useRequestStore.js   # Active emergency request & War Room state
│   ├── useDonorStore.js     # Availability, active hold timers, cooldown
│   └── useSocketStore.js    # Socket.IO connection & event listeners
│
├── services/                # API Client Layer (Axios)
│   ├── apiClient.js         # Base Axios instance + Interceptors
│   ├── authApi.js           # OTP generation & verification
│   ├── requestApi.js        # Emergency creation, slip upload, status
│   └── donorApi.js          # Acceptance, cancel, heartbeat
│
├── hooks/                   # Custom Utility Hooks
│   ├── useGeolocation.js    # Browser GPS detection with manual fallback
│   ├── useCountdown.js      # 15-minute hold & 60-second OTP timers
│   └── useAudioAlert.js     # Web Audio API emergency alert sound
│
├── utils/                   # Pure Helper Functions
│   ├── bloodMatrix.js       # Compatibility calculation
│   └── formatters.js        # Time formatting, masked phone formatter
│
├── App.jsx                  # Route definitions & Toast/Modal containers
└── main.jsx                 # Entry point with Tailwind CSS
```

---

## 4. State Management Architecture (Zustand)

Instead of heavy Redux boilerplate or inefficient React Context re-renders, we use **Zustand**. It provides atomic state slices, zero boilerplate, and allows the Socket.IO listener to update stores **outside** React component lifecycles.

```mermaid
flowchart LR
    subgraph Zustand Global Stores
        AuthStore["useAuthStore\n- user: { phone, role, bloodGroup }\n- token: JWT\n- isAuthenticated: boolean"]
        RequestStore["useRequestStore\n- activeRequest: IEmergencyRequest\n- remainingUnits: number\n- currentRing: 1 | 2 | 3\n- activityLogs: string[]"]
        DonorStore["useDonorStore\n- isAvailable: boolean\n- activeHold: { expiresAt, token }\n- isStandby: boolean\n- cooldownUntil: Date"]
    end

    SocketListener["Socket.IO Event Gateway"] -->|Updates| RequestStore
    SocketListener -->|Updates| DonorStore
    AxiosResponse["REST API Responses"] -->|Hydrates| AuthStore
    AxiosResponse -->|Hydrates| RequestStore
    
    RequestStore -->|Re-renders| WarRoomView["War Room Components"]
    DonorStore -->|Re-renders| DonorDashboardView["Donor Hub Components"]
```

### 4.1 Store Implementations

#### A. Auth Store (`useAuthStore.js`)
Persisted in `localStorage` so refreshing the browser maintains authentication:
```javascript
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      setAuth: (user, token) => set({ user, token, isAuthenticated: true }),
      logout: () => set({ user: null, token: null, isAuthenticated: false }),
    }),
    { name: 'raktsetu-auth' }
  )
);
```

#### B. Active Emergency Request Store (`useRequestStore.js`)
Manages the real-time state of the Live War Room:
```javascript
import { create } from 'zustand';

export const useRequestStore = create((set) => ({
  request: null,
  logs: [],
  unitsRemaining: 0,
  currentRing: 1,
  
  setRequest: (data) => set({ 
    request: data, 
    unitsRemaining: data.unitsRemaining,
    currentRing: data.currentSearchRing,
    logs: data.activityLogs || []
  }),
  
  addLog: (logMessage) => set((state) => ({ 
    logs: [logMessage, ...state.logs] 
  })),
  
  decrementUnits: () => set((state) => ({ 
    unitsRemaining: Math.max(0, state.unitsRemaining - 1) 
  })),
  
  setRing: (ring) => set({ currentRing: ring })
}));
```

---

## 5. Real-Time Client Architecture (Socket.IO)

### 5.1 Socket Connection Lifecycle & Channel Management
The frontend maintains a single, persistent Socket.IO connection that reconnects automatically using exponential backoff:

```javascript
// src/services/socketClient.js
import { io } from 'socket.io-client';
import { useRequestStore } from '../stores/useRequestStore';
import { useDonorStore } from '../stores/useDonorStore';

const SOCKET_URL = import.meta.env.VITE_WS_URL || 'http://localhost:5000';

class SocketService {
  constructor() {
    this.socket = null;
  }

  connect(token) {
    if (this.socket) return;

    this.socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'], // Fallback for restrictive hospital networks
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    this.registerGlobalListeners();
  }

  joinRequestRoom(requestId) {
    if (this.socket) {
      this.socket.emit('room:join_request', { requestId });
    }
  }

  registerGlobalListeners() {
    // War Room Micro-Activity Updates
    this.socket.on('activity:log', (logEntry) => {
      useRequestStore.getState().addLog(logEntry);
    });

    // Ring Escalation Event
    this.socket.on('ring:escalated', ({ newRing, message }) => {
      useRequestStore.getState().setRing(newRing);
      useRequestStore.getState().addLog({ timestamp: new Date(), message });
    });

    // Donor Accepted & Slot Reserved
    this.socket.on('slot:reserved', ({ unitsRemaining, donorMaskedName }) => {
      useRequestStore.getState().decrementUnits();
      useRequestStore.getState().addLog({
        timestamp: new Date(),
        message: `Donor ${donorMaskedName} accepted! Slot locked.`
      });
    });

    // Donor-Specific Alert Modal
    this.socket.on('emergency:incoming_alert', (dispatchData) => {
      useDonorStore.getState().triggerIncomingAlert(dispatchData);
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

export const socketService = new SocketService();
```

### 5.2 Audio Chime System
When an emergency alert arrives on a donor's dashboard, relying on text alone is insufficient. The client triggers a pleasant, high-visibility medical audio chime:
```javascript
// src/hooks/useAudioAlert.js
export const playEmergencyChime = () => {
  try {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, audioContext.currentTime); // D5
    osc.frequency.setValueAtTime(880, audioContext.currentTime + 0.15); // A5

    gain.gain.setValueAtTime(0.2, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.6);

    osc.connect(gain);
    gain.connect(audioContext.destination);

    osc.start();
    osc.stop(audioContext.currentTime + 0.6);
  } catch (err) {
    console.warn("Audio autoplay blocked by browser policy until user interaction.", err);
  }
};
```

---

## 6. HTTP API Layer & Interceptors (Axios)

### 6.1 Base Client Configuration
```javascript
// src/services/apiClient.js
import axios from 'axios';
import { useAuthStore } from '../stores/useAuthStore';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 10000, // 10-second timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Injects Bearer JWT
apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response Interceptor: Global Error Handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 429) {
      // Rate Limit Reached
      alert("Rate limit exceeded: Too many emergency attempts. Please call our 24/7 hotline.");
    } else if (error.response?.status === 401) {
      // Session Expired
      useAuthStore.getState().logout();
    }
    return Promise.reject(error);
  }
);
```

---

## 7. Frontend Rate-Limiting & Abuse Prevention

To protect the server from panic-induced double submissions and DDoS:
1. **Double-Click Protection on Submit:**
   * Every submit button (e.g., "Dispatch Emergency Request", "Accept Slot") implements an active `isSubmitting` lock.
   * Button is physically disabled and shows a spinner during the request-response lifecycle.
2. **OTP Resend Cooldown (Visual Countdown):**
   * The "Resend OTP" link is disabled for 60 seconds with an active client-side countdown timer.
3. **Form Debouncing on Location Inputs:**
   * Manual hospital search text inputs are debounced by 350ms before firing autocomplete queries.

---

## 8. Client Performance & Offline Resilience

1. **Vite Code-Splitting Strategy:**
   * Heavy libraries (like Leaflet / Mapbox map renderers) are lazily loaded via `React.lazy()` only when the user opens the map selector.
2. **Persistent Offline Banner:**
   * An event listener on `window.addEventListener('offline')` activates a sticky amber banner at the top of the viewport:  
     *"⚠️ Internet connection lost. Reconnecting to emergency dispatch server..."*
3. **Optimistic UI Updates:**
   * When a donor clicks "I got stuck / Cancel", the UI updates immediately to release the slot on screen before waiting for the network round-trip.

---

## 9. Frontend System Architecture Summary Matrix

| Layer | Technology | Key Responsibility in RaktSetu |
| :--- | :--- | :--- |
| **Framework** | React 18+ (Vite) | Blazing-fast component rendering with minimal footprint. |
| **Styling** | Tailwind CSS | Low-overhead utility CSS preventing runtime style calculations. |
| **State** | Zustand | Manages Auth, Active War Room, and Donor stores with zero re-render overhead. |
| **Sockets** | Socket.IO Client | Maintains bi-directional connection for real-time War Room activity logs. |
| **Network** | Axios | Handles REST endpoints with automated JWT injection and error interceptors. |
| **Audio** | Web Audio API | Generates synthetic emergency chimes without loading external audio assets. |
