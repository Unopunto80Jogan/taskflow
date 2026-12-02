export function createHistory(initial, options = {}) {
    let limit = options.limit || 50;

    if (limit < 1 || !Number.isInteger(limit)) {
        throw new RangeError("El limite tiene que ser un entero mayor que 0");
    }

    let history = [initial];
    let position = 0;

    function current() {
        return history[position];
    }

    function push(state) {
        if (state === current()) {
            return;
        }

        // Borramos los estados que se habian deshecho
        history = history.slice(0, position + 1);

        history.push(state);
        position++;

        // Si hay demasiados estados quitamos el primero
        if (history.length > limit + 1) {
            history.shift();
            position--;
        }
    }

    function undo() {
        if (position > 0) {
            position--;
        }

        return current();
    }

    function redo() {
        if (position < history.length - 1) {
            position++;
        }

        return current();
    }

    function canUndo() {
        return position > 0;
    }

    function canRedo() {
        return position < history.length - 1;
    }

    return {
        current,
        push,
        undo,
        redo,
        canUndo,
        canRedo
    };
}
