// Lógica de tareas: clasificar por fecha límite, ordenar y textos de fecha.
// Las fechas son cadenas AAAA-MM-DD en hora local ('' = sin fecha).

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (base, n) => {
  const [y, m, d] = base.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
};
const toDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

// 'overdue' (vencida) | 'today' | 'upcoming' | 'none' (sin fecha). Las hechas no vencen.
export function dueBucket(task, today) {
  if (!task.due) return 'none';
  if (task.due < today) return task.done ? 'upcoming' : 'overdue';
  if (task.due === today) return 'today';
  return 'upcoming';
}

// Importantes primero, después por fecha (las sin fecha al final), después por creación.
export function sortTasks(a, b) {
  if (a.important !== b.important) return a.important ? -1 : 1;
  if (a.due !== b.due) {
    if (!a.due) return 1;
    if (!b.due) return -1;
    return a.due < b.due ? -1 : 1;
  }
  return (a.createdAt || 0) - (b.createdAt || 0);
}

// Texto corto de la fecha límite: "Hoy", "Mañana", "Venció ayer", "vie 5 dic", "Venció el 1 dic".
export function dueText(due, today, done = false) {
  if (!due) return '';
  if (due === today) return 'Hoy';
  if (due === addDays(today, 1)) return 'Mañana';
  const d = toDate(due);
  const sameYear = d.getFullYear() === toDate(today).getFullYear();
  const short = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) }).format(d);
  if (due < today && !done) return due === addDays(today, -1) ? 'Venció ayer' : `Venció el ${short}`;
  if (due < addDays(today, 7) && due > today) {
    return new Intl.DateTimeFormat('es', { weekday: 'long' }).format(d).replace(/^./, (c) => c.toUpperCase());
  }
  return short;
}

// Resumen para widgets: pendientes, hechas, vencidas y asignadas a mí.
export function taskStats(tasks, myUid, today) {
  const pending = tasks.filter((t) => !t.done);
  return {
    total: tasks.length,
    done: tasks.length - pending.length,
    pending: pending.length,
    overdue: pending.filter((t) => dueBucket(t, today) === 'overdue').length,
    dueToday: pending.filter((t) => dueBucket(t, today) === 'today').length,
    mine: pending.filter((t) => t.assignee === myUid).length,
  };
}
