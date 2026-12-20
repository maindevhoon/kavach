# Original AWS cloud deployment

The hosted Kavach demo now targets Azure. See the [Azure handoff](azure-handoff.md) for that deployment and the [SAM demo guide](sam-demo.md) for the local Lambda path. The steps below document the original AWS cloud implementation.

This stack is for a supervised demonstration with one team-owned inbox. It can incur AWS charges. Do not connect emergency services, real participants, or a third party's inbox. The app always uses fictional trips and motion. AWS mode can send actual test email.

## Package and deploy

Use Node 22, AWS SAM CLI, AWS CLI and an authenticated development account. Run from the repository root.

```sh
aws sts get-caller-identity
sam validate --lint --region ap-south-1 -t infra/template.yaml
sam build -t infra/template.yaml
sam deploy --guided --stack-name kavach-demo --region ap-south-1
```

Supply TestEmail only at deployment. Check the IAM changes and the AWS account before accepting the change set. The stack creates an admin-only Cognito pool and public app client, a JWT-protected HTTP API, two Lambda functions, a DynamoDB table, a Standard workflow, three-day Lambda logs and one SNS topic. The topic's email subscription requires inbox confirmation. Verify subscription status before testing.

Create one demo user in the new pool with a permanent password. For example, in a local Bash session, use the UserPool output in place of POOL_ID. Avoid storing secrets in files, shell history or shared terminals.

```bash
aws cognito-idp admin-create-user --region ap-south-1 --user-pool-id POOL_ID --username demo --message-action SUPPRESS
read -rs -p "Demo password: " DEMO_PASSWORD
aws cognito-idp admin-set-user-password --region ap-south-1 --user-pool-id POOL_ID --username demo --password "$DEMO_PASSWORD" --permanent
unset DEMO_PASSWORD
```

Start a fresh Expo server using the stack's Endpoint and AppClient outputs. No client secret or IAM credentials belong in the app.

```sh
cd mobile
EXPO_PUBLIC_API_URL=https://API_ID.execute-api.ap-south-1.amazonaws.com EXPO_PUBLIC_CLIENT_ID=APP_CLIENT_ID npm start -- --port 8082
```

Use the exact default API Gateway endpoint without a stage. The browser origin allowed by the template is http://localhost:8082. The Android app uses the same HTTPS endpoint. Sign in with the demo username and password. The client uses Cognito InitiateAuth, keeps the ID token in memory and requires a reload to sign in again after expiration. End the session before reloading. There is no saved incident recovery after restart.

## Verify in AWS

1. Check that anonymous requests receive 401. Test another pool user against a known session and expect 404. Every admin-created user can trigger test alerts to the same team inbox, so restrict membership.
2. Run a detour and tap **I'm safe** before the deadline. Confirm CANCELLED in DynamoDB, a completed workflow with no send, and no email after the deadline.
3. Replay a possible fall and let it expire. Confirm the workflow wakes after 30 seconds plus a one-second guard for timestamp precision. Compare the one dispatch claim and SNS publication with the actual inbox. SNS acceptance cannot confirm delivery.
4. Test **Get help** and a late cancellation. A failed workflow start must show FAILED. An uncertain publication must show UNKNOWN. Inspect CloudWatch Lambda errors and Step Functions failed execution metrics. A crash during dispatch can leave SENDING. Inspect that event manually before considering a resend.
5. Verify logs contain no raw samples, GPS coordinates, passwords, tokens or email bodies. DynamoDB access expires after 24 hours. Physical TTL deletion is asynchronous. Step Functions history has its own retention and includes opaque IDs and the deadline.
6. On Android, check the foreground indicator, vibration and chime under actual device permissions. Background the app and check for interruption on return. Use synthetic motion only. Do not intentionally fall or drop a phone.

## Cleanup

End active sessions, wait for outstanding timers, stop Metro, and delete the disposable stack once testing is complete.

```sh
sam delete --stack-name kavach-demo --region ap-south-1
```

Check CloudFormation deletion status, SNS subscriptions and deployment artifacts. Restart Expo without the public environment variables to return to the in-memory demo.
