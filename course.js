import { Chess } from "chess.js";
import { Chessground } from "@lichess-org/chessground";
import {
  weeks,
  lessons,
  openingTest,
  visionTargets,
  schedule,
} from "./course-data";
import db from "./puzzles.json";
import { themes, tips } from "./data";
import "./course.css";
const index = new Map(db.map((p) => [p[0], p]));
const key = (w, i) => "L" + w + "-" + i;
const all = lessons.flatMap((list, w) => list.map((_, i) => key(w, i)));
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const platform = ["Chess.com", "Lichess", "Другая площадка"];
const types = [
  "Зевок фигуры",
  "Пропустил мат",
  "Дебют",
  "Эндшпиль",
  "Время",
  "Без явной ошибки",
];
export function createCourse({
  s,
  save,
  date,
  B,
  I,
  icons,
  modal,
  page,
  sound,
  nav,
}) {
  const a = (s.path ??= {
    learned: {},
    passed: {},
    queue: {},
    logs: [],
    vision: [0, 0],
    tests: {},
  });
  const $ = (q) => document.querySelector(q);
  let board,
    serial = 0,
    w = 0,
    session,
    game,
    item,
    step,
    wrong,
    finished,
    selected,
    targets,
    kind,
    locked,
    orientation,
    explain,
    status;
  const btn = (id, label, cls = "secondary") => B("path:" + id, label, cls);
  const back = () => btn("map", I("chevron-left") + " Карта курса", "plain");
  const due = () =>
    Object.keys(a.queue)
      .filter((k) => a.queue[k].due <= date())
      .sort((x, y) => a.queue[x].due.localeCompare(a.queue[y].due));
  const current = () => {
    let n = weeks.findIndex((_, i) => !a.passed[i]);
    return n < 0 ? 5 : n;
  };
  const nextLesson = (n) =>
    lessons[n].findIndex((_, i) => !a.learned[key(n, i)]);
  const doneCount = (n) =>
    lessons[n].filter((_, i) => a.learned[key(n, i)]).length;
  const progress = (v, n) =>
    '<div class="track"><div style="width:' + (100 * v) / n + '%"></div></div>';
  const heading = (k, t) => "<small>" + k + "</small><h2>" + t + "</h2>";
  function destroy() {
    board?.destroy();
    board = null;
    serial++;
  }
  function render(html) {
    destroy();
    $("main").innerHTML = '<div class="course">' + html + "</div>";
    icons();
    window.scrollTo(0, 0);
  }
  function question(id) {
    if (id.startsWith("L") && id.includes("-")) {
      let [n, i] = id.slice(1).split("-");
      return lessons[n][i];
    }
    if (/^o\d$/.test(id)) return openingTest[+id[1]];
    const [, , moves, , topic] = index.get(id),
      g = new Chess(index.get(id)[1]),
      seq = moves.split(" ");
    g.move(seq.shift());
    return [
      themes[topic],
      tips[topic] || "Проверьте шахи и отрежьте пути отхода короля.",
      g.fen(),
      seq.join(" "),
    ];
  }
  function select(topic, exclude = []) {
    if (/^o\d$/.test(topic)) return topic;
    const pool = db.filter((p) => p[4] === topic && !exclude.includes(p[0]));
    let fresh = pool.filter((p) => !s.seen.includes(p[0]) && !a.queue[p[0]]);
    const rating = Math.max(
      500,
      Math.min(1350, s.rating - 300 + current() * 40),
    );
    return (fresh.length ? fresh : pool)
      .map((p) => [Math.abs(p[3] - rating) + Math.random() * 180, p[0]])
      .sort((a, b) => a[0] - b[0])[0][1];
  }
  function plan() {
    if (a.today?.day === date()) return a.today;
    let n = current(),
      list = weeks[n][2].split(" "),
      weak = Object.keys(s.scores)
        .filter((t) => themes[t] && s.scores[t][1] > 0)
        .sort(
          (x, y) =>
            s.scores[x][0] / s.scores[x][1] - s.scores[y][0] / s.scores[y][1],
        )[0];
    let ids = due()
      .filter((id) => !id.includes("-"))
      .slice(0, 2);
    for (let t of [weak || "mateIn1", ...list]) {
      if (ids.length >= 5) break;
      let id = select(t, ids);
      if (!ids.includes(id)) ids.push(id);
    }
    a.today = { day: date(), ids, solved: [], weak };
    save();
    return a.today;
  }
  function map() {
    session = null;
    const p = plan(),
      finishedWeeks = Object.keys(a.passed).length,
      complete = all.filter((k) => a.learned[k]).length,
      n = current(),
      i = nextLesson(n),
      remaining = due().length;
    const latest = a.logs.at(-1);
    render(
      '<div class="row"><h1>Путь к 700</h1>' +
        btn("diary", I("chart-spline") + " Дневник") +
        "</div>" +
        '<div class="course-grid"><section><div class="summit">' +
        heading(
          "Неделя " + (n + 1) + " из 6",
          finishedWeeks === 6 ? "Курс пройден" : weeks[n][0],
        ) +
        "<p>" +
        complete +
        " из " +
        all.length +
        " уроков · Экзамены " +
        finishedWeeks +
        "/6</p>" +
        progress(complete, all.length) +
        btn(
          "week" + n,
          (finishedWeeks === 6
            ? "Повторить"
            : i < 0
              ? "К экзамену"
              : complete
                ? "Продолжить"
                : "Начать обучение") + I("arrow-right"),
          "primary",
        ) +
        "</div>" +
        '<h3>Карта курса</h3><div class="trail">' +
        weeks
          .map(([title], j) =>
            btn(
              "week" + j,
              '<span class="num">' +
                (a.passed[j] ? I("check") : "0" + (j + 1)) +
                "</span><span>" +
                title +
                "<em>" +
                doneCount(j) +
                " из " +
                lessons[j].length +
                " уроков" +
                (a.passed[j]
                  ? " · Сдано"
                  : a.tests[j] != null
                    ? " · Экзамен " + a.tests[j] + "/5"
                    : "") +
                "</em></span>" +
                I("chevron-right"),
              "stage " +
                (j === n ? "now" : "") +
                (a.passed[j] ? " passed" : ""),
            ),
          )
          .join("") +
        "</div></section>" +
        "<section><article>" +
        heading(
          "Персональная подборка",
          "Сегодня · " + p.solved.length + " из 5",
        ) +
        progress(p.solved.length, 5) +
        "<p>Задачи по теме недели" +
        (p.weak ? ", практика по теме «" + themes[p.weak] + "»" : "") +
        " и повторение прошлых ошибок.</p>" +
        btn(
          "today",
          p.solved.length === 5 ? "Ещё пять задач" : "Начать тренировку",
          "primary",
        ) +
        "</article>" +
        "<article><h3>Практика</h3>" +
        tool(
          "vision",
          "brain",
          "Шахматное зрение",
          "Верно с первой попытки " + a.vision.join(" / "),
        ) +
        tool("guard", "swords", "Антизевок", "Игра с предупреждениями") +
        tool(
          "queue",
          "rotate-ccw",
          "Работа над ошибками",
          "К повторению сегодня · " + remaining,
        ) +
        "</article>" +
        "<article>" +
        heading(
          "Дневник рапида",
          latest
            ? latest.rating + " · " + platform[latest.site]
            : "Мой рейтинг",
        ) +
        "<p>" +
        (latest
          ? "Последняя запись " + latest.day
          : "Добавьте результат партии 15+10, чтобы следить за прогрессом.") +
        "</p>" +
        btn("entry", "Записать партию") +
        "</article></section></div>",
    );
  }
  function tool(id, icon, t, sub) {
    return btn(
      id,
      I(icon) +
        "<span>" +
        t +
        "<em>" +
        sub +
        "</em></span>" +
        I("chevron-right"),
      "stage",
    );
  }
  function week(n) {
    w = n;
    const [title, text] = weeks[n],
      ready = nextLesson(n) < 0;
    render(
      back() +
        '<div class="course-grid"><section><article>' +
        heading("Неделя " + (n + 1), title) +
        "<p>" +
        text +
        "</p>" +
        lessons[n]
          .map(([t], i) =>
            tool(
              "lesson" + i,
              a.learned[key(n, i)] ? "check" : "book-open",
              t,
              "Урок " + (i + 1) + (a.learned[key(n, i)] ? " · Пройден" : ""),
            ),
          )
          .join("") +
        "</article></section><section><article>" +
        heading("Проверка знаний", "Экзамен недели") +
        "<p>Наберите 4 из 5 с первой попытки, без подсказок. " +
        (ready
          ? "Результат сохранится в карте курса."
          : "Пройдите все уроки недели, чтобы открыть экзамен.") +
        "</p>" +
        (a.tests[n] != null
          ? "<b>Лучший результат " + a.tests[n] + "/5</b>"
          : "") +
        btn(
          ready ? "exam" : "lesson" + nextLesson(n),
          ready ? "Начать экзамен" : "К следующему уроку",
          "primary",
        ) +
        "</article><article><h3>Самостоятельная практика</h3>" +
        [
          tool(
            "vision",
            "brain",
            "Проверка угроз",
            "Найдите атакованные фигуры",
          ),
          tool(
            "extra",
            "target",
            "Пять комбинаций",
            "Вилки, связки и нападения",
          ),
          tool("open", "book-open", "Повторите дебют", "Итальянская партия"),
          tool("extra", "target", "Пять позиций", "Мат в один и два хода"),
          tool("extra", "target", "Пять окончаний", "Пешечные и ладейные"),
          tool(
            "analysis",
            "chart-spline",
            "Разберите свою партию",
            "Загрузите PGN и найдите ошибки",
          ),
        ][w] +
        "</article></section></div>",
    );
  }
  function series(n) {
    let ids = [];
    for (let t of weeks[n][2].split(" ")) ids.push(select(t, ids));
    return ids;
  }
  function start(type, ids) {
    session = { type, ids, i: 0, correct: 0, misses: [] };
    load();
  }
  function load() {
    let id = session.ids[session.i];
    item = question(id);
    game = new Chess(item[2]);
    step = 0;
    wrong = finished = locked = false;
    status = "";
    session.hint = false;
    explain = session.type === "lesson";
    orientation = game.turn() === "w" ? "white" : "black";
    mount();
  }
  function mount() {
    render(
      '<div class="row">' +
        back() +
        btn("exit", "Завершить занятие", "plain") +
        '</div><div class="workspace"><section><div class="board"><div id="cg"></div></div></section><section><article id="coach"></article></section></div>',
    );
    let token = serial;
    board = Chessground($("#cg"), {
      orientation,
      fen: game.fen(),
      coordinates: true,
      premovable: { enabled: false },
      drawable: { enabled: false, visible: true },
      movable: {
        free: false,
        events: {
          after: (x, y) => {
            if (serial === token) move(x, y);
          },
        },
      },
      events: {
        select: (sq) => {
          if (token === serial && session.type === "vision") mark(sq);
        },
      },
    });
    paint();
  }
  const moves = () => item[3].split(" ");
  const active = () => session.ids[session.i];
  function paint() {
    const { type, i, ids } = session,
      v = type === "vision",
      exam = type === "exam",
      lesson = type === "lesson";
    let dests = new Map();
    if (!v && !finished && !explain && !locked)
      for (let m of game.moves({ verbose: true }))
        dests.set(m.from, [...(dests.get(m.from) || []), m.to]);
    const last = game.history({ verbose: true }).at(-1);
    board.set({
      fen: game.fen(),
      turnColor: game.turn() === "w" ? "white" : "black",
      lastMove: last ? [last.from, last.to] : undefined,
      check: game.inCheck(),
      movable: {
        color: dests.size ? orientation : undefined,
        dests,
        showDests: !s.hide,
      },
    });
    let shapes = [],
      title,
      body,
      label;
    if (v) {
      label = "Шахматное зрение";
      title = kind ? "Кто без защиты?" : "Кто под ударом?";
      body =
        "<p>Отметьте все " +
        (orientation === "white" ? "белые" : "чёрные") +
        " фигуры и пешки, " +
        (kind
          ? "которые не прикрывает ни одна своя фигура."
          : "которые атакует соперник.") +
        " Короля не отмечайте. Считаем и атаки связанных фигур.</p><p>Выбрано " +
        selected.size +
        "</p>";
      shapes = [...selected].map((orig) => ({
        orig,
        brush: finished && !targets.includes(orig) ? "red" : "blue",
      }));
      if (finished)
        shapes.push(...targets.map((orig) => ({ orig, brush: "green" })));
      body += finished
        ? btn("vision", "Ещё позиция", "primary")
        : btn("check", "Проверить", "primary");
    } else {
      label = lesson
        ? "Неделя " + (w + 1) + " · " + (explain ? "Разбор" : "Ваша очередь")
        : {
            exam: "Экзамен",
            today: "Сегодня",
            queue: "Повторение",
            extra: "Практика",
          }[type] +
          " · " +
          (i + 1) +
          " из " +
          ids.length;
      title =
        exam && index.has(active()) && !finished
          ? "Найдите лучший ход"
          : item[0];
      body =
        "<p>" + (game.turn() === "w" ? "Ход белых" : "Ход чёрных") + "</p>";
      if (explain) {
        body +=
          "<p>" +
          item[1] +
          '</p><div class="moves">' +
          (game.history().join(" · ") || "Начальная позиция") +
          '</div><div class="actions">' +
          btn("rewind", step ? "Назад" : "В начало") +
          btn("advance", step === moves().length ? "Сначала" : "Показать ход") +
          "</div>" +
          btn("try", "Повторить на доске", "primary");
      } else if (finished) {
        body +=
          "<p>" +
          item[1] +
          '</p><div class="moves">' +
          game.history().join(" · ") +
          "</div>" +
          btn(
            "next",
            lesson ? "К урокам" : i + 1 === ids.length ? "Итоги" : "Далее",
            "primary",
          );
      } else if (!locked) {
        if (!exam) body += btn("help", I("lightbulb") + " Подсказка");
        body += btn(
          "give",
          exam
            ? "Пропустить"
            : lesson
              ? "Вернуться к разбору"
              : "Показать решение",
          "plain",
        );
        if (session.hint) {
          let m = new Chess(game.fen()).move(moves()[step]);
          shapes = [{ orig: m.from, dest: m.to, brush: "green" }];
        }
      }
    }
    board.setAutoShapes(shapes);
    $("#coach").innerHTML =
      heading(label, title) +
      (status ? '<p role="status" class="coach-note">' + status + "</p>" : "") +
      body;
    icons();
  }
  function move(from, to, promotion) {
    if (locked || finished || explain || session.type === "vision")
      return paint();
    if (!promotion && game.get(from)?.type === "p" && /[18]/.test(to)) {
      session.pending = [from, to];
      paint();
      return modal(
        "Превращение",
        ["Ферзь", "Ладья", "Слон", "Конь"]
          .map((t, i) => btn("promo" + "qrbn"[i], t, "option"))
          .join(""),
      );
    }
    const m = game.move({ from, to, promotion });
    session.hint = false;
    if (
      m.san !== new Chess(m.before).move(moves()[step]).san &&
      !game.isCheckmate()
    ) {
      game.undo();
      wrong = true;
      schedule(a.queue, active(), false, date);
      save();
      if (session.type === "exam") return give();
      status =
        "Попробуйте ещё раз. Проверьте ответ соперника и вспомните цель задания.";
      return paint();
    }
    sound();
    step++;
    if (step === moves().length || game.isCheckmate()) return finish(true);
    locked = true;
    status = "Верно!";
    paint();
    let token = serial;
    setTimeout(() => {
      if (token !== serial) return;
      game.move(moves()[step++]);
      locked = false;
      status = "Продолжайте.";
      if (step === moves().length) finish(true);
      else paint();
    }, 420);
  }
  function give() {
    wrong = true;
    while (step < moves().length) game.move(moves()[step++]);
    finish(false);
  }
  function finish(solved) {
    if (finished) return;
    finished = true;
    let id = active(),
      topic = index.get(id)?.[4];
    if (!wrong) session.correct++;
    else session.misses.push(id);
    schedule(a.queue, id, !wrong, date);
    if (topic) {
      s.seen = [...s.seen, id].slice(-600);
      let score = (s.scores[topic] ??= [0, 0]);
      score[1]++;
      if (!wrong) score[0]++;
    }
    if (solved) {
      if (id.includes("-")) a.learned[id] = true;
      else s.days[date()] = (s.days[date()] || 0) + 1;
      if (
        session.type === "today" &&
        a.today.day === date() &&
        !a.today.solved.includes(id)
      )
        a.today.solved.push(id);
    }
    status =
      (solved ? "Готово. " : "Решение показано. ") +
      (wrong ? "Повторите завтра." : "Верно с первой попытки!");
    if (session.type === "exam" && session.i === 4) {
      a.tests[w] = Math.max(a.tests[w] || 0, session.correct);
      if (session.correct >= 4) a.passed[w] = true;
    }
    save();
    nav();
    paint();
  }
  function summary() {
    let { correct, ids, type, misses } = session;
    render(
      back() +
        "<article>" +
        heading(
          "Результат",
          correct + " из " + ids.length + " с первой попытки",
        ) +
        "<p>" +
        (type === "exam"
          ? correct >= 4
            ? "Экзамен сдан!"
            : "Для зачёта нужно 4 из 5. Повторите сложные задания."
          : "Занятие завершено.") +
        "</p>" +
        (misses.length
          ? "<p>На завтра в повторение добавлены " +
            misses.map((id) => question(id)[0]).join(", ") +
            ".</p>" +
            btn("retry", "Разобрать ошибки")
          : "") +
        btn(
          type === "exam"
            ? "week" + (correct >= 4 && w < 5 ? w + 1 : w)
            : "map",
          type === "exam" ? "К урокам" : "К карте курса",
          "primary",
        ) +
        "</article>",
    );
  }

  function vision() {
    kind = a.vision[1] % 2;
    selected = new Set();
    finished = false;
    status = "";
    for (let i = 0; i <= 60; i++) {
      if (i === 60) {
        game = new Chess(lessons[0][1][2]);
        targets = visionTargets(game, kind);
        break;
      }
      const [, fen, line] = db[Math.floor(Math.random() * db.length)];
      game = new Chess(fen);
      game.move(line.split(" ")[0]);
      targets = visionTargets(game, kind);
      if (targets.length && targets.length <= 5) break;
    }
    orientation = game.turn() === "w" ? "white" : "black";
    session = { type: "vision", ids: [], i: 0 };
    mount();
  }
  function mark(sq) {
    const p = game.get(sq);
    if (finished || p?.color !== game.turn() || p.type === "k") return;
    if (selected.has(sq)) selected.delete(sq);
    else selected.add(sq);
    paint();
  }
  function check() {
    finished = true;
    let ok =
      targets.length === selected.size && targets.every((q) => selected.has(q));
    a.vision[1]++;
    if (ok) a.vision[0]++;
    status =
      (ok ? "Верно! " : "Зелёным отмечен ответ. ") +
      targets
        .map(
          (q) =>
            q +
            (kind
              ? ""
              : " ← " +
                game.attackers(q, game.turn() === "w" ? "b" : "w").join(", ")),
        )
        .join(" · ");
    save();
    paint();
  }
  function queue() {
    let ids = Object.keys(a.queue).sort((x, y) =>
      a.queue[x].due.localeCompare(a.queue[y].due),
    );
    render(
      back() +
        "<article>" +
        heading("Интервальное повторение", "Работа над ошибками") +
        "<p>После ошибки вернитесь к позиции завтра. После успешных ответов повторите её через 3 и 7 дней. Досрочная практика не меняет дату зачёта.</p>" +
        (ids.length
          ? btn(
              "repeat",
              due().length
                ? "Повторить сегодня · " + due().length
                : "Потренироваться заранее",
              "primary",
            ) +
            ids
              .map(
                (id) =>
                  '<div class="row"><b>' +
                  question(id)[0] +
                  "</b><span>" +
                  a.queue[id].due +
                  "</span></div>",
              )
              .join("")
          : "<p>Очередь пуста. Здесь появятся задачи с ошибками и подсказками.</p>") +
        "</article>",
    );
  }
  function diary() {
    let site = a.site ?? 0,
      logs = a.logs.filter((l) => l.site === site),
      last = logs.at(-1),
      delta = last ? last.rating - logs[0].rating : 0;
    let worst = types
      .slice(0, -1)
      .map((t, i) => [t, logs.filter((l) => l.issue === i).length])
      .sort((a, b) => b[1] - a[1])[0];
    render(
      back() +
        "<article>" +
        heading("Дневник прогресса", "Рапид · цель 700") +
        '<div class="actions">' +
        platform
          .map((t, i) =>
            btn("site" + i, t, i === site ? "primary" : "secondary"),
          )
          .join("") +
        "</div>" +
        (last
          ? "<h2>" +
            last.rating +
            " / 700 · " +
            (delta > 0 ? "+" : "") +
            delta +
            " за период</h2>" +
            progress(Math.min(last.rating, 700), 700) +
            "<p>Среднее число зевков за последние 5 партий или меньше · " +
            (
              logs.slice(-5).reduce((n, l) => n + l.misses, 0) /
              Math.min(5, logs.length)
            ).toFixed(1) +
            "</p>" +
            (worst[1]
              ? "<p>Частая проблема · " + worst[0] + " (" + worst[1] + ")</p>"
              : "")
          : "<p>Запишите рейтинг с площадки после первой партии. Рейтинг задач учитывается отдельно.</p>") +
        btn("entry", "Записать партию", "primary") +
        logs
          .slice()
          .reverse()
          .map(
            (l) =>
              '<div class="record"><b>' +
              l.day +
              " · " +
              l.rating +
              " · " +
              ["Победа", "Ничья", "Поражение"][l.result] +
              "</b><p>" +
              types[l.issue] +
              " · Зевков " +
              l.misses +
              "</p><p>" +
              esc(l.note) +
              "</p>" +
              btn("edit" + a.logs.indexOf(l), "Изменить", "plain") +
              "</div>",
          )
          .join("") +
        "</article>",
    );
  }
  function entry(i) {
    const l = a.logs[i] || {},
      site = l.site ?? a.site ?? 0,
      opts = (id, label, arr, v) =>
        "<label>" +
        label +
        '<select id="' +
        id +
        '">' +
        arr
          .map(
            (t, j) =>
              '<option value="' +
              j +
              '" ' +
              (v === j ? "selected" : "") +
              ">" +
              t +
              "</option>",
          )
          .join("") +
        "</select></label>";
    modal(
      "Партия в рапид",
      '<div class="entry">' +
        opts("site", "Площадка", platform, site) +
        '<label>Рейтинг после партии<input id="rating" type="number" min="0" max="5000" required value="' +
        (l.rating ?? "") +
        '"></label>' +
        opts(
          "outcome",
          "Результат",
          ["Победа", "Ничья", "Поражение"],
          l.result,
        ) +
        opts("issue", "Основная проблема", types, l.issue) +
        '<label>Количество зевков<input id="misses" type="number" required min="0" max="999" value="' +
        (l.misses ?? 0) +
        '"></label><label>Что проверю в следующий раз<textarea maxlength="500" id="note">' +
        esc(l.note || "") +
        "</textarea></label>" +
        btn("save" + (i ?? a.logs.length), "Сохранить", "primary") +
        "</div>",
    );
  }
  function act(id) {
    if (id === "map") return map();
    if (id.startsWith("week")) return week(+id.at(-1));
    if (id.startsWith("lesson")) return start("lesson", [key(w, +id.at(-1))]);
    if (id.startsWith("promo")) return move(...session.pending, id.at(-1));
    if (id.startsWith("site")) {
      a.site = +id.at(-1);
      save();
      return diary();
    }
    if (id.startsWith("edit")) return entry(+id.slice(4));
    if (id.startsWith("save")) {
      let i = +id.slice(4);
      a.site = +$("#site").value;
      a.logs[i] = {
        day: a.logs[i]?.day || date(),
        site: a.site,
        rating: +$("#rating").value,
        misses: +$("#misses").value,
        issue: +$("#issue").value,
        result: +$("#outcome").value,
        note: $("#note").value,
      };
      save();
      return diary();
    }
    switch (id) {
      case "entry":
        return entry();
      case "diary":
        return diary();
      case "vision":
        return vision();
      case "check":
        return check();
      case "queue":
        return queue();
      case "repeat":
        return start("queue", due().length ? due() : Object.keys(a.queue));
      case "guard":
        s.guard = true;
        save();
        return page(3);
      case "analysis":
        return page(4);
      case "open":
        s.opening = "italy";
        s.bookSide = "w";
        save();
        return page(1);
      case "exam":
      case "extra":
        return start(id, series(w));
      case "today": {
        let todo = plan().ids.filter((id) => !a.today.solved.includes(id));
        return todo.length
          ? start("today", todo)
          : start("extra", series(current()));
      }
      case "retry":
        return start("queue", session.misses);
      case "exit":
        return ["exam", "lesson", "extra"].includes(session.type)
          ? week(w)
          : map();
      case "next":
        if (session.type === "lesson") return week(w);
        return ++session.i < session.ids.length ? load() : summary();
      case "help":
        session.hint = wrong = true;
        status = "Посмотрите на стрелку.";
        schedule(a.queue, active(), false, date);
        save();
        break;
      case "give":
        if (session.type === "lesson") return load();
        return give();
      case "try":
        explain = false;
        status = "Повторите показанный вариант.";
        step = 0;
        game = new Chess(item[2]);
        break;
      case "rewind":
        if (step) {
          game.undo();
          step--;
        }
        break;
      case "advance":
        if (step === moves().length) return load();
        game.move(moves()[step++]);
        sound();
        break;
    }
    paint();
  }
  return {
    map,
    act,
    destroy,
    record: (id, ok) => schedule(a.queue, id, ok, date),
  };
}
