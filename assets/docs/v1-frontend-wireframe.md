# RaktSetu V1: Frontend Wireframe

**Status:** First draft for review  
**Purpose:** Agree on screen layout, navigation and user actions before setting up the backend.  
**References:** [V1 PRD](v1-plan-PRD.md), [V1 architecture](v1-plan-architecture.md), [execution plan](v1-execution-plan.md).

This is a low-fidelity, mobile-first sketch. Boxes show information hierarchy and actions, not final colors, typography or pixel-accurate layouts. Illustrative names and numbers are sample data.

## 1. Overall journey

```text
                           HOME
                    /                 \
        NEED BLOOD                     WANT TO HELP
             |                                |
       Request form                     Donor registration
             |                                |
        Phone + OTP                       Phone + OTP
             |                                |
    Request created                    Donor dashboard
             |                                |
         WAR ROOM <---- request alert ---- Donor alert
             |                             /       \
       Updates + contact               Accept     Decline
             |                             |
       Requester conversation <----> Donor conversation*
             |                             |
       Request status              Hold / check-in / cancel
                                           |
                                  Hospital desk confirms
                                           |
                                   Completion + cooldown
```

*Conversation is a proposed addition to the PRD for direct coordination. Agree its scope during review. The same signed-in person can act as both requester and donor.

## 2. Shared interface

- Simple header with RaktSetu, current section and access to sign-in or account/activity.
- A concise medical disclaimer: the platform coordinates; hospital staff determine eligibility and treatment.
- Large touch targets, clear text, visible loading/error feedback and an accessible mobile layout.
- On larger screens, use a centered content area and side-by-side panels where helpful; preserve the same actions and order.
- Show connectivity/reconnection feedback when needed. Restore server state after refresh or reconnection.

## 3. Home

```text
┌──────────────────────────────────┐
│ RaktSetu               Sign in   │
├──────────────────────────────────┤
│ Blood support, when it matters.  │
│ Find nearby donors or volunteer. │
│                                  │
│ [ Request blood              → ] │
│                                  │
│ [ Become a donor             → ] │
│                                  │
│ Already have an active request?  │
│ [ View my activity ]             │
├──────────────────────────────────┤
│ Coordination support only.       │
│ Hospital staff make medical      │
│ decisions.                       │
└──────────────────────────────────┘
```

**Actions:** Request blood opens the request form; Become a donor opens registration or the donor dashboard if already registered. Activity returns a signed-in user to their own requests and donations.

## 4. Request blood and phone OTP — Feature 1

```text
┌──────────────────────────────────┐
│ ← Request blood                  │
├──────────────────────────────────┤
│ Patient name        [          ] │
│ Hospital name       [          ] │
│ Hospital location   [ Use GPS  ] │
│                     [ Set pin  ] │
│ Ward / bed number   [          ] │
│ Blood group         [ Select   ] │
│ Units needed        [ −  1  + ] │
│ Urgency             [ Select   ] │
│ Phone number        [ +91      ] │
│                                  │
│ [ Continue to verification   → ] │
│ Medical disclaimer               │
└──────────────────────────────────┘
              ↓
┌──────────────────────────────────┐
│ Verify your phone                │
│ Enter the code sent to +91 …     │
│          [ _ _ _ _ ]             │
│ [ Verify and dispatch ]          │
│ Resend code   ·   Change number  │
└──────────────────────────────────┘
```

On success, open the War Room. Keep entered form values when verification fails or the dialog closes. Show field errors next to the relevant field, a resend countdown, and a clear retry state. In the local demo, show that the OTP is simulated; no real SMS is implied. Hospital location means the hospital's location, which the requester must be able to correct if GPS represents their current position.

## 5. Request status / War Room — Features 2, 4, 5 and 6

```text
┌──────────────────────────────────┐
│ ← My request          ● Live     │
├──────────────────────────────────┤
│ City Care Hospital               │
│ B+ · 2 units · Immediate        │
│ 1 donor reserved · 1 still needed│
│ Slip: Not uploaded / Uploaded    │
│ [ Add requisition slip ]         │
├──────────────────────────────────┤
│ Search progress                  │
│ [● 3 km] ─ [ 8 km ] ─ [ 15 km ] │
│ Searching nearby donors…         │
├──────────────────────────────────┤
│ Activity                         │
│ 10:02 Request created            │
│ 10:03 Search started             │
│ 10:04 A donor accepted           │
├──────────────────────────────────┤
│ Accepted donors                  │
│ Donor R.  ·  En route  ·  20 min│
│ [ Open conversation ]*           │
├──────────────────────────────────┤
│ Blood-bank contacts              │
│ [ Call local blood bank       ]  │
│ Keep requisition and patient ID  │
│ ready for the hospital.          │
│ [ Cancel request ]               │
└──────────────────────────────────┘
```

