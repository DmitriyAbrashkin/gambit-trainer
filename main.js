import { Chess } from "chess.js";
import { createCourse } from "./course";
import { Chessground } from "@lichess-org/chessground";
import "@lichess-org/chessground/assets/chessground.base.css";
import "@lichess-org/chessground/assets/chessground.brown.css";
import "@lichess-org/chessground/assets/chessground.cburnett.css";
import "@fontsource-variable/manrope";
import "./style.css";
import db from "./puzzles.json";
import { themes, lessons, tips } from "./data";
import {
  createIcons,
  Target,
  ChartNoAxesColumn,
  Flame,
  Trophy,
  Lightbulb,
  SkipForward,
  RefreshCw,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Settings2,
  Volume2,
  VolumeX,
  ArrowRight,
  Check,
  X,
  RotateCcw,
  BookOpen,
  Swords,
  ChartSpline,
  Flag,
  Brain,
  CalendarDays,
  Star,
} from "lucide";
const $ = (s) => document.querySelector(s),
  icons = () =>
    createIcons({
      icons: {
        Target,
        ChartNoAxesColumn,
        Flame,
        Trophy,
        Lightbulb,
        SkipForward,
        RefreshCw,
        ChevronDown,
        ChevronLeft,
        ChevronRight,
        Clock3,
        Settings2,
        Volume2,
        VolumeX,
        ArrowRight,
        Check,
        X,
        RotateCcw,
        BookOpen,
        Swords,
        ChartSpline,
        Flag,
        Brain,
        CalendarDays,
        Star,
      },
    });
const I = (n) => '<i data-lucide="' + n + '"></i>',
  B = (id, label, cls = "", title = "") =>
    '<button data-id="' +
    id +
    '" class="' +
    cls +
    '" title="' +
    title +
    '" aria-label="' +
    (title || label.replace(/<[^>]+>/g, "")) +
    '">' +
    label +
    "</button>";
const date = (offset = 0) => {
  let d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString("sv-SE");
};
let s = JSON.parse(localStorage.gambit1 || "null") || {
  rating: 1100,
  days: {},
  scores: {},
  seen: [],
  sound: true,
  level: 1,
  side: "w",
  opening: "italy",
  game: [],
  book: {},
};
const save = () => (localStorage.gambit1 = JSON.stringify(s));
let mode = 0,
  filter = "",
  c,
  ground,
  task,
  line,
  pos,
  side,
  done,
  dirty,
  start,
  elapsed,
  feedback,
  hint,
  flip,
  worker,
  epoch = 0,
  busy,
  review = [],
  idx = 0,
  initial,
  analysis = "",
  result = "",
  info = [],
  ctx;
const pages = [
  "Тренировка",
  "Дебюты",
  "Эндшпили",
  "Игра",
  "Анализ",
  "Статистика",
  "Путь к 700",
];
const course = createCourse({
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
});
let candidate = null,
  checking = false;
