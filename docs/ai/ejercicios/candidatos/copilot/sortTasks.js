const priorityRank = {
  high: 0,
  medium: 1,
  low: 2,
};

const spanishCollator = new Intl.Collator("es", {
  sensitivity: "base",
});

export function sortTasks(tasks, mode) {
  if (!["priority", "date", "alpha"].includes(mode)) {
    throw new Error(`Modo de ordenación desconocido: ${mode}`);
  }

  const compareByMode = (a, b) => {
    if (mode === "priority") {
      const priorityDifference =
        priorityRank[a.priority] - priorityRank[b.priority];
      if (priorityDifference !== 0) return priorityDifference;
      return b.createdAt - a.createdAt;
    }

    if (mode === "date") {
      return b.createdAt - a.createdAt;
    }

    return spanishCollator.compare(a.title, b.title);
  };

  return tasks
    .map((task, index) => ({ task, index }))
    .sort((a, b) => {
      const completionDifference =
        Number(a.task.completed) - Number(b.task.completed);
      if (completionDifference !== 0) return completionDifference;

      const modeDifference = compareByMode(a.task, b.task);
      return modeDifference || a.index - b.index;
    })
    .map(({ task }) => task);
}