Display only events the system can substantiate: a notification queued, emitted, delivered or opened are different states. The directory is visible while searching; contacts and availability must be real and maintained before real-world use. The request remains open until the required units are confirmed, not merely reserved. On lost connectivity, display a banner and reload state on reconnect. Uploading a file shows **uploaded/pending review**, not **verified**, until an authorized review occurs.

## 6. Donor onboarding and dashboard — Features 3 and 7

```text
┌──────────────────────────────────┐
│ ← Become a donor                 │
├──────────────────────────────────┤
│ Name                [          ] │
│ Phone number        [ +91      ] │
│ Blood group         [ Select   ] │
│ Location            [ Set pin  ] │
│ Last donation date  [ Optional ] │
│ [ Continue to phone OTP      → ] │
└──────────────────────────────────┘
              ↓
┌──────────────────────────────────┐
│ Donor dashboard                  │
│ Available for emergencies  [ ON ]│
│                                  │
│ Alerts and active commitments    │
│ ┌──────────────────────────────┐ │
│ │ B+ needed · 2 units          │ │
│ │ City Care · 2.4 km           │ │
│ │ [ View request ]             │ │
│ └──────────────────────────────┘ │
│                                  │
│ Cooldown: Not active             │
│ [ My donation history ]          │
└──────────────────────────────────┘
```

An empty dashboard says there are no current alerts. Availability can be changed; cooldown and active commitments are shown when relevant. Location and blood group are self-reported; the hospital performs its own assessment.

## 7. Donor alert, acceptance and hold — Features 5 and 7

```text
┌──────────────────────────────────┐
│ ← Emergency request              │
│ City Care Hospital · 2.4 km      │
│ B+ · 2 units · Immediate         │
│ Slip: Uploaded / Not uploaded   │
│                                  │
│ Before accepting, confirm:       │
│ [ ] I feel healthy today         │
│ [ ] No blood donation in 90 days │
│ [ ] No recent tattoo, piercing   │
│     or major surgery (6 months)  │
│                                  │
│ [ Accept and commit ]            │
│ [ Decline ]                      │
│ Hospital staff decide whether    │
│ you are eligible to donate.      │
└──────────────────────────────────┘
              ↓
┌──────────────────────────────────┐
│ Primary slot reserved            │
│ Hold remaining: 14:32            │
│ Hospital check-in code: 4819     │
│ [ Open navigation ]              │
│ [ Open conversation ]*           │
│ [ I cannot make it ]             │
└──────────────────────────────────┘
```

If primary capacity is full, show standby position and explain that the donor should wait for promotion. For a primary donor, show a heartbeat prompt with still on the way, running late and cancel choices. Timers and status come from the server; the final hold/heartbeat timing rules must be reconciled before implementation. The screening checklist is an acknowledgement, not clinical clearance.

## 8. Conversation — proposed addition

```text
┌──────────────────────────────────┐
│ ← Conversation · City Care       │
│ Requester and accepted donor     │
├──────────────────────────────────┤
│ Donor: I am on my way.           │
│                 Thank you. :You  │
│                                  │
├──────────────────────────────────┤
│ [ Write a message…       ] [Send]│
└──────────────────────────────────┘
```

A separate thread per accepted donor is the proposed default. Only the requester and that donor can access it. Show pending or failed sends and restore saved messages on refresh. This screen is a design proposal: the V1 PRD does not yet define chat behavior or its API.

## 9. Hospital desk and completion — Feature 8

```text
┌──────────────────────────────────┐
│ Hospital desk                    │
│ Request ID       [             ] │
│ Donor code       [ _ _ _ _     ] │
│ [ Find donation ]                │
├──────────────────────────────────┤
│ Request and donor summary        │
│ [ Confirm successful donation ]  │
└──────────────────────────────────┘
              ↓
┌──────────────────────────────────┐
│ Donation recorded                │
│ 1 of 2 units confirmed           │
│ Donor cooldown: 90 days          │
│ [ Back to desk ]                 │
└──────────────────────────────────┘
```

Only an authorized hospital user can confirm. The screen distinguishes one confirmed donation from a fully completed multi-unit request. The method for provisioning a hospital user must be decided before building this feature.

## 10. Review points and next action

1. Does this screen order feel right for requesters and donors?
2. Should requester and accepted donor communicate through the proposed in-app thread, or should the product use another coordination method?
3. Is the War Room information hierarchy right: request and progress first, donor status next, bank contacts always available?
4. Do the donor alert, standby and hospital desk screens show the actions needed for the V1 journey?

Once this wireframe is agreed, create the project structure and start backend Feature 1, then continue in the [feature sequence](v1-execution-plan.md#2-feature-sequence).
