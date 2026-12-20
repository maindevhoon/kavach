import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";
import { StartExecutionCommand, SFNClient } from "@aws-sdk/client-sfn";
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import { service } from "./service.js";
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sns = new SNSClient({ maxAttempts: 1 }),
  workflows = new SFNClient({});
const { TABLE: TableName, FLOW, TOPIC } = process.env;
const api = service({
  load: async (id) =>
    (
      await db.send(
        new GetCommand({ TableName, Key: { id }, ConsistentRead: true }),
      )
    ).Item,
  save: async (row) => {
    const first = row.version === 1;
    try {
      await db.send(
        new PutCommand({
          TableName,
          Item: row,
          ConditionExpression: first ? "attribute_not_exists(id)" : "#v = :v",
          ...(first
            ? {}
            : {
                ExpressionAttributeNames: { "#v": "version" },
                ExpressionAttributeValues: { ":v": row.version - 1 },
              }),
        }),
      );
      return true;
    } catch (err) {
      if (err.name === "ConditionalCheckFailedException") return false;
      throw err;
    }
  },
  arm: async (input) => {
    try {
      await workflows.send(
        new StartExecutionCommand({
          stateMachineArn: FLOW,
          name: input.incidentId.replace(".", "-"),
          input: JSON.stringify(input),
        }),
      );
    } catch (err) {
      if (err.name !== "ExecutionAlreadyExists") throw err;
    }
  },
  publish: async ({ kind, at, immediate }) => {
    const time = new Date(at).toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
    });
    const reason = immediate
      ? "requested a call"
      : kind === "DETOUR"
        ? "missed a commute check-in"
        : "missed a motion check-in";
    await sns.send(
      new PublishCommand({
        TopicArn: TOPIC,
        Subject: "[KAVACH TEST] Check-in",
        Message:
          "The demo participant " +
          reason +
          " at " +
          time +
          " IST. Please call to check in. Test only. No emergency service was contacted.",
      }),
    );
  },
});
export const handler = async (event) => {
  const ctx = event.requestContext;
  const claims = ctx?.authorizer?.jwt?.claims;
  return api.http(
    claims?.token_use === "id" ? claims.sub : null,
    ctx?.http?.method,
    event.rawPath,
    event.body,
  );
};
export const timer = async ({ id, incidentId }) => {
  await api.dispatch(id, incidentId);
  return { done: true };
};