const day = () => s.days[date()] || 0;
function streak() {
  let i = day() ? 0 : 1,
    n = 0;
  while (s.days[date(-i++)]) n++;
  return n;
}
function nav() {
  $("#nav").innerHTML =
    B("home", '<span class="logo">♞</span>Гамбит', "brand") +
    "<nav>" +
    pages.map((p, i) => B("nav" + i, p, i == mode ? "active" : "")).join("") +
    "</nav><aside>" +
    B("nav5", I("flame") + streak(), "fire", "Дней подряд") +
    B("nav5", I("trophy") + s.rating, "rating", "Учебный рейтинг") +
    "</aside>";
}
function modal(title, body) {
  let d = $("dialog");
  d.innerHTML =
    '<div class="row"><h2>' +
    title +
    "</h2>" +
    B("close", I("x"), "icon", "Закрыть") +
    "</div>" +
    body;
  icons();
  d.showModal();
}
function sound() {
  if (!s.sound || !ctx) return;
  let o = ctx.createOscillator(),
    g = ctx.createGain(),
    t = ctx.currentTime;
  o.type = "triangle";
  o.frequency.setValueAtTime(630, t);
  o.frequency.exponentialRampToValueAtTime(110, t + 0.065);
  g.gain.setValueAtTime(0.17, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  o.connect(g).connect(ctx.destination);
  o.start();
  o.stop(t + 0.1);
}
function pick() {
  let pool = db.filter((p) =>
    filter ? p[4] == filter : p[4].endsWith("Endgame") == (mode === 2),
  );
  if (!s.seen.length && !filter && !mode)
    return pool.find((p) => p[0] == "00BJm");
  let fresh = pool.filter((p) => !s.seen.includes(p[0]));
  if (!fresh.length) fresh = pool.filter((p) => p[0] != task?.[0]);
  return fresh
    .map((p) => {
      let [a, b] = s.scores[p[4]] || [0, 0];
      return [
        Math.abs(p[3] - s.rating) +
          Math.random() * 180 -
          (100 * (b - a)) / (b + 1),
        p,
      ];
    })
    .sort((a, b) => a[0] - b[0])[0][1];
}
const color = (x) => (x == "w" ? "white" : "black"),
  pair = (m) => [m.slice(0, 2), m.slice(2, 4)];
function reset() {
  course.destroy();
  checking = false;
  candidate = null;
  epoch++;
  worker?.terminate();
  worker = null;
  ground?.destroy();
  ground = null;
  busy = done = dirty = flip = false;
  feedback = "";
  hint = pos = 0;
  start = Date.now();
  elapsed = 0;
  c = new Chess();
}
function page(m = mode) {
  if ((m === 6) !== (location.hash === "#700"))
    history.replaceState(
      null,
      "",
      m === 6 ? "#700" : location.pathname + location.search,
    );
  if (m != mode) filter = "";
  mode = m;
  reset();
  nav();
  if (mode === 6) return course.map();
  if (mode == 5) return stats();
  if (mode === 0 || mode === 2) {
    task = pick();
    c = new Chess(task[1]);
    line = task[2].split(" ");
    c.move(line[pos++]);
    side = c.turn();
  } else if (mode == 1) {
    line = lessons[s.opening][1].split(" ");
    side =
      s.bookSide ||
      (["sicily", "caro", "french", "kings"].includes(s.opening) ? "b" : "w");
    if (side == "b") c.move(line[pos++]);
  } else if (mode == 3) {
    side = s.side;
    s.game.forEach((m) => c.move(m));
  } else {
    side = "w";
    if (!review.length) review = s.game.slice();
    idx = 0;
    analysis = "";
    info = [];
    c = new Chess(initial);
  }
  let title =
    mode == 0
      ? "Тактика"
      : mode == 3
        ? "Игра со Stockfish"
        : mode == 4
          ? "Анализ партии"
          : pages[mode];
  $("main").innerHTML =
    '<div class="workspace"><section><div class="row head"><h1>' +
    title +
    '</h1><div class="tools">' +
    B("sound", I(s.sound ? "volume-2" : "volume-x"), "icon", "Звук") +
    B("flip", I("refresh-cw"), "icon", "Перевернуть доску") +
    B("settings", I("settings-2"), "icon", "Настройки доски") +
    '</div></div><div class="board"><div id="cg"></div></div></section><section id="panel"></section></div>';
  ground = Chessground($("#cg"), {
    coordinates: true,
    premovable: { enabled: false },
    movable: { free: false, events: { after: play } },
    animation: { duration: 205 },
    drawable: { enabled: true },
  });
  draw();
  if (mode == 3) bot();
  if (mode == 4) analyze();
}
function draw() {
  let dests = new Map();
  if (!done && !busy && (mode == 4 || side == c.turn()))
    for (let m of c.moves({ verbose: true }))
      dests.set(m.from, [...(dests.get(m.from) || []), m.to]);
  let last = c.history({ verbose: true }).at(-1);
  ground.set({
    fen: c.fen(),
    orientation: color(flip ? (side == "w" ? "b" : "w") : side),
    lastMove: last ? [last.from, last.to] : undefined,
    turnColor: color(c.turn()),
    check: c.inCheck(),
    movable: {
      color: dests.size ? color(c.turn()) : undefined,
      dests,
      showDests: !s.hide,
    },
  });
  ground.setAutoShapes([]);
  document.body.dataset.theme = s.theme || "sage";
  panel();
}
function panel() {
  let turn =
    '<span class="turn"><b class="' +
    color(c.turn()) +
    '"></b>Ход ' +
    (c.turn() == "w" ? "белых" : "чёрных") +
    "</span>";
  let body = "";
  if (mode < 3) {
    let opening = mode == 1,
      name = opening
        ? lessons[s.opening][0]
        : filter
          ? themes[filter]
          : mode == 2
            ? "Все окончания"
            : "Все темы";
    let title = done
      ? dirty
        ? "Разбор завершён"
        : "Отлично!"
      : opening
        ? "Продолжите вариант"
        : task[4].startsWith("mate")
          ? themes[task[4]]
          : "Найдите лучший ход";
    body =
      '<div class="row">' +
      B(
        "choose",
        I(opening ? "book-open" : "target") + name + I("chevron-down"),
        "select",
      ) +
      '<span class="clock">' +
      I("clock-3") +
      '<span id="time"></span></span></div><div class="center">' +
      (done ? '<span class="turn">' + I("check") + " Готово</span>" : turn) +
      "<h2>" +
      title +
      '</h2><p aria-live="polite">' +
      (feedback ||
        (opening ? lessons[s.opening][2] : "Сделайте ход на доске")) +
      "</p></div>";
    if (done)
      body +=
        '<div class="moves">' +
        c
          .history()
          .slice(opening ? 0 : 1)
          .join(" · ") +
        "</div>" +
        B(
          "next",
          (opening ? "Повторить" : "Следующая задача") + I("arrow-right"),
          "primary",
        );
    else
      body +=
        '<div class="actions">' +
        B(
          "hint",
          I("lightbulb") + (hint ? "Показать ход" : "Подсказка"),
          "primary",
        ) +
        B(
          "skip",
          I("skip-forward") + (opening ? "Ответ" : "Пропустить"),
          "secondary",
        ) +
        "</div>";
  } else if (mode == 3) {
    body =
      '<div class="row">' +
      turn +
      B("new", "Новая партия", "secondary") +
      "</div><h2>Stockfish 19</h2><p>" +
      ["Новичок", "Любитель", "Клубный", "Мастер"][s.level] +
      " · Вы играете " +
      (side == "w" ? "белыми" : "чёрными") +
      "</p>" +
      B(
        "guard",
        I("brain") + " Антизевок · " + (s.guard ? "вкл" : "выкл"),
        "select",
      ) +
      '<div class="moves">' +
      (c.history().join(" ") || "Начальная позиция") +
      "</div><p>" +
      (feedback || end(c) || (busy ? "Движок думает…" : "Ваш ход")) +
      (candidate && !checking
        ? '</p><div class="actions">' +
          B("change", "Изменить ход", "primary") +
          B("commit", "Всё равно сыграть", "secondary") +
          "</div><p>"
        : "") +
      '</p><div class="actions">' +
      B("undo", I("rotate-ccw") + " Назад", "secondary") +
      B("review", "Разобрать", "primary") +
      "</div>";
  } else {
    body =
      '<div class="row">' +
      turn +
      B("import", "Загрузить PGN", "secondary") +
      '</div><div class="moves">' +
      review
        .map((m, i) => B("move" + (i + 1), m, idx == i + 1 ? "current" : ""))
        .join("") +
      '</div><div class="row">' +
      B("prev", I("chevron-left"), "icon", "Назад") +
      idx +
      " / " +
      review.length +
      B("forward", I("chevron-right"), "icon", "Вперёд") +
      "</div><p>" +
      (feedback || analysis || "Stockfish оценивает позицию…") +
      "</p>" +
      B("scan", busy ? "Остановить" : "Найти ошибки", "primary") +
      '<div class="errors">' +
      info.join("") +
      "</div>";
  }
  $("#panel").innerHTML = "<article>" + body + "</article>" + daily();
  icons();
  tick();
  let list = $(".moves");
  if (list && mode == 3) list.scrollTop = list.scrollHeight;
  const active = list?.querySelector(".current");
  if (active) list.scrollTop = active.offsetTop - list.offsetTop;
}
function daily() {
  return (
    '<div class="daily"><div class="row"><strong>' +
    I("calendar-days") +
    " Цель на сегодня</strong><strong>" +
    day() +
    ' / 5</strong></div><div class="track"><div style="width:' +
    Math.min(100, day() * 20) +
    '%"></div></div><p>' +
    (day() >= 5 ? "Цель достигнута!" : "Решите 5 задач за день") +
    "</p></div>"
  );
}
function tick() {
  if ($("#time")) {
    let n = Math.floor((done ? elapsed : Date.now() - start) / 1000);
    $("#time").textContent = [Math.floor(n / 60), n % 60]
      .map((x) => String(x).padStart(2, "0"))
      .join(":");
  }
}
setInterval(tick, 500);
function finish(skip = false) {
  done = true;
  elapsed = Date.now() - start;
  if (mode == 1) {
    if (!skip) {
      s.book[s.opening] = (s.book[s.opening] || 0) + 1;
    }
    feedback = lessons[s.opening][2];
  } else {
    let [id, , , r, k] = task;
    course.record(id, !dirty);
    s.seen.push(id);
    s.seen = s.seen.slice(-600);
    let a = (s.scores[k] ??= [0, 0]);
    a[1]++;
    if (!dirty) a[0]++;
    let delta = Math.round(
      24 * ((dirty ? 0 : 1) - 1 / (1 + 10 ** ((r - s.rating) / 400))),
    );
    s.rating = Math.max(100, s.rating + delta);
    if (!skip) s.days[date()] = day() + 1;
    feedback =
      themes[k] +
      " · " +
      (delta > 0 ? "+" : "") +
      delta +
      " к рейтингу. " +
      (tips[k] || "Королю некуда уйти от шаха.");
  }
  save();
  nav();
  draw();
}
function expected() {
  let copy = new Chess(c.fen());
  return copy.move(line[pos]);
}
let pending;
function play(from, to, promotion) {
  if (busy || done) return draw();
  if (!promotion && c.get(from)?.type == "p" && /[18]/.test(to)) {
    pending = [from, to];
    draw();
    return modal(
      "Превращение",
      ["Ферзь", "Ладья", "Слон", "Конь"]
        .map((v, i) => B("promote" + "qrbn"[i], v, "option"))
        .join(""),
    );
  }
  let m = c.move({ from, to, promotion });
  sound();
  if (mode == 3) {
    if (s.guard && !c.isCheckmate()) {
      c.undo();
      return guardMove(m);
    }
    s.game = c.history();
    save();
    return bot();
  }
  if (mode == 4) {
    review = review.slice(0, idx);
    review.push(m.san);
    idx++;
    info = [];
    return analyze();
  }
  if (m.san != new Chess(m.before).move(line[pos]).san && !c.isCheckmate()) {
    c.undo();
    dirty = true;
    if (mode !== 1) {
      course.record(task[0], false);
      save();
    }
    feedback =
      mode == 1
        ? "В этом варианте другой ход. Попробуйте ещё."
        : "Есть ход сильнее. Попробуйте ещё.";
    return draw();
  }
  pos++;
  hint = 0;
  if (pos == line.length || c.isCheckmate()) return finish();
  feedback = "Верно! Продолжайте.";
  busy = true;
  draw();
  let e = epoch;
  setTimeout(() => {
    if (e != epoch || done) return;
    c.move(line[pos++]);
    sound();
    busy = false;
    if (pos == line.length) finish();
    else draw();
  }, 420);
}
function end(g) {
  return g.isCheckmate()
    ? "Мат. Победили " + (g.turn() == "w" ? "чёрные" : "белые")
    : g.isDraw()
      ? "Ничья"
      : "";
}
function engine(g, depth, cb) {
  if (g.isGameOver()) return cb({ score: g.isCheckmate() ? -10000 : 0 });
  if (!worker?.idle) {
    worker?.terminate();
    worker = new Worker("./stockfish-19-lite-single.js");
  }
  let w = worker,
    score = 0,
    pv = [];
  w.onerror = () => {
    feedback = "Ошибка запуска Stockfish. Перезагрузите страницу.";
    busy = false;
    draw();
  };
  w.onmessage = ({ data }) => {
    if (w !== worker) return;
    if (data == "uciok") {
      w.postMessage(
        "setoption name Skill Level value " +
          (mode == 3 && !checking ? [0, 4, 10, 19][s.level] : 20),
      );
      w.postMessage("position fen " + g.fen());
      w.postMessage("go depth " + depth);
    }
    let q = data.match(/score (cp|mate) (-?\d+)/);
    if (q) {
      score =
        q[1] == "mate" ? Math.sign(+q[2]) * (10000 - Math.abs(q[2])) : +q[2];
      pv = data.split(" pv ")[1]?.trim().split(" ") || [];
    }
    if (data.startsWith("bestmove")) {
      let u = data.split(" ")[1],
        copy = new Chess(g.fen()),
        m = copy.move(u);
      let reply = pv[0] == u && pv[1] ? copy.move(pv[1]).san : "";
      w.idle = true;
      cb({ score, m, reply });
    }
  };
  if (w.idle) {
    w.idle = false;
    w.postMessage("position fen " + g.fen());
    w.postMessage("go depth " + depth);
  } else w.postMessage("uci");
}
function acceptMove() {
  if (!candidate) return;
  c.move(candidate.san);
  candidate = null;
  feedback = "";
  checking = false;
  worker?.terminate();
  worker = null;
  s.game = c.history();
  save();
  bot();
}
function guardMove(m) {
  candidate = m;
  checking = busy = true;
  feedback = "Проверяю ход " + m.san + "…";
  draw();
  engine(new Chess(m.before), 10, (best) => {
    if (best.m?.san === m.san) return acceptMove();
    const after = new Chess(m.after);
    engine(after, 10, (res) => {
      if (best.score + res.score < 150 && !res.m?.san.includes("#"))
        return acceptMove();
      checking = false;
      feedback =
        "После " +
        m.san +
        " " +
        (res.m
          ? "соперник может сыграть " + res.m.san + " (" + reason(res.m) + ")."
          : "возникает ничья.") +
        " Проверьте другой ход.";
      draw();
      ground.setAutoShapes([{ orig: m.from, dest: m.to, brush: "red" }]);
    });
  });
}
function bot() {
  busy = !c.isGameOver() && c.turn() != side;
  draw();
  if (busy)
    engine(c, [2, 5, 9, 13][s.level], ({ m }) => {
      c.move(m.san);
      sound();
      s.game = c.history();
      save();
      busy = false;
      draw();
    });
}
function reason(m) {
  if (m.san.includes("#")) return "ставит мат";
  if (m.promotion) return "проводит пешку";
  if (m.captured)
    return (
      "забирает " +
      { p: "пешку", b: "слона", n: "коня", q: "ферзя", r: "ладью" }[
        m.captured
      ] +
      (m.san.includes("+") ? " с шахом" : "")
    );
  if (m.san.includes("+")) return "объявляет шах и вынуждает ответ";
  if (m.san.startsWith("O-O")) return "уводит короля из центра";
  let g = new Chess(m.after),
    targets = g
      .board()
      .flat()
      .filter(
        (p) =>
          p &&
          p.color != m.color &&
          p.type != "p" &&
          g.attackers(p.square, m.color).includes(m.to),
      );
  return targets.length
    ? "атакует " + targets.map((p) => p.square).join(" и ")
    : "улучшает позицию по оценке движка";
}
function analyze() {
  worker?.terminate();
  worker = null;
  busy = false;
  feedback = "";
  analysis = end(c);
  draw();
  if (!analysis)
    engine(c, 12, ({ score, m, reply }) => {
      let value = score * (c.turn() == "w" ? 1 : -1);
      analysis =
        "Оценка за белых " +
        (Math.abs(value) > 9000
          ? value > 0
            ? "мат белыми"
            : "мат чёрными"
          : (value / 100).toFixed(2)) +
        ". " +
        m.san +
        " " +
        reason(m) +
        (reply ? ". Возможный ответ " + reply : "") +
        ".";
      ground.setAutoShapes([{ orig: m.from, dest: m.to, brush: "green" }]);
      panel();
    });
}
function seek(i) {
  idx = Math.max(0, Math.min(review.length, i));
  c = new Chess(initial);
  review.slice(0, idx).forEach((m) => c.move(m));
  analyze();
}
function scan() {
  if (busy) return analyze();
  if (!review.length) {
    feedback = "Сначала загрузите партию или сделайте ходы.";
    return panel();
  }
  let g = new Chess(initial),
    prev,
    i = 0;
  info = [];
  busy = true;
  draw();
  function step() {
    feedback = "Проверено ходов " + i + " из " + review.length;
    panel();
    engine(g, 10, (res) => {
      if (prev?.m && prev.m.san != review[i - 1]) {
        let loss = prev.score + res.score;
        if (loss >= 80)
          info.push(
            B(
              "move" + (i - 1),
              Math.ceil(i / 2) +
                (i % 2 ? ". " : "... ") +
                review[i - 1] +
                " — " +
                (loss >= 200 ? "грубая ошибка" : "неточность") +
                ". Лучше " +
                prev.m.san +
                " (" +
                reason(prev.m) +
                ")." +
                (res.m ? " Ответ соперника " + res.m.san + "." : ""),
              "option",
            ),
          );
      }
      if (i == review.length || !res.m) {
        busy = false;
        feedback = "Проверка завершена. Ошибок найдено " + info.length;
        return draw();
      }
      prev = res;
      g.move(review[i++]);
      step();
    });
  }
  step();
}
function stats() {
  let total = Object.values(s.days).reduce((a, b) => a + b, 0),
    rows = Object.entries(s.scores).sort(
      ([, a], [, b]) => a[0] / a[1] - b[0] / b[1],
    );
  $("main").innerHTML =
    '<h1>Статистика</h1><div class="stats"><article><h2>' +
    I("trophy") +
    " " +
    s.rating +
    " · Учебный рейтинг</h2><p>Решено задач — " +
    total +
    " · Дней подряд — " +
    streak() +
    "</p><h3>Точность по темам</h3><p>Без ошибок и подсказок, от слабых тем к сильным</p>" +
    (rows
      .map(([k, [a, b]]) =>
        B(
          "topic" + k,
          themes[k] +
            " · " +
            a +
            " из " +
            b +
            " (" +
            Math.round((a / b) * 100) +
            "%)",
          "option",
        ),
      )
      .join("") || B("nav0", "Решить первую задачу", "primary")) +
    "<h3>Дебюты</h3>" +
    Object.entries(s.book)
      .map(([k, n]) => lessons[k][0] + " × " + n)
      .join("<br>") +
    "</article><section>" +
    daily() +
    "<article><h2>Достижения</h2>" +
    [
      [total, "Первая задача"],
      [day() >= 5, "Дневная цель"],
      [total >= 50, "50 решений"],
      [Object.keys(s.book).length, "Знаток дебютов"],
      [
        Object.keys(s.days).some((d) =>
          [1, 2].every((i) => {
            let t = new Date(d + "T12:00");
            t.setDate(t.getDate() - i);
            return s.days[t.toLocaleDateString("sv-SE")];
          }),
        ),
        "Три дня подряд",
      ],
    ]
      .map(
        ([a, b]) =>
          '<p class="' +
          (a ? "won" : "") +
          '">' +
          I(a ? "trophy" : "star") +
          " " +
          b +
          "</p>",
      )
      .join("") +
    "</article></section></div>";
  icons();
}
function choose() {
  let list =
    mode == 1
      ? Object.keys(lessons)
      : [
          "",
          ...Object.keys(themes).filter(
            (k) => k.endsWith("Endgame") == (mode == 2),
          ),
        ];
  modal(
    mode == 1 ? "Выберите дебют" : "Темы задач",
    (mode == 1
      ? B(
          "reverse",
          "Сменить цвет · сейчас " + (side == "w" ? "белые" : "чёрные"),
          "secondary",
        )
      : "<p>Сложность подбирается по вашему рейтингу и результатам.</p>") +
      list
        .map((k) =>
          B(
            "pick" + k,
            mode == 1 ? lessons[k][0] : themes[k] || "Все темы",
            "option " +
              ((mode == 1 ? s.opening : filter) == k ? "current" : ""),
          ),
        )
        .join(""),
  );
}
document.addEventListener("pointerdown", () => {
  ctx ??= new AudioContext();
  ctx.resume();
});
document.onclick = (e) => {
  let id = e.target.closest("button")?.dataset.id;
  if (!id) return;
  if (id.startsWith("path:save")) {
    for (let field of document.querySelectorAll(".entry input"))
      if (!field.reportValidity()) return;
  }
  $("dialog").close();
  if (id.startsWith("path:")) return course.act(id.slice(5));
  if (id.startsWith("nav")) return page(+id.at(-1));
  if (id.startsWith("move")) return seek(+id.slice(4));
  if (id.startsWith("promote")) return play(...pending, id.at(-1));
  if (id.startsWith("topic")) {
    filter = id.slice(5);
    mode = filter.endsWith("Endgame") ? 2 : 0;
    return page();
  }
  if (id.startsWith("pick")) {
    if (mode == 1) {
      s.opening = id.slice(4);
      s.bookSide = null;
      save();
    } else filter = id.slice(4);
    return page();
  }
  switch (id) {
    case "home":
      filter = "";
      page(0);
      break;
    case "choose":
      choose();
      break;
    case "reverse":
      s.bookSide = side == "w" ? "b" : "w";
      save();
      page();
      break;
    case "flip":
      flip = !flip;
      draw();
      break;
    case "sound":
      s.sound = !s.sound;
      save();
      sound();
      $(".tools button").innerHTML = I(s.sound ? "volume-2" : "volume-x");
      icons();
      break;
    case "settings":
      modal(
        "Настройки доски",
        '<p>Цвет полей</p><select id="theme">' +
          ["sage", "wood", "blue"]
            .map(
              (v, i) =>
                '<option value="' +
                v +
                '" ' +
                (v == s.theme ? "selected" : "") +
                ">" +
                ["Шалфей", "Орех", "Океан"][i] +
                "</option>",
            )
            .join("") +
          '</select><p><label><input id="show" type="checkbox" ' +
          (!s.hide ? "checked" : "") +
          "> Показывать доступные ходы</label></p>" +
          B("apply", "Сохранить", "primary"),
      );
      break;
    case "apply":
      s.theme = $("#theme").value;
      s.hide = !$("#show").checked;
      save();
      draw();
      break;
    case "hint":
      if (busy) return;
      dirty = true;
      if (mode !== 1) {
        course.record(task[0], false);
        save();
      }
      hint++;
      let m = expected();
      feedback =
        hint > 1
          ? "Сыграйте " + m.san
          : mode == 1
            ? "Начните с поля " + m.from
            : tips[task[4]] || "Проверьте шахи и поля отхода короля.";
      ground.setAutoShapes([
        { orig: m.from, dest: hint > 1 ? m.to : undefined, brush: "green" },
      ]);
      panel();
      break;
    case "skip":
      if (busy) return;
      dirty = true;
      while (pos < line.length) c.move(line[pos++]);
      finish(true);
      break;
    case "next":
      page();
      break;
    case "change":
      page(3);
      break;
    case "commit":
      acceptMove();
      break;
    case "guard":
      s.guard = !s.guard;
      save();
      page(3);
      break;
    case "new":
      modal(
        "Новая партия",
        '<p>Цвет фигур</p><select id="side"><option value="w">Белые</option><option value="b" ' +
          (s.side == "b" ? "selected" : "") +
          '>Чёрные</option></select><p>Уровень Stockfish</p><select id="level">' +
          ["Новичок", "Любитель", "Клубный", "Мастер"]
            .map(
              (v, i) =>
                "<option " +
                (s.level == i ? "selected" : "") +
                ">" +
                v +
                "</option>",
            )
            .join("") +
          "</select><p>Текущая партия будет заменена.</p>" +
          B("start", "Начать", "primary"),
      );
      break;
    case "start":
      s.level = $("#level").selectedIndex;
      s.side = $("#side").value;
      s.game = [];
      save();
      page();
      break;
    case "undo":
      if (candidate) return page(3);
      if (s.game.length > (side == "b" ? 1 : 0)) {
        s.game.splice(busy ? -1 : -2);
        save();
        page();
      }
      break;
    case "review":
      initial = undefined;
      review = s.game.slice();
      page(4);
      break;
    case "prev":
      seek(idx - 1);
      break;
    case "forward":
      seek(idx + 1);
      break;
    case "scan":
      scan();
      break;
    case "import":
      modal(
        "Загрузить партию",
        '<textarea placeholder="1. e4 e5 2. Nf3 Nc6"></textarea><input type="file" accept=".pgn,.txt"><p id="err"></p>' +
          B("load", "Загрузить", "primary"),
      );
      $("input").onchange = async (e) => {
        $("textarea").value = await e.target.files[0].text();
      };
      break;
    case "load":
      try {
        let g = new Chess();
        g.loadPgn($("textarea").value.trim());
        let h = g.history();
        if (!h.length) throw Error();
        initial = g.history({ verbose: true })[0].before;
        review = h;
        page();
      } catch {
        $("#err").textContent = "Не удалось прочитать партию. Проверьте PGN.";
        $("dialog").showModal();
      }
      break;
  }
};
window.addEventListener("hashchange", () =>
  page(location.hash === "#700" ? 6 : 0),
);
page(location.hash === "#700" ? 6 : 0);
function fit() {
  document.documentElement.style.setProperty(
    "--unit",
    8 / devicePixelRatio + "px",
  );
}
fit();
window.addEventListener("resize", fit);
