# Kavach

Kavach is an opt-in Android safety companion that asks users to check in after a sustained route detour or a possible fall. The Ghar interface uses illustrated Bengaluru scenes, a route map and a clear countdown.

## Demo

- **SafeRoute** records a usual GPS route and follows it during a user-started session. A sustained deviation can trigger a check-in.
- **Sahara** reads phone motion sensors and looks for a possible fall.
- Android shows an ongoing notification during background monitoring. Users can acknowledge a check-in or stop monitoring.
- The route replay demonstrates traffic warnings and adjustable alert radius. Live phone GPS mode uses the saved route and does not provide live traffic.

Experimental detection can miss events or raise false alarms. Kavach is a prototype and cannot summon emergency services. Phone sensor readings stay on the device.

## Stack

The Android app uses Expo, React Native, TypeScript and a native Kotlin foreground service. The backend uses Node.js 22 and a shared check-in service. AWS SAM CLI runs the Lambda handler locally with Docker. The AWS template includes API Gateway, Cognito, DynamoDB, Step Functions and SNS for the hosted workflow.

## Run Android

From the repository root, install Node.js 22 and follow [Android build instructions](docs/android.md). The standalone build includes native monitoring and requires notification permission. GPS sessions also require precise location permission.

```sh
cd mobile
npm ci
npm run typecheck
npm run lint
npm test
```

For a signed test APK, follow the rebuild instructions in [Android build instructions](docs/android.md). Start background monitoring from the phone sensor controls.

## Run the backend demo

With Docker and AWS SAM CLI installed, run these commands in separate terminals from the repository root.

```sh
bash scripts/start-sam-demo.sh
```

```sh
node scripts/run-sam-demo.mjs
```

The local demo exercises cancellation and a 30-second timeout. It keeps state in memory and logs the test alert. See [SAM demo](docs/sam-demo.md) and [AWS deployment](docs/deployment.md) for details.

## Demo materials

- [Video edit guide](docs/demo-video-2k/Edit-guide.md)
- [Architecture and demo frames](docs/demo-video-2k/Preview.jpg)
- [Android monitoring guide](docs/android.md)

## Team

- **maindevhoon** · Android experience, Ghar interface, native monitoring integration and demo preparation
- **ajmani-x** · Backend and cloud integration
