import Papa from "papaparse";
export function safe(value) {
  return /^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(value) || /^[\t\r\n]/.test(value)
    ? "'" + value
    : value;
}
export function parseText(text, delimiter = ",") {
  const parsed = Papa.parse(text, { delimiter, skipEmptyLines: true });
  if (parsed.errors.length) throw Error("Invalid delimited data.");
  return parsed.data;
}
export function delimited(matrix, delimiter = ",") {
  return Papa.unparse(
    matrix.map((row) => row.map(safe)),
    { delimiter, quotes: delimiter === "," },
  );
}
export async function excel(matrix) {
  const { default: write } = await import("write-excel-file/universal");
  return write(
    matrix.map((row) =>
      row.map((value) => ({ value, type: typeof value === "number" ? Number : String })),
    ),
  ).toBlob();
}
// Reject oversized declared ZIP entries before passing an XLSX to the browser parser.
function checkArchive(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  const invalid = () => {
    throw Error("Unsupported or oversized Excel archive.");
  };
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) invalid();
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true),
    total = 0;
  if (!count || count > 256) invalid();
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) invalid();
    total += view.getUint32(offset + 24, true);
    if (total > 8 * 1024 * 1024) invalid();
    offset +=
      46 +
      view.getUint16(offset + 28, true) +
      view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true);
  }
}
export async function importFile(file, columns) {
  if (file.size > 1024 * 1024) throw Error("Import files up to 1 MiB.");
  let data;
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/universal");
    const buffer = await file.arrayBuffer();
    checkArchive(buffer);
    data = await readSheet(buffer, { trim: false });
  } else if (/\.csv$/i.test(file.name)) data = parseText(await file.text());
  else throw Error("Choose a CSV or XLSX file.");
  if (data.length > 501) throw Error("Import up to 500 data rows.");
  const [header, ...rows] = data;
  if (
    !header ||
    header.length !== columns.length ||
    columns.some((c, i) => ![c.name, safe(c.name)].includes(header[i]))
  )
    throw Error("Match the column names and order of this sheet.");
  return rows.map((row) => {
    if (row.length > columns.length) throw Error("Too many columns.");
    return columns.map((c, i) => {
      const v = row[i];
      if (v instanceof Date) return v.toISOString().slice(0, 10);
      if (c.type === "number" && /^'-\d/.test(v)) return v.slice(1);
      return String(v ?? "");
    });
  });
}
