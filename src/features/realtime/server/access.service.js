import "server-only";
import { prepare } from "../../workspaces/server/models/workspace.model.js";
import { membership, visibleProjects } from "../../projects/server/project.service.js";
import { ConversationGrant } from "./outbox.model.js";
import { channelName } from "../contracts.js";
export async function tokenParams(workspaceId, userId) {
  await prepare();
  const actor = await membership(workspaceId, userId);
  const projects = await visibleProjects(workspaceId, actor);
  const conversations = await ConversationGrant.distinct("conversationId", {
    workspaceId,
    userId,
    generation: actor.generation,
    active: true,
  });
  const capability = {};
  function allow(kind, id) {
    capability[channelName({ workspaceId, kind, id: String(id) })] = ["subscribe"];
  }
  allow("workspace", workspaceId);
  allow("user", userId);
  for (const p of projects) allow("project", p._id);
  for (const id of conversations) allow("conversation", id);
  return { clientId: userId, ttl: 120000, capability };
}
