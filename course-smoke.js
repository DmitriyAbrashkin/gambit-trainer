import { chromium } from "playwright";
import { preview } from "vite";
import { Chess } from "chess.js";
import { lessons, openingTest } from "./course-data.js";
import assert from "node:assert/strict";
const server = process.env.URL
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 4175, open: false } });
const url = process.env.URL || server.resolvedUrls.local[0];
let browser = await chromium.launch({ channel: "msedge" }),
  p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
let errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message);
});
p.setDefaultTimeout(7500);
const click = (id) =>
    p
      .locator('[data-id="path:' + id + '"]')
      .first()
      .click(),
  nav = (i) => p.locator('nav [data-id="nav' + i + '"]').click(),
  wait = (t) => p.getByText(t, { exact: false }).first().waitFor();
async function square(s) {
  const r = await p.locator("cg-board").boundingBox(),
    white = (await p.locator(".orientation-white").count()) > 0;
  let x = s.charCodeAt(0) - 97,
    y = 8 - Number(s[1]);
  await p.mouse.click(
    r.x + (((white ? x : 7 - x) + 0.5) * r.width) / 8,
    r.y + (((white ? y : 7 - y) + 0.5) * r.height) / 8,
  );
}
async function solve([title, , fen, line]) {
  let g = new Chess(fen),
    side = g.turn();
  for (const san of line.split(" ")) {
    let m = g.move(san);
    if (m.color === side) {
      await square(m.from);
      await square(m.to);
      if (m.promotion) await click("promo" + m.promotion);
    } else await p.waitForTimeout(540);
  }
  await click("next");
}
try {
  await p.goto(url + "#700");
  await wait("Карта курса");
  await p.waitForTimeout(350);
  await p.screenshot({ path: "course.png", fullPage: true });
  await click("week0");
  await click("lesson0");
  await click("advance");
  await click("rewind");
  await click("try");
  await solve(lessons[0][0]);
  await nav(6);
  await click("vision");
  await p.waitForTimeout(350);
  let piece = await p
    .locator("piece:not(.king):not(.ghost)")
    .evaluateAll((els) =>
      els
        .find((e) =>
          e.classList.contains(
            document.querySelector(".orientation-white") ? "white" : "black",
          ),
        )
        .getBoundingClientRect()
        .toJSON(),
    );
  await p.mouse.click(piece.x + piece.width / 2, piece.y + piece.height / 2);
  await wait("Выбрано 1");
  await click("check");
  await click("vision");
  await wait("Кто без защиты");
  await nav(6);
  await click("entry");
  await p.fill("#rating", "543");
  await p.fill("#note", "Проверить <пешку>");
  await click("save0");
  await wait("543 / 700");
  await nav(6);
  await click("today");
  await click("give");
  await nav(6);
  await click("queue");
  await click("repeat");
  await click("help");
  await nav(6);
  await click("week2");
  for (let i = 0; i < 3; i++) {
    await click("lesson" + i);
    await click("try");
    await solve(lessons[2][i]);
  }
  await click("exam");
  for (let t of openingTest) await solve(t);
  await wait("Экзамен сдан");
  await p.reload();
  await wait("Экзамены 1/6");
  await click("guard");
  await wait("Антизевок · вкл");
  await square("e2");
  await square("e4");
  await p.waitForFunction(() =>
    document.querySelector(".moves")?.innerText.startsWith("e4 "),
  );
  await p.evaluate(() => {
    let s = JSON.parse(localStorage.gambit1);
    s.game = ["f3", "e5"];
    localStorage.gambit1 = JSON.stringify(s);
  });
  await p.reload();
  await nav(3);
  await wait("Антизевок · вкл");
  await square("g2");
  await square("g4");
  await wait("Qh4#");
  await p.locator('[data-id="change"]').click();
  assert.equal(await p.locator(".moves").innerText(), "f3 e5");
  await square("g2");
  await square("g4");
  await p.locator('[data-id="commit"]').click();
  await p.waitForFunction(() =>
    document.querySelector(".moves").innerText.startsWith("f3 e5 g4 "),
  );
  await nav(6);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: "course-mobile.png", fullPage: true });
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
  assert.deepEqual(errors, []);
  console.log("Course smoke test passed", url);
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 600));
  throw e;
} finally {
  await browser.close();
  await server?.close();
}
