# RaktSetu V1: Feature-by-Feature Execution Plan

**Status:** In progress — frontend wireframe  
**Product scope:** [V1 PRD](v1-plan-PRD.md)  
**Technical reference:** [V1 architecture](v1-plan-architecture.md)  
**First deliverable:** [V1 frontend wireframe](v1-frontend-wireframe.md)

## 1. Working approach

The V1 PRD defines the features we intend to deliver; the architecture plan guides their implementation. We will implement them one at a time in the order of the PRD, rather than replacing V1 with a smaller feature set or attempting the whole application in one pass.

We will work in these stages:

1. **Frontend wireframe:** Establish and review the full V1 screen flow and interaction model. This is a design artifact, not the production client.
2. **Server and database setup:** Once the wireframe is agreed, establish the project structure and runnable local infrastructure.
3. **Backend features:** Implement the V1 features in the order below. For each, define its API behavior, implement it, test it, and review its result before progressing. Infrastructure shared by later features can be introduced as needed.
4. **Core backend journey:** Test the integrated requester, donor and hospital journeys, including communication and persistence, before building the real client.
5. **Frontend implementation:** Build the reviewed client screens in manageable chunks and connect them to the tested backend. Test each integrated journey.
6. **V1 acceptance:** Verify the acceptance criteria from the V1 PRD, document demo setup and identify any unmet criteria honestly.

Feature ordering does not mean forcing a feature to be independently complete when it depends on a later one: implement and test its available API and data behavior first, then explicitly revisit the integration when its dependency exists. For example, a request can be created in Feature 1 before Feature 3 matches donors, and Feature 2 can record an uploaded slip without claiming it has been verified.

## 2. Feature sequence

| Step | V1 PRD feature | Backend chunk and evidence | Later integration |
| --- | --- | --- | --- |
| 1 | **JIT onboarding and emergency posting** | Phone OTP, unified user, validated emergency creation, request retrieval and development OTP provider. Verify requester sign-in and create/read responses. | Feature 3 begins matching; the client later provides the form and War Room. |
| 2 | **Progressive trust and requisition** | Optional slip upload and private retrieval, with honest upload/review states; provisional requests can proceed. Test upload, access and no-slip paths. | Authorized hospital review can establish verification; physical processes and abuse decisions need explicit workflows. |
| 3 | **Geospatial matching and compatibility** | Donor profile and availability, location indexing, compatibility and cooldown filtering. Test group, distance and eligibility boundaries with seeded donors. | Feature 4 invokes matching for each search ring. |
| 4 | **BullMQ ring escalation** | Queue dispatch and retries, notification records and deduplication, 3/8/15 km timed expansion and final failover state. Test scheduling and worker behavior with configurable demo timings. | Socket updates and actual delivery depend on Feature 6/7; V1 SMS links are mocked. |
| 5 | **Claims and standby** | Primary claims, standby, cancellation, promotion, hold expiry and heartbeat with consistent persisted state. Test concurrent and repeated actions and multi-unit requests. | Feature 6 displays status, Feature 7 offers donor actions and Feature 8 records donations. |
| 6 | **Live War Room** | Authorized request views, durable activity and Socket.IO updates; restore current state on reconnect. Test room access, status events and recovery. | Reviewed War Room UI is implemented during client work. |
| 7 | **Donor hub and self-screening** | Donor alert access, availability, pre-screen acknowledgement and donor actions. Test eligibility and participant access; mock outbound smart links in development. | Client implements donor screens and alert interactions. |
| 8 | **Hospital confirmation and cooldown** | Authorized desk confirmation, donation audit, 90-day cooldown and correct partial/multi-unit fulfillment. Test token validation, repeat confirmation and donor eligibility. | Client implements hospital desk and donor cooldown display. |

### Communication across the journey

The requester and accepted donor need a way to coordinate. The previous plan proposed a request-specific in-app conversation; this is an additional design decision to confirm during wireframe review, because the V1 PRD describes coordination and privacy but does not define a chat API. If kept, implement and API-test participant-restricted, persisted messages as a separate backend chunk after acceptance and before the integrated journey test. Real-time message updates can build on Feature 6. Phone numbers should not be exposed by default.

## 3. Feature checkpoint

For every backend feature:

1. Identify the feature's user outcome, dependencies and scope from the V1 documents.
2. Agree the API inputs, outputs, authorization and state changes; provide example requests and responses.
3. Implement the feature in the existing structure.
4. Run focused automated tests, then inspect the endpoints through a browser-accessible API tool where applicable.
5. Record what passed, what is deferred until a later dependency, and any decision needed. Move to the next feature only after the chunk is reviewed.

Use a locally hosted interactive API reference or similar browser-accessible tool so Postman installation is not required. A public web client may not be able to call `localhost` due to browser and network restrictions; verify access when the server exists and use the local tool if necessary. Real-time events and background jobs also need appropriate automated/integration tests, not only manual HTTP calls.

## 4. Foundation and technical boundaries

After wireframe review, set up the `client/` and `server/` structure, Express, MongoDB, Redis, BullMQ, Socket.IO and Docker according to the V1 architecture, introducing components when needed. Provide repeatable seed data and documented setup. Use mock OTP and notification links in local development as specified in the V1 PRD; do not imply they deliver real SMS or verify a real phone number.

Build basic authentication, authorization and validation as part of each applicable feature. The detailed anti-abuse mechanisms can be implemented as their own scoped work. A slip photo is evidence of an upload, not proof of a genuine document. The hospital remains responsible for clinical assessment. Track available, reserved and fulfilled units separately, so a single donation does not complete a multi-unit request.

## 5. Frontend implementation after backend verification

Use the reviewed wireframe to build mobile-first screens: landing and OTP, requester form, live War Room, donor registration/dashboard/alert, and hospital desk. Connect each screen to the tested API and real-time events, with loading, empty and error states. Run the complete seeded flow through the browser after the individual screens are connected.

## 6. Completion criteria

Use the [V1 PRD acceptance criteria](v1-plan-PRD.md) as the baseline: JIT submission, accurate geo/compatibility matching, timed escalation, safe concurrent claims and standby, live updates, donation cooldown and reproducible Docker startup. Exercise multi-unit completion and recovery as well. Measure performance targets rather than assuming them. Clearly distinguish a local demo with mocked services and seeded contacts from an operational emergency service.

## 7. Current step

Review [v1-frontend-wireframe.md](v1-frontend-wireframe.md), including the suggested communication interaction. Revise the wireframe together, then start project setup and Feature 1. No server, database or production client implementation has started.
