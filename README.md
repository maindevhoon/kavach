# Kavach

**An opt-in Android safety companion for everyday journeys.**

Kavach gives commuters and older adults a simple way to check in after a sustained route deviation or a possible fall. The Android app uses GPS and motion sensors, with a user-started foreground service that keeps an ongoing notification visible during monitoring.

## Features

- **SafeRoute** records a usual walking route and prompts a check-in when the user stays away from it. The route replay also demonstrates traffic warnings and an adjustable alert radius.
- **Sahara** uses motion readings to identify patterns consistent with a possible fall.
- **Safety check-in** gives the user 30 seconds to acknowledge with “I’m safe.” Users can stop monitoring at any time.
- **Ghar** brings illustrated Bengaluru streets, a route map and clear safety controls to the Android interface.

Sensor readings stay on the device. Detection is experimental and can miss events or produce false alarms. Kavach cannot summon emergency services.

## Architecture

The Android app uses React Native, Expo and TypeScript. A native Kotlin foreground service handles background monitoring.

The Node.js 22 backend models sessions, incidents, responses and alert outcomes. The AWS SAM template defines the following cloud resources.

| AWS service | Role |
| --- | --- |
| Amazon Cognito | User authentication |
| Amazon API Gateway | HTTP API |
| AWS Lambda | Session and incident logic |
| Amazon DynamoDB | Session and incident state |
| AWS Step Functions | Check-in deadline workflow |
| Amazon SNS | Test email notifications |
| Amazon CloudWatch | Lambda logs |
| AWS CloudFormation | Infrastructure provisioning through SAM |

The SAM demonstration runs the Lambda handler with local substitutes for state, timing and notification delivery. It demonstrates cancellation and timeout outcomes. The cloud template defines the managed resources for deployment.

## Web showcase

The web build opens with the scroll-controlled cab scenes and includes four interactive replays. The replays use example data and require no sensor permissions.

From `mobile/`, run `npm ci`, `npm run build:web`, and `npx expo serve --port 8082`. For a hosted download, set `EXPO_PUBLIC_APK_URL` to the signed APK's reachable download URL before building. You can also place the APK at `mobile/public/Kavach-Ghar.apk` to serve it with the web build. The public site’s download button and QR code both use the [signed Android demo release](https://github.com/maindevhoon/kavach/releases/tag/android-demo-v1). Use `npm run test:showcase` to test the web experience against the running preview.

## Run the Android app

Use Node.js 22 and an Android development environment. Install dependencies from the repository root.

```sh
cd mobile
npm ci
npm run typecheck
npm run lint
npm test
```

Follow the [Android build and monitoring guide](docs/android.md) to build a standalone APK and test background sessions. Native monitoring requires an Android build containing the Kavach module.

## Run the AWS SAM demo

With Docker, AWS SAM CLI and Node.js 22 installed, run these commands in separate terminals from the repository root.

```sh
bash scripts/start-sam-demo.sh
```

```sh
node scripts/run-sam-demo.mjs
```

The script exercises an acknowledged check-in and an unanswered check-in. See the [SAM demo guide](docs/sam-demo.md) and [AWS deployment guide](docs/deployment.md) for details.

## Project structure

```text
mobile/       Android app and native monitoring module
api/          Session and incident service
infra/        AWS SAM templates
scripts/      SAM demo and build utilities
docs/         Android, SAM and deployment guides
```
