export async function request(url, body, signal) {
  const res = await fetch(
    url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-nexora": "1" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store", signal },
  );
  const result = await res.json();
  if (!res.ok)
    throw Error(
      res.status === 409
        ? "Conflict. Copy your draft before reloading the latest version."
        : result.error.message,
    );
  return result.data;
}
export async function loadSheet(url, id, signal) {
  const path = url + "&id=" + id;
  const item = await request(path, null, signal);
  while (item.rows.length < item.count) {
    const next = await request(path + "&page=" + item.rows.length / 50, null, signal);
    if (item.version !== next.version || !next.rows.length)
      throw Error("Sheet changed. Open it again.");
    item.rows.push(...next.rows);
  }
  return item;
}
