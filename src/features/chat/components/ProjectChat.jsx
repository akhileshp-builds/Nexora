"use client";
import { useState, useEffect } from "react";
import Thread from "./Thread";
import { useChat } from "./ChatProvider";
export default function ProjectChat({ projectId }) {
  const { contacts, post, load } = useChat();
  const room = contacts.find((r) => r.projectId === projectId);
  const [error, report] = useState("");
  const exists = !!room;
  useEffect(() => {
    if (!exists)
      post({ action: "project", projectId })
        .then(load)
        .catch(() => report("Project chat requires an active project assignment."));
  }, [projectId, exists, post, load]);
  return room ? (
    <Thread key={room.id} row={room} />
  ) : (
    <p role="status">{error || "Opening project chat…"}</p>
  );
}
