# Deploy the Kavach web demo to Azure

This hosts the current simulated commute app. Alerts and sessions remain local
to each browser tab; this does not create a backend or send real messages.

## Deployed instance

- URL: https://black-sky-048588600.6.azurestaticapps.net
- App: `kavach-demo`
- Resource group: `kavach-demo-rg`
- Region: East Asia
- Hosting plan: Free

To update this instance from `mobile`, use Node 22 and run:

```sh
npm run deploy:azure -- --app-name kavach-demo --resource-group kavach-demo-rg
```

The local ignored `.env` contains the selected subscription and directory IDs.
Keep that file out of Git. Authenticate with the same Azure student account when
prompted, or provide the deployment token through the environment as below.

## Build

Use Node 22.23 or newer in the 22.x line.

```sh
cd mobile
npm ci
npm test
npm run typecheck
npm run lint
npm run build:web
```

The deployable website is in `mobile/dist`. Expo copies the Azure routing
configuration from `mobile/public/staticwebapp.config.json` into that folder.

## Publish

1. Sign in at https://portal.azure.com. An active Azure subscription is required.
2. Search for **Static Web Apps**, select **Create**, and select your subscription.
3. Create a resource group named `kavach-demo-rg`. Name the app `kavach-demo`.
4. Choose the **Free** hosting plan and **Other** as the deployment source. If
   prompted for a region, choose one offered by the portal.
5. Select **Review + create**, then **Create**. When deployment finishes, open
   the resource and choose **Manage deployment token**.
6. In a local terminal, run the following from `mobile`. Paste the token only
   at the hidden prompt. Do not put it in chat, source files or Git.

```sh
read -rs 'SWA_CLI_DEPLOYMENT_TOKEN?Azure deployment token: '
echo
export SWA_CLI_DEPLOYMENT_TOKEN
npm run deploy:azure
unset SWA_CLI_DEPLOYMENT_TOKEN
```

The hidden prompt above uses the default macOS zsh shell. Alternatively, without
a deployment token, run `npm run deploy:azure` and follow the Azure sign-in and
resource-selection prompts.

Open the URL shown by the deploy command or the URL on the Azure resource's
Overview page. Verify that the scenario picker loads, a detour opens the check-in,
and **I'm safe** dismisses it. Confirm that reloading the URL loads the app.

To update the site, repeat `npm run deploy:azure` with the same resource/token.
Delete the demo resource group when the site is no longer needed, provided it
contains only this demo's resources.

## Student subscription setup

Student subscriptions can restrict deployment regions. This subscription allows
East Asia, which also supports Static Web Apps. Use **East Asia** for this demo.
For a new app created through the SWA CLI, set `AZURE_REGION_LOCATION=eastasia`
before running the deployment command so it does not default to West US 2.

If Azure reports that `Microsoft.Web` is not registered, open **Subscriptions**,
select your subscription, open **Resource providers**, select **Microsoft.Web**,
and choose **Register**. Wait for registration before retrying deployment.

If Azure reports a wrong token issuer, sign in to the directory associated with
the subscription. The CLI accepts `--tenant-id` and `--subscription-id` to select
it explicitly; these IDs are not deployment tokens.

References: [Expo web export](https://docs.expo.dev/guides/publishing-websites/),
[Azure CLI deployment](https://learn.microsoft.com/en-us/azure/static-web-apps/static-web-apps-cli-deploy).
