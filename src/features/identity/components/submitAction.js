export async function submitAction(action, data) {
  const response = await fetch("/api/v1/auth/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Nexora": "1" },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error((await response.json()).error.message);
}
