// Capa de enrutamiento: la capa "tonta". Solo mapea una URL y un verbo HTTP hacia el controlador adecuado.
import { Router } from "express";
import { methodNotAllowed } from "../middlewares/method-not-allowed.js";

/**
 * @param {ReturnType<typeof import("../controllers/task.controller.js").createTaskController>} controller
 */
export function createTaskRouter(controller) {
  const router = Router();

  router
    .route("/")
    .get(controller.list)
    .post(controller.create)
    .delete(controller.removeCompleted)
    .all(methodNotAllowed(["GET", "POST", "DELETE"]));

  router
    .route("/:id")
    .get(controller.getOne)
    .put(controller.replace)
    .patch(controller.update)
    .delete(controller.remove)
    .all(methodNotAllowed(["GET", "PUT", "PATCH", "DELETE"]));

  router.route("/:id/timer/start").post(controller.startTimer).all(methodNotAllowed(["POST"]));
  router.route("/:id/timer/stop").post(controller.stopTimer).all(methodNotAllowed(["POST"]));

  return router;
}
