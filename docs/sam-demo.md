# Run Kavach locally with AWS SAM

The demo uses AWS SAM CLI and Docker to serve HTTP requests and run Kavach’s check-in logic in a Node.js 22 Lambda container. The template targets ARM64. The server listens on 127.0.0.1 and uses one warm Lambda container to keep the demo sessions in memory.

With Docker running and SAM CLI on PATH, start the API from the repository root.

```sh
bash scripts/start-sam-demo.sh
```

In a second terminal at the repository root, run the demo with Node.js 22 or later.

```sh
node scripts/run-sam-demo.mjs
```

The script opens a synthetic commute, cancels one detour with “I’m safe,” then leaves another unanswered for 30 seconds. The SAM terminal logs the simulated notification. It sends no email.

The local template uses a fixed demo identity and in-memory substitutes for DynamoDB, Step Functions, and SNS. Restarting the server clears the demo state. The existing Android build and Sensor Lab have their own local modes. Use the terminal script to demonstrate the API.

Press Ctrl+C in the SAM terminal to stop. Use the separate [deployment guide](deployment.md) for the cloud stack.
