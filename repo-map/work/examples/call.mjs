import { client } from "./client.mjs";

const [actor, action, json = "{}"] = process.argv.slice(2);
if (!["worker", "peer", "reviewer"].includes(actor) || !action)
  throw Error("Usage: node examples/call.mjs reviewer projects '{}'");
const api = client();
try {
  const reply = await api.call(actor, action, JSON.parse(json));
  console.log(JSON.stringify(reply, null, 2));
  if (reply.error) process.exitCode = 1;
} finally { await api.close(); }
