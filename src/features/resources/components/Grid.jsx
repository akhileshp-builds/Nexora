import { useState, useMemo } from "react";
import { createTable, getCoreRowModel, getSortedRowModel } from "@tanstack/table-core";
import { Button } from "@/components/ui/Button";
import { parseText, delimited } from "../exchange";
import { Favorite, ResourceLink } from "@/features/discovery/components/Library";
import { field } from "./controls";
const size = 25;
export default function Grid({ sheetId, draft, update, editable, notify }) {
  const { rows, columns } = draft;
  const [search, setSearch] = useState(""),
    [filter, setFilter] = useState(""),
    [sorting, sort] = useState([]),
    [page, go] = useState(0);
  const ordered = useMemo(() => {
    const needle = search.toLowerCase();
    const match = (value) => value.toLowerCase().includes(needle);
    const indexed = rows.map((cells, index) => ({ cells, index }));
    const data = !needle
      ? indexed
      : indexed.filter(({ cells }) =>
          filter && columns[filter] ? match(cells[filter]) : cells.some(match),
        );
    if (!sorting.length) return data;
    const table = createTable({
      data,
      columns: columns.map((c, i) => ({
        id: String(i),
        accessorFn: (r) => (c.type === "number" ? Number(r.cells[i]) : r.cells[i]),
        sortingFn: c.type === "number" ? "basic" : "alphanumeric",
      })),
      state: { sorting, columnPinning: { left: [], right: [] } },
      getCoreRowModel: getCoreRowModel(),
      getSortedRowModel: getSortedRowModel(),
      onStateChange: () => {},
      renderFallbackValue: null,
    });
    return table.getRowModel().rows.map((r) => r.original);
  }, [rows, columns, search, filter, sorting]);
  const pages = Math.max(1, Math.ceil(ordered.length / size)),
    current = Math.min(page, pages - 1);
  const blank = () => columns.map(() => "");
  function patch(i, j, value) {
    const next = rows.slice();
    next[i] = [...next[i]];
    next[i][j] = value;
    update({ rows: next });
  }
  function paste(e, index, col) {
    const raw = e.clipboardData.getData("text/plain");
    if (!editable || !/[\t\n]/.test(raw)) return;
    e.preventDefault();
    try {
      if (raw.length > 204800) throw Error("Paste up to 200 KiB.");
      const matrix = parseText(raw, "\t");
      if (search || sorting.length)
        throw Error("Clear filters and sorting before pasting a range.");
      if (index + matrix.length > 500 || matrix.some((r) => r.length + col > columns.length))
        throw Error("Range exceeds the sheet. Add columns or use fewer rows.");
      const next = rows.slice();
      matrix.forEach((line, k) => {
        const row = [...(next[index + k] ?? blank())];
        row.splice(col, line.length, ...line);
        next[index + k] = row;
      });
      update({ rows: next });
    } catch (error) {
      notify(error.message);
    }
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter column"
          className={field}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            go(0);
          }}
        >
          <option value="">All columns</option>
          {columns.map((c, i) => (
            <option key={i} value={i}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          aria-label="Search rows"
          placeholder="Search rows"
          className={field}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            go(0);
          }}
        />
        <button
          onClick={() => {
            sort([]);
            setSearch("");
            setFilter("");
            go(0);
          }}
        >
          Clear view
        </button>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                delimited(
                  ordered.map((r) => r.cells),
                  "\t",
                ),
              );
              notify("Rows copied.");
            } catch {
              notify("Clipboard unavailable.");
            }
          }}
        >
          Copy rows
        </Button>
        {editable && (
          <Button
            disabled={rows.length >= 500}
            onClick={() => {
              sort([]);
              setSearch("");
              go(Math.floor(rows.length / size));
              update({ rows: [...rows, blank()] });
            }}
          >
            Add row
          </Button>
        )}
      </div>
      <div className="max-h-[58vh] overflow-auto rounded-[10px] border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-muted">
            <tr>
              <th className="p-2">#</th>
              {columns.map((c, j) => (
                <th key={j} className="min-w-48 border-l p-2">
                  <button
                    onClick={() =>
                      sort([
                        { id: String(j), desc: sorting[0]?.id === String(j) && !sorting[0].desc },
                      ])
                    }
                  >
                    {c.name}
                    {sorting[0]?.id === String(j) ? (sorting[0].desc ? " ↓" : " ↑") : " ↕"}
                  </button>
                </th>
              ))}
              {editable && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {ordered.slice(current * size, (current + 1) * size).map(({ cells, index: i }) => (
              <tr key={i} className="border-t">
                <th className="px-2">{i + 1}</th>
                {cells.map((value, j) => {
                  const c = columns[j];
                  const props = {
                    "aria-label": c.name + " row " + (i + 1),
                    disabled: !editable,
                    className:
                      "w-full min-w-0 bg-transparent p-2 focus:bg-accent focus:outline-2 focus:outline-primary",
                    onPaste: (e) => paste(e, i, j),
                    onChange: (e) => patch(i, j, e.target.value),
                  };
                  return (
                    <td key={j} className="border-l">
                      <div className="flex items-center">
                        {c.type === "checkbox" ? (
                          <input
                            {...props}
                            type="checkbox"
                            checked={value === "true"}
                            onChange={(e) => patch(i, j, String(e.target.checked))}
                          />
                        ) : ["status", "dropdown"].includes(c.type) ? (
                          <select {...props} value={value}>
                            <option value="">—</option>
                            {c.options.map((o, k) => (
                              <option key={k}>{o}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            {...props}
                            type={c.type === "date" ? "date" : c.type === "url" ? "url" : "text"}
                            inputMode={c.type === "number" ? "decimal" : undefined}
                            value={value}
                          />
                        )}
                        {c.type === "url" &&
                          /^https:\/\//i.test(value) &&
                          (sheetId ? (
                            <>
                              <ResourceLink
                                id={sheetId}
                                link={value}
                                className="px-2 text-primary underline"
                              >
                                Open
                              </ResourceLink>
                              <Favorite kind="resource" id={sheetId} link={value} />
                            </>
                          ) : (
                            <a href={value} target="_blank" rel="noreferrer">
                              Open
                            </a>
                          ))}
                      </div>
                    </td>
                  );
                })}
                {editable && (
                  <td className="whitespace-nowrap px-2">
                    <button
                      disabled={!i || !!search || !!sorting.length}
                      onClick={() => {
                        const next = rows.slice();
                        next.splice(i - 1, 0, next.splice(i, 1)[0]);
                        update({ rows: next });
                      }}
                    >
                      Move up
                    </button>{" "}
                    <button
                      className="ml-3"
                      onClick={() => {
                        if (confirm("Remove this row?"))
                          update({ rows: rows.filter((_, k) => k !== i) });
                      }}
                    >
                      Remove
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!ordered.length && <p className="p-5 text-muted-foreground">No rows to display</p>}
      </div>
      <div className="flex items-center justify-end gap-3">
        <span>
          {ordered.length} rows · Page {current + 1} of {pages}
        </span>
        <Button variant="outline" disabled={!current} onClick={() => go(current - 1)}>
          Previous
        </Button>
        <Button variant="outline" disabled={current + 1 >= pages} onClick={() => go(current + 1)}>
          Next
        </Button>
      </div>
    </>
  );
}
