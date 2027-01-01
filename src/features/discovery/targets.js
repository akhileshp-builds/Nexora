export const keyOf = ({ kind, id, link }) => kind + ":" + id + ":" + (link || "");
export function destination(item) {
  const project = item.projectId ? "?view=projects&q=" + item.projectId : "?view=resources";
  switch (item.kind) {
    case "project":
      return "?view=projects&q=" + item.id;
    case "task":
      return project + "&task=" + item.id;
    case "folder":
      return project + "&folder=" + item.id;
    case "sheet":
      return project + "&sheet=" + item.id;
    case "resource":
      return item.link;
    case "member":
      return "?view=team&q=" + item.id;
    case "conversation":
      return "?view=messages&q=" + item.id;
    case "news":
      return "?view=notifications#news-" + item.id;
  }
}
