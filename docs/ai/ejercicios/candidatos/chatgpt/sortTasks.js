export function sortTasks(tasks, mode) {
  const priorityOrder = {
    high: 3,
    medium: 2,
    low: 1
  };

  const collator = new Intl.Collator("es", {
    sensitivity: "base",
    ignorePunctuation: false
  });

  const comparators = {
    priority: (a, b) =>
      priorityOrder[b.priority] - priorityOrder[a.priority] ||
      b.createdAt - a.createdAt,

    date: (a, b) => b.createdAt - a.createdAt,

    alpha: (a, b) => collator.compare(a.title, b.title)
  };

  if (!Object.hasOwn(comparators, mode)) {
    throw new Error(`Modo de ordenación no válido: ${mode}`);
  }

  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }

    return comparators[mode](a, b);
  });
}
