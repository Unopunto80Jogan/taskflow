/**
 * 405 Method Not Allowed con la cabecera `Allow` obligatoria según RFC 9110. Se coloca al FINAL de cada ruta
 * (`router.route(...).all(...)`): solo se alcanza si ningún verbo anterior atendió la petición.
 * @param {readonly string[]} allowed Verbos que sí admite la ruta.
 * @returns {import("express").RequestHandler}
 */
export function methodNotAllowed(allowed) {
  return (req, res) => {
    // OPTIONS lo gestiona CORS antes de llegar aquí; si llega, se informa de los verbos admitidos.
    if (req.method === "OPTIONS") return res.set("Allow", allowed.join(", ")).status(204).end();
    return res
      .set("Allow", allowed.join(", "))
      .status(405)
      .json({ error: { code: "METHOD_NOT_ALLOWED", message: `El método ${req.method} no está permitido en esta ruta.` } });
  };
}
