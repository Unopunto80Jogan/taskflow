export function sortTasks(tasks, mode) {
  if (!Array.isArray(tasks)) {
    throw new TypeError("tasks debe ser un array");
  }

  const modes = ["priority", "date", "alpha"];

  if (!modes.includes(mode)) {
    throw new Error(`Modo no válido: ${mode}`);
  }

  const priorityOrder = {
    high: 3,
    medium: 2,
    low: 1
  };

  const collator = new Intl.Collator("es", {
    sensitivity: "base",
    usage: "sort"
  });

  return [...tasks].sort((a, b) => {
    const completedOrder = Number(Boolean(a.completed)) -
      Number(Boolean(b.completed));

    if (completedOrder !== 0) {
      return completedOrder;
    }

    switch (mode) {
      case "priority": {
        const priorityDiff =
          priorityOrder[b.priority] - priorityOrder[a.priority];

        if (priorityDiff !== 0) {
          return priorityDiff;
        }

        return b.createdAt - a.createdAt;
      }

      case "date":
        return b.createdAt - a.createdAt;

      case "alpha":
        return collator.compare(a.title, b.title);
    }
  });
}
