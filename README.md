# Kavach

## Current deployment paths

- [Azure backend handoff](docs/azure-handoff.md) covers the hosted API, Entra sign-in and deployment verification.
- [Local AWS SAM demo](docs/sam-demo.md) runs the same check-in logic in a Lambda container.

The project plan below records the original AWS cloud architecture.


**An opt-in Android safety companion for daily commutes and possible falls.**

Kavach asks the person carrying the phone to check in when a journey changes unexpectedly or the phone registers a possible fall. The person can dismiss the prompt or request help. If a cloud-registered check-in goes unanswered, Kavach alerts a trusted contact chosen in advance.

**Status** · Day 1 mobile prototype with local fixtures · Two developers · One weekend, two days maximum

[Features](#features) · [Architecture](#aws-architecture) · [API](#integration-contract) · [Two-day plan](#week-1--two-day-build) · [Demo](#demo-script) · [Release checks](#acceptance-tests)

## Run the Day 1 demo

Use Node 22.23 or newer in the 22.x line. From the repository root, run

```sh
cd mobile
npm ci
npm run web
```

For Android, run `npm start` and open the QR code with an Expo Go version compatible with SDK 58. No AWS account, API credentials or GPS permissions are needed for the mock build.

1. Tap **Usual route** to open the scenario picker. Choose **Unexpected detour**, allow check-ins, then tap **Start trip**.
2. Watch the marker leave the purple corridor. Each 850 ms advances the synthetic clock by ten seconds. The check-in uses a real 30-second countdown.
3. Choose **I'm safe** to continue, **End trip** to cancel, or **Get help** to simulate an immediate alert. Letting the countdown expire also simulates an alert. No message leaves the device. Reloading clears the session.
4. Compare **Traffic diversion**, **Unknown traffic** and **Weak GPS**. The dashed route is the known alternate. All map geometry and the contact are fictional.

Run `npm test`, `npm run typecheck` and `npm run lint` inside mobile. The detector uses local metre-scaled coordinates in [route.ts](mobile/src/route.ts). The adapter in [api.ts](mobile/src/api.ts) matches the commute subset of the contract below. Keep the mock as the default until a JWT-backed adapter, retry handling, recipient verification and live-mode labels are tested together. The app currently has no sign-in, remote timer, background tracking, motion monitoring or Civic view.

## Deploy the web demo to Azure

See [Azure deployment instructions](docs/azure-deployment.md) to build the web
demo and publish it to Azure Static Web Apps. Run `npm run build:web` from
`mobile` to export the website, or `npm run deploy:azure` to build and deploy.
Pushes to `main` run checks and publish automatically through GitHub Actions.

## What we want to prove

A woman taking her regular cab home sees a detour. If the cab joins a plausible alternate road during congestion, Kavach can explain the change. If the vehicle keeps moving away from the agreed route, Kavach asks whether she is okay. She can choose **I'm safe**, **End trip**, or **Get help**. Her contact cannot turn on tracking or watch the commute.

An older adult can separately enable a motion check. A possible fall triggers the same check-in with large controls, sound and vibration. Both experiences share one escalation workflow, so we can build and test it once.

For a municipal transport team, Kavach Civic demonstrates how to spot areas worth reviewing for roadworks or poor connectivity. Counts represent check-in events. They cannot establish crime rates, actual falls or how safe a neighbourhood is.

> This is a supervised prototype. Keep the app visible. It can miss events, produce false alarms and lose connectivity. Email can be delayed. Do not rely on it for emergency response, medical monitoring or unattended care. No automatic dispatch or government integration is included.

## Features

| Experience | Two-day deliverable | Boundary |
| --- | --- | --- |
| Consent and control | Separate switches for commute and motion, named demo recipient, visible active state and stop button | Off by default. Only the signed-in participant can start a session |
| SafeRoute | Choose a saved synthetic commute, replay GPS fixes, draw the route and compare with an alternate | No collection of home addresses or automatic route learning |
| Traffic context | Compare clear, congested and unknown scenarios with labelled fixtures | Live Amazon Location routing is a stretch goal. Never describe a replay as live traffic |
| Sahara | Replay motion samples through a possible-fall detector. Show a live foreground sensor indicator on a supported Android phone | No medical claim, wearable support or background guarantee |
| Check-in | Accessible countdown, immediate help, cancellation, offline and late-response states | One outstanding check-in per session |
| Trusted contact | Send a real test email through Amazon SNS to one confirmed team inbox | No public subscriber endpoint, arbitrary recipients, SMS or continuous location sharing |
| Kavach Civic | Read-only screen with synthetic weekly district totals, session counts and suppressed small groups | No real incident feed, individual pins, device IDs or drill-down |

### SafeRoute decision rules

The following values are starting points for deterministic tests. They need field evaluation before real use.

1. On Start, show the approved corridor, active permissions and alert recipient. Keep the path and GPS samples on the device. Use a fixture clock so replay can run faster than real time.
2. For each fix, reject stale timestamps, out-of-order samples and reported accuracy worse than 50 m. Show **Weak GPS** and reset persistence on gaps over 15 seconds. Poor signal alone never alerts a contact.
3. Measure the shortest distance to a route segment in metres. Require a distance above 150 m for 60 continuous seconds before prompting. A return to the corridor resets the timer.
4. If congestion is reported **and** the user follows a known alternate, show the likely explanation and allow one extra 30-second grace period. A continuing deviation still prompts. Clear or unavailable traffic uses the normal timer. Traffic alone cannot prove intent or danger.
5. After **I'm safe**, suppress repeat detour prompts for five minutes or until the user rejoins the route. Manual help remains available. Stop clears the session and requests cancellation of any outstanding cloud timer.

### Sahara decision rules

- Process accelerometer readings locally. Normalize the units at the sensor adapter. Compare a short acceleration peak, a change in the gravity direction before and after the peak, and a subsequent low-motion interval.
- Start the replay tests with a peak above 2.5 g, a direction change above 45 degrees and ten seconds of low motion. Keep thresholds configurable. A dropped phone can look like a fall, and a real fall can lack one of these signals.
- Test with recorded synthetic arrays for walking, sitting, impact followed by movement and impact followed by stillness. Never ask anyone to fall for a demo.
- If sensors are unavailable or the app leaves the foreground, display monitoring as interrupted on return. Discard raw samples. Preserve access to manual help.

### Alert behaviour

The app displays the prompt immediately. The server returns an incident ID and authoritative deadline. Use 30 seconds for the demo. Show **Remote alert armed** only after the server confirms the workflow started.

| User action or event | Expected behaviour |
| --- | --- |
| I'm safe or stop before deadline | Server conditionally cancels the pending incident. UI waits for confirmation |
| Get help | Bypass the wait and claim the alert immediately, including when no sensor event exists |
| No response | After the deadline the workflow checks consent and claims the still-pending incident |
| Offline before registration | Show **Alert not armed** and offer the phone dialler. Never silently send an old replay when connectivity returns |
| Offline after registration | Explain that the cloud timer can still fire. Retry cancellation while pending and show the confirmed outcome |
| Response after dispatch begins | Explain that the email may already have been sent. Do not claim it was recalled |

Example test email

> [KAVACH TEST] Your demo participant missed a commute check-in at 18:32 IST. Please call them to check in. This is a test. No emergency service has been contacted.

## Tech stack

| Layer | Choice | Owner |
| --- | --- | --- |
| Android client | React Native, Expo, TypeScript, Expo Sensors, Expo Location, Expo Haptics, React Native SVG for route replay | @maindevhoon |
| Civic view | Separate read-only screen in the same app, local synthetic JSON | @maindevhoon |
| Shared code | TypeScript types, Zod payload schemas, fixture clocks and Vitest | Both |
| Authentication | Amazon Cognito user pool, one pre-created test account, Amplify Auth client | @ajmani-x configures, @maindevhoon integrates |
| API and data | API Gateway HTTP API with JWT authorizer, Lambda on Node.js 22, AWS SDK v3, DynamoDB on demand | @ajmani-x |
| Escalation | AWS Step Functions Standard, Amazon SNS Standard topic with confirmed email subscription | @ajmani-x |
| Operations | AWS SAM, CloudFormation, CloudWatch metrics and redacted logs | @ajmani-x |
| Optional routing | Amazon Location Service Routes v2 via Lambda, synthetic endpoints only | Both, after core tests pass |

## AWS architecture

Target Mumbai (ap-south-1) for the core stack. Verify account permissions and regional availability before deployment. Keep routing fixtures enabled if live routing or local traffic coverage cannot be verified.

```mermaid
flowchart TD
  U[Participant] --> A[Android app]
  R[Route and motion replay] --> D[On-device detectors]
  S[Foreground phone sensors] --> D
  D --> A
  A -->|Sign in| C[Cognito]
  A -->|JWT and minimal event| G[API Gateway HTTP API]
  G --> L[Session and incident Lambda]
  L --> DB[(DynamoDB)]
  L -->|Incident ID and deadline| W[Step Functions Standard]
  W -->|Wait until deadline| P[Dispatch Lambda]
  L -->|Immediate help| P
  P -->|Conditional claim| DB
  P --> N[SNS test topic]
  N --> E[Confirmed team inbox]
  L -.->|Optional synthetic route| M[Amazon Location]
  L --> O[CloudWatch]
  P --> O
  F[Synthetic district totals] --> V[Civic screen]
```

### State, reliability and privacy

- **Identity.** Derive the owner from the validated Cognito subject. Check ownership on every read and mutation. Bind the demo account to one server-configured recipient. Disable public sign-up. Never accept a topic ARN, user ID or destination email from an incident payload.
- **Records.** Store session ID, owner, consent flags, mode, active status and current incident ID. Store incident ID, session ID, event kind, request key, state, server timestamps and expiry. Exclude raw coordinates, exact routes, accelerometer traces and contact details from events and logs.
- **Arming.** Create an incident with a stable client request ID and start a named Standard execution using the incident ID. Retry the same request after a timeout. Reconcile a partially created record before returning an armed status. An explicit workflow failure must be visible to the client.
- **Race handling.** Both immediate help and timeout use the same dispatch function. Atomically verify an active session, consent and a pending incident before changing it to SENDING. Cancellation competes for the same pending state. A losing operation returns the current state. Stop also disables new events.
- **Delivery.** Record PUBLISHED only after SNS accepts the message. This does not prove receipt. Mark definite failures FAILED and ambiguous publish outcomes UNKNOWN for review. Avoid blind retries after uncertain sends. Conditional writes prevent double claims, but end-to-end exactly-once email delivery is not guaranteed.
- **Retention.** Use test data only. Reject reads after 24 hours and configure DynamoDB TTL for eventual cleanup. Keep logs short-lived, omit tokens and message bodies, and restrict each Lambda role to its required table, workflow or topic. Delete the demo stack and test subscription after review.
- **Civic isolation.** Generate fixed district-week aggregates locally. Hide groups below ten distinct synthetic participants and suppress corresponding totals that would reveal them by subtraction. Show event counts alongside session denominators. A threshold alone does not guarantee anonymity. Any real civic pilot needs separate consent, privacy review and validation of bias and re-identification risks.

## Integration contract

Agree on these shapes before UI and backend work diverge. All endpoints require a bearer token. Use UTC ISO timestamps and render local time in the app.

| Method and path | Input | Result |
| --- | --- | --- |
| POST /sessions | mode COMMUTE or MOTION, consent, requestId | sessionId, active, recipientLabel |
| POST /sessions/{id}/incidents | kind DETOUR, POSSIBLE_FALL or MANUAL_HELP, requestId | incidentId, state, deadlineAt, serverTime |
| POST /incidents/{id}/respond | action SAFE or HELP, requestId | incidentId, state |
| GET /incidents/{id} | No body | state, deadlineAt, serverTime |
| POST /sessions/{id}/stop | requestId | active false, final incident state if present |

Use the same request ID for retries of one action. Return 400 for malformed input, 401 for missing or invalid authentication, 404 for inaccessible records and 409 for conflicting transitions with the current state for authorized users. Poll only while a check-in is unresolved. Render an explicit disconnected state on timeout.

### Proposed layout

```text
mobile/       Expo screens, device adapters, replay controls and Civic
shared/       schemas, deterministic fixtures, detectors and unit tests
api/          Lambda handlers, state transitions and integration tests
infra/        SAM template and Step Functions definition
docs/         demo instructions, architecture decisions and test results
```

## Week 1 — two-day build

**Hard stop at the end of Day 2.** Budget eight working hours per person per day, 32 person-hours total. Build one complete alert flow first. Both developers use Codex and Claude for scaffolding, test fixtures and independent review. Keep secrets and real location or health data out of prompts. Each developer reviews and runs generated code before merging.

| Time, IST | @maindevhoon · mobile and experience | @ajmani-x · backend and AWS | Integration checkpoint |
| --- | --- | --- | --- |
| Day 1, 09:00–10:00 | Initialize Expo, navigation and device run | Initialize SAM, shared schemas and deployment parameters. Start inbox confirmation | Freeze API samples, state names and fixture IDs |
| 10:00–13:00 | Build opt-in, trip controls, check-in modal and mock API adapter | Deploy Cognito, JWT API, DynamoDB and session endpoints | Android app signs in and starts a remote session |
| 14:00–16:00 | Implement route replay, corridor math, GPS quality and traffic scenarios | Implement incident creation, Standard wait, conditional cancellation and dispatch | Safe response cancels a real cloud timer |
| 16:00–18:00 | Connect real API, show timer and failure states, run detour replay | Wire SNS to the confirmed inbox, verify logs and duplicate requests | One unanswered detour produces a test email. One cancelled detour produces none |
| Day 2, 09:00–11:00 | Add motion replay, foreground sensor indicator, accessible prompts and haptics | Add manual help, stop races, ownership tests and expiry checks | Both detectors use the same API and recipient |
| 11:00–13:00 | Build Civic screen and separate demo labels from real cloud status | Test offline recovery, failed sends and concurrent requests. Prepare test metrics | Walk through all three screens on one physical Android phone |
| 14:00–16:00 | Test weak GPS, alternate route, font scaling and interrupted sessions | Verify IAM, redaction and stack reproducibility. Try optional routing only if green | Freeze features at 16:00. Record test results |
| 16:00–18:00 | Record walkthrough, capture screenshots and document mobile setup | Document deployment, teardown, configuration and known limitations | Both review the demo, merge passing work and tag the prototype |

**If time slips**, drop live routing first, then the live motion indicator and custom charts. Keep labelled replays, consent, cancellation, manual help, an authenticated cloud timer and confirmed email delivery. If email cannot be verified, mark it incomplete and show only the observed publish status.

## Acceptance tests

- [ ] Consent denied or revoked prevents new monitoring. A second account cannot read or dismiss the first account's incident.
- [ ] Normal route, one bad fix and brief deviation produce no alert. Sustained deviation triggers one prompt. Congestion grace expires. Unknown traffic stays explicitly unknown.
- [ ] Walking and immediate recovery fixtures produce no prompt. The possible-fall fixture produces a prompt. Motion works without sharing GPS.
- [ ] SAFE before the deadline produces no email after the wait. Manual help bypasses the timer. An unanswered prompt reaches the confirmed inbox.
- [ ] Repeated requests and simultaneous timeout/help attempts have one successful dispatch claim. A late cancellation reports the actual outcome.
- [ ] Network loss before and after registration displays distinct warnings. Failed publication never appears as delivered.
- [ ] Logs and stored records contain no raw sensor stream, GPS trail or bearer token. Civic data remains synthetic and small groups stay hidden.

## Demo script

1. **0:00–0:30** · Show the recipient and opt in. Replay a normal commute and a traffic-related diversion that rejoins the route.
2. **0:30–1:05** · Trigger an unexplained detour. Tap **I'm safe** and show the cancelled incident.
3. **1:05–2:00** · Replay a possible fall. Let the countdown expire while showing the AWS workflow. Open the received test email with personal details hidden.
4. **2:00–2:30** · Stop monitoring and show the synthetic Civic screen. Explain which parts ran on AWS, which used replay and what happens offline.

## Implementation references

- [Android sensor access and background restrictions](https://developer.android.com/develop/sensors-and-location/sensors/sensors_overview)
- [Amazon Location CalculateRoutes](https://docs.aws.amazon.com/location/latest/APIReference/API_CalculateRoutes.html)
- [Step Functions Wait state](https://docs.aws.amazon.com/step-functions/latest/dg/state-wait.html)
- [Amazon SNS email subscription confirmation](https://docs.aws.amazon.com/sns/latest/dg/sns-email-notifications.html)
- [DynamoDB TTL and deletion timing](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html)
