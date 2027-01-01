import { it, expect } from "vitest";
import { excel, importFile, delimited, parseText } from "@/features/resources/exchange";
import { sheet } from "@/features/resources/schemas/sheet.schema";
it("round trips Excel cells as literal strings and guards CSV injection", async () => {
  const matrix = [
    ["Title", "URL"],
    ["=1+1", "https://example.test/"],
    ['a,b\n"q"', " @test"],
  ];
  const blob = await excel(matrix);
  expect(
    await importFile(
      new File([blob], "a.xlsx"),
      matrix[0].map((name) => ({ name })),
    ),
  ).toEqual(matrix.slice(1));
  expect(parseText(delimited(matrix))).toEqual([
    matrix[0],
    ["'=1+1", matrix[1][1]],
    [matrix[2][0], "' @test"],
  ]);
});
it("rejects oversized and malformed imports before appending", async () => {
  await expect(importFile(new File(["bad"], "invalid.xlsx"), [])).rejects.toThrow("archive");
  await expect(
    importFile(new File(["Title,URL\n" + "item,link\n".repeat(501)], "big.csv"), []),
  ).rejects.toThrow("500");
});
it("validates types, bounds and https links on writes", () => {
  const columns = ["number", "url", "date", "checkbox", "status", "dropdown"].map((type) => ({
    type,
    name: type,
    options: ["Open"],
  }));
  const valid = ["-4.5", "https://example.test", "2026-01-01", "true", "Open", "Open"];
  const check = (rows) =>
    sheet.safeParse({
      columns,
      rows,
      folderId: null,
      name: "test",
      access: "shared",
      attachments: [],
    }).success;
  expect(check([valid])).toBe(true);
  for (const [i, bad] of [
    "Infinity",
    "javascript:alert(1)",
    "2026-02-30",
    "yes",
    "Missing",
    "Missing",
  ].entries())
    expect(check([valid.with(i, bad)])).toBe(false);
  expect(check(Array(501).fill(valid))).toBe(false);
});
