export async function request(url, body) {
  const res = await fetch(
    url,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-nexora": "1" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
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
export async function loadSheet(url, id) {
  const path = url + "&id=" + id;
  const item = await request(path);
  while (item.rows.length < item.count) {
    const next = await request(path + "&page=" + item.rows.length / 50);
    if (item.version !== next.version || !next.rows.length)
      throw Error("Sheet changed. Open it again.");
    item.rows.push(...next.rows);
  }
  return item;
}
