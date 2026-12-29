import { chromium } from "playwright";
import assert from "node:assert/strict";
let browser = await chromium.launch({ channel: "msedge" }),
  p = await browser.newPage({ viewport: { width: 1280, height: 840 } });
try {
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() == "error") console.log(m.text());
  });
  p.setDefaultTimeout(5000);
  await p.goto(process.env.URL || "http://127.0.0.1:5173/");
  let click = (id) =>
      p
        .locator('[data-id="' + id + '"]')
        .first()
        .click(),
    wait = (t) => p.getByText(t, { exact: false }).first().waitFor();
  await wait("Найдите лучший ход");
  await p.waitForTimeout(600);
  await p.screenshot({ path: "desktop.png" });
  async function move(a, b) {
    let r = await p.locator("cg-board").boundingBox();
    for (let x of [a, b])
      await p.mouse.click(
        r.x + ((x.charCodeAt(0) - 96.5) * r.width) / 8,
        r.y + ((8.5 - x[1]) * r.height) / 8,
      );
  }
  await move("c6", "e7");
  await p.waitForTimeout(850);
  await move("e7", "d5");
  await wait("Отлично");
  await click("nav1");
  await move("e2", "e4");
  await wait("Верно");
  await click("nav2");
  await click("hint");
  await click("skip");
  await click("nav3");
  await move("e2", "e4");
  await p.waitForFunction(
    () =>
      document.querySelector(".moves").textContent.trim().split(" ").length ==
        2 && document.querySelector(".moves").textContent.startsWith("e4"),
  );
  await click("review");
  await wait("Оценка за белых");
  await click("import");
  await p.fill("textarea", "1. f3 e5 2. g4 Qh4#");
  await click("load");
  await click("scan");
  await wait("Проверка завершена");
  console.log(await p.locator("article").innerText());
  await click("nav5");
  await wait("Достижения");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await wait("Найдите лучший ход");
  await p.waitForTimeout(400);
  await p.screenshot({ path: "mobile.png", fullPage: true });
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
} finally {
  await browser.close();
}
