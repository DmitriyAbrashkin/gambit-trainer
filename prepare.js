import fs from "node:fs";
import { Decompress } from "fzstd";
let parts = [];
new Decompress((b) => parts.push(Buffer.from(b))).push(
  fs.readFileSync("sample.zst"),
);
let groups = {};
for (let row of Buffer.concat(parts).toString().split("\n").slice(1, -1)) {
  let [id, fen, line, r, , pop, , tags] = row.split(",");
  if (+pop < 85) continue;
  let t = tags.split(" ");
  let k = [
    "mateIn1",
    "mateIn2",
    "mateIn3",
    "mateIn4",
    "mateIn5",
    "pin",
    "fork",
    "discoveredAttack",
    "pawnEndgame",
    "rookEndgame",
    "queenEndgame",
    "bishopEndgame",
    "knightEndgame",
    "hangingPiece",
  ].find((x) => t.includes(x));
  if (
    !k ||
    (k.startsWith("mate") && line.split(" ").length != 2 * Number(k.at(-1)))
  )
    continue;
  let g = (groups[k] ??= []);
  if (
    g.filter((p) => Math.floor(p[3] / 400) == Math.floor(r / 400)).length < 32
  )
    g.push([id, fen, line, +r, k]);
}
console.log(Object.entries(groups).map(([k, v]) => [k, v.length]));
let data = Object.values(groups).flat();
console.log(
  data
    .filter(
      ([id, f, l, r, k]) =>
        k == "fork" &&
        r < 1250 &&
        f.includes(" b ") &&
        f.replace(/[^a-zA-Z]/g, "").length > 24,
    )
    .slice(0, 4),
);
fs.writeFileSync("puzzles.json", JSON.stringify(data));
