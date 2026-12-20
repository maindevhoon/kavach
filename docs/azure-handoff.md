# Kavach Azure handoff for Ajmani

Kavach’s hosted check-in API is ready for Azure deployment and mobile integration. The implementation is in [azure/](../azure/) and shares the [check-in service](../api/service.js) with the local AWS SAM demo. The hosted path is Azure Functions for HTTP, Cosmos DB for session state, Durable Functions for the deadline, Microsoft Entra ID for sign-in, and Azure Communication Services Email for the test inbox. AWS SAM CLI runs the local Lambda demo independently.

**Done** — Azure HTTP handlers, delegated access-token verification, Cosmos DB conditional writes, the durable deadline, and the Azure email adapter. The REST paths and incident states match the existing app contract.

**Pending** — Provision the Azure resources, connect the mobile client to Entra and the HTTPS API, and verify the email and cancellation paths against the deployed services. The current app still uses its original Cognito adapter for cloud sign-in. Android’s native sensor mode remains a separate on-device demonstration.

## 1. Provision the Azure resources

- Create a Node.js 22 Linux Function App on Functions runtime v4 with a storage account for `AzureWebJobsStorage`. Use an isolated demo storage account or a distinct Durable task hub if sharing storage.
- Create a single-write-region Cosmos DB for NoSQL database and sessions container with partition key `/id`. Enable TTL with **On (no default)**. The API sets the remaining TTL on every write so updates preserve the original 24-hour expiry.
- Connect an Azure Email Communication Services domain to a Communication Services resource. Send only to a team-owned test inbox.
- Create two single-tenant Entra app registrations. On the API registration, request v2 access tokens (`api.requestedAccessTokenVersion = 2`) and expose the delegated scope `api://<API_APP_ID>/Kavach.Access`. Grant it to the client registration. Configure the client as a public client with the appropriate redirect URI for authorization code with PKCE. Use the Entra object IDs of the demo users in the server allowlist.

### Function App settings

| Setting | Value |
| --- | --- |
| `AzureWebJobsStorage` | Storage connection for the Functions runtime and Durable state |
| `COSMOS_CONNECTION_STRING` | Cosmos DB connection string |
| `COSMOS_DATABASE` and `COSMOS_CONTAINER` | Database and sessions container names |
| `ACS_EMAIL_CONNECTION_STRING` | Communication Services connection string |
| `ACS_EMAIL_SENDER` | Provisioned sender email address |
| `DEMO_TEST_EMAIL` | One team-owned test inbox |
| `ENTRA_TENANT_ID` | Tenant ID |
| `ENTRA_API_CLIENT_ID` | API application ID, the token audience |
| `ENTRA_DEMO_CLIENT_ID` | Client application ID, the token’s `azp` |
| `DEMO_ALLOWED_OBJECT_IDS` | Comma-separated demo user object IDs |

Use Function App settings or Key Vault references for server secrets. The HTTP trigger allows platform passthrough so the application can validate the Entra bearer token on every route. The API requires the expected tenant, audience, client, scope, and a user on the allowlist.

## 2. Deploy and share the endpoint

From the repo root with Azure CLI authenticated and Azure Functions Core Tools v4 installed, stage the Function App with the shared service file.

```sh
STAGE="$(bash scripts/stage-azure.sh)"
cd "$STAGE"
npm ci
func azure functionapp publish YOUR_FUNCTION_APP_NAME
```

Set the client’s API base URL to `https://YOUR_FUNCTION_APP_NAME.azurewebsites.net/api`. Use the real URL shown by Azure if the hostname differs. For Expo Web, allow only the chosen development and demo origins in Function App CORS settings.

## 3. Link the mobile app

Work in [mobile/src/api.ts](../mobile/src/api.ts) and the sign-in UI. Add the Azure HTTPS endpoint and an Entra authorization-code flow with PKCE for the Expo client. Request `api://<API_APP_ID>/Kavach.Access` and send the access token with `Authorization: Bearer <token>`. Keep the URL, tenant ID and application IDs in public build configuration. Keep all server secrets in Azure.

The mobile calls stay the same:

- `POST /sessions` with consent and a unique request ID.
- `POST /sessions/{id}/incidents` to raise a detour or fall check-in.
- `POST /incidents/{id}/respond` with `SAFE` or `HELP`.
- `GET /incidents/{id}` to check status and `POST /sessions/{id}/stop` to end the session.

The API can take longer than the app’s current five-second request timeout when sending an immediate email. If the response is uncertain, look up the incident or retry with the same request ID. Verify that the app handles a pending send without creating another incident. Leave native phone sensor check-ins local for this demo and use the replay to demonstrate the Azure path.

## 4. Verify before recording

- Anonymous and out-of-scope tokens receive HTTP 401. A second allowed user receives 404 when looking up another user’s incident.
- Start a synthetic detour, tap **I’m safe** within 30 seconds, and check for `CANCELLED` and zero email after the deadline.
- Leave another detour unanswered. Confirm a completed Durable run, `PUBLISHED` in the API, and one actual email in the team inbox. `PUBLISHED` means the email service completed submission. Inbox receipt is a separate check.
- Repeat an incident creation with the same request ID. Confirm the incident ID stays the same and only one notification is submitted.
- Verify **Get help**, end-trip cancellation, and a failure path. Investigate `UNKNOWN` or a stuck `SENDING` incident before attempting a resend.
- Record the working Azure endpoint and the two outcomes. Record the [local SAM demo](sam-demo.md) to show where SAM CLI and Lambda run. Keep logs, tokens, and test inbox details out of the recording.

The Cosmos tests and shared service tests run locally. The deployed Azure workflow, receipt, and mobile integration require verification in the team’s Azure subscription.
