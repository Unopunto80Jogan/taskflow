export function sortTasks(tasks, mode) {
  const validModes = ["priority", "date", "alpha"];

  if (!validModes.includes(mode)) {
    throw new Error(`Modo de ordenación no válido: ${mode}`);
  }

  if (!Array.isArray(tasks)) {
    throw new TypeError("tasks debe ser un array");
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
    if (a.completed !== b.completed) {
      return Number(a.completed) - Number(b.completed);
    }

    switch (mode) {
      case "priority":
        return (
          priorityOrder[b.priority] - priorityOrder[a.priority] ||
          b.createdAt - a.createdAt
        );

      case "date":
        return b.createdAt - a.createdAt;

      case "alpha":
        return collator.compare(a.title, b.title);

      default:
        return 0;
    }
  });
}
