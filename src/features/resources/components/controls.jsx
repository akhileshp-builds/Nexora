export const field = "min-w-0 rounded-lg border bg-card px-3 py-2 text-sm";
export function Folders({ folders }) {
  return folders.map((f) => {
    let path = f.name,
      parent = f.parentId;
    for (let i = 0; parent && i < folders.length; i++) {
      const item = folders.find((x) => x._id === parent);
      if (!item) break;
      path = item.name + " / " + path;
      parent = item.parentId;
    }
    return (
      <option key={f._id} value={f._id}>
        {path}
      </option>
    );
  });
}
