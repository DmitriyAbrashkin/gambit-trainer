import db from "./puzzles.json" with { type: "json" };
import { lessons, themes } from "./data.js";
import { Chess } from "chess.js";
import assert from "node:assert/strict";
for (const [id, fen, line, r, k] of db) {
  const c = new Chess(fen);
  for (const m of line.split(" ")) c.move(m);
  if (k.startsWith("mate"))
    assert(
      c.isCheckmate() && line.split(" ").length == 2 * Number(k.at(-1)),
      id,
    );
}
for (const k in themes) assert(db.some((p) => p[4] == k));
for (const [, line] of Object.values(lessons)) {
  const c = new Chess();
  line.split(" ").forEach((m) => c.move(m));
}
console.log(
  db.length,
  "puzzles and",
  Object.keys(lessons).length,
  "openings verified",
);
