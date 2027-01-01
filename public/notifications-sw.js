self.addEventListener("push", (event) => {
  const { workspaceId, id } = event.data.json();
  event.waitUntil(
    self.registration.showNotification("Nexora", {
      body: "New workspace notification",
      tag: id,
      data: workspaceId,
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const workspace = event.notification.data;
  if (/^[a-f0-9]{24}$/.test(workspace))
    event.waitUntil(self.clients.openWindow("/workspace/" + workspace + "?view=notifications"));
});
