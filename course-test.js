import {
  lessons,
  openingTest,
  visionTargets,
  schedule,
} from "./course-data.js";
import { Chess } from "chess.js";
import assert from "node:assert/strict";
for (const [title, , fen, line] of [...lessons.flat(), ...openingTest]) {
  const g = new Chess(fen);
  assert(
    !g.isAttacked(
      g.findPiece({ color: g.turn() === "w" ? "b" : "w", type: "k" })[0],
      g.turn(),
    ),
    title,
  );
  for (let m of line.split(" ")) {
    assert(!g.isGameOver(), title);
    const move = g.move(m);
    assert(move.san === m, title + " " + move.san);
  }
}
let q = {},
  now = 0,
  date = (i = 0) => now + i;
schedule(q, "x", false, date);
assert.equal(q.x.due, 1);
for (let d of [1, 4, 11]) {
  assert.equal(q.x.due, d);
  now = d;
  schedule(q, "x", true, date);
}
assert(!q.x);
const g = new Chess(lessons[0][1][2]);
assert.deepEqual(visionTargets(g, 0), ["d4"]);
assert.deepEqual(visionTargets(g, 1), ["d4"]);
console.log("Verified course, vision and spaced repetition");
