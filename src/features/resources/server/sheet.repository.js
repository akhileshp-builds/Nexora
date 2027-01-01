import "server-only";
import { SheetRow } from "./sheet.model.js";
export async function rowsFor(scope, session, page) {
  const query = SheetRow.find(scope)
    .select("values -_id")
    .session(session)
    .sort({ position: 1 })
    .lean();
  if (page !== undefined) query.skip(page * 50).limit(50);
  return (await query).map((row) => row.values);
}
export async function storeRows(scope, rows, session) {
  const before = await rowsFor(scope, session);
  const writes = rows.flatMap((values, position) =>
    JSON.stringify(before[position]) === JSON.stringify(values)
      ? []
      : [
          {
            updateOne: {
              filter: { ...scope, position },
              update: { $set: { values } },
              upsert: true,
            },
          },
        ],
  );
  if (before.length > rows.length)
    writes.push({ deleteMany: { filter: { ...scope, position: { $gte: rows.length } } } });
  if (writes.length) await SheetRow.bulkWrite(writes, { session });
  return writes.length;
}
