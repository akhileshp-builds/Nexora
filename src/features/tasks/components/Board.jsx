import {
  DndContext,
  useDroppable,
  PointerSensor,
  KeyboardSensor,
  useSensors,
  useSensor,
  closestCorners,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ArrowUp, ArrowDown } from "lucide-react";
import { statuses } from "../workflow";
import { Due } from "./TaskList";
function Tile({ task, index, count, open, move, canDrag, name }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: task._id,
    disabled: !canDrag(task),
  });
  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="rounded-lg border bg-card p-3 text-xs shadow-sm"
    >
      <div className="flex items-center gap-1 text-muted-foreground">
        {canDrag(task) && (
          <button
            {...attributes}
            {...listeners}
            aria-label={"Drag " + task.key}
            className="touch-none cursor-grab py-2"
          >
            <GripVertical size={17} />
          </button>
        )}
        {task.key} · {task.type}
        {canDrag(task) && (
          <div className="ml-auto flex">
            {[ArrowUp, ArrowDown].map((Icon, i) => (
              <button
                key={i}
                className="p-1 disabled:opacity-30"
                disabled={i ? index === count - 1 : index === 0}
                aria-label={"Move " + task.key + (i ? " down" : " up")}
                onClick={() => move(task, task.status, index + (i ? 1 : -1))}
              >
                <Icon size={15} />
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        className="my-2 block w-full text-left text-sm font-semibold wrap-anywhere hover:text-primary"
        onClick={() => open(task._id)}
      >
        {task.title}
      </button>
      <p>
        {task.priority} · {name(task.assignee)}
      </p>
      <Due task={task} />
      {task.blocked && <strong className="block text-destructive">Blocked</strong>}
    </article>
  );
}
function Column({ status, tasks, ...props }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const rows = tasks.filter((t) => t.status === status).sort((a, b) => a.position - b.position);
  return (
    <section
      ref={setNodeRef}
      aria-label={status}
      className={
        "min-h-56 min-w-56 flex-1 space-y-2 rounded-lg p-2 " +
        (isOver ? "bg-accent ring-1 ring-primary" : "bg-muted")
      }
    >
      <h3 className="p-1 text-sm font-semibold">
        {status} · {rows.length}
      </h3>
      <SortableContext items={rows.map((t) => t._id)} strategy={verticalListSortingStrategy}>
        {rows.map((t, i) => (
          <Tile key={t._id} task={t} index={i} count={rows.length} {...props} />
        ))}
      </SortableContext>
    </section>
  );
}
export default function Board(props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function drop({ active, over }) {
    if (!over || active.id === over.id) return;
    const find = (id) => props.tasks.find((t) => t._id === id);
    const target = find(over.id),
      status = target?.status || over.id;
    const column = props.tasks
      .filter((t) => t.status === status)
      .sort((a, b) => a.position - b.position);
    props.move(find(active.id), status, target ? column.indexOf(target) : undefined);
  }
  return (
    <DndContext
      id="task-board"
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragEnd={drop}
    >
      <div className="flex gap-3 overflow-x-auto p-1">
        {statuses.map((status) => (
          <Column key={status} status={status} {...props} />
        ))}
      </div>
    </DndContext>
  );
}
