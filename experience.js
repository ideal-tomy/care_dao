import { importCare20 } from "./care20.js";
import { quantity } from "./contributions.js";
import { outcomes, staff } from "./care-history.js";
import {
  initial,
  examples,
  defaults,
  categories,
  history,
  eligible,
  visible,
  grantsAt,
  record,
  balance,
  post,
} from "./journal.js";
const base = importCare20(
  ...(await Promise.all(
    ["seed", "assets"].map(async (file) =>
      (await fetch("/docs/roi-simulator/data/demo/" + file + ".json")).json(),
    ),
  )),
);
const key = "care-dao-stage-journal-1",
  root = document.querySelector("#app");
let s = JSON.parse(sessionStorage.getItem(key)) || initial(base);
const screens = {
  F1: "ホーム",
  F2: "日記",
  F3: "チャット",
  F4: "ねぎらい",
  F5: "記録を作成",
  F6: "ポイント",
  F7: "家族に贈る",
  F8: "サービス利用",
  C1: "ダッシュボード",
  C2: "確認待ち",
  C3: "世帯管理",
  C4: "貢献分析",
  C5: "還元管理",
  C6: "ルール設計",
  C7: "記録の確認",
  C8: "個人の履歴",
  C9: "後日の記録",
  C10: "提案と合意",
};
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const uid = () => crypto.randomUUID(),
  person = (id) => base.people.find((p) => p.id === id),
  name = (id) => person(id)?.name.split(" ").at(-1) + "さん",
  who = (id) => (person(id) ? name(id) : id);
const narrow = matchMedia("(max-width:900px)");
let actions = [],
  notice = "",
  error = "",
  focus = "",
  last = "",
  motion = "";
const act = (fn) => actions.push(fn) - 1;
const btn = (label, fn, cls = "", off = false) =>
  `<button class="${cls}" data-action="${act(fn)}" ${off ? "disabled" : ""}>${label}</button>`;
const main = (label, fn, off) => btn(label, fn, "primary", off);
const select = (title, values, current, fn, labels = values) =>
  `<select aria-label="${title}" data-change="${act(fn)}">${values.map((v, i) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(labels[i])}</option>`).join("")}</select>`;
const field = (title, obj, k, type = "text", hint = "") =>
  `<label>${title}<${type === "area" ? "textarea" : 'input type="' + type + '"'} placeholder="${hint}" data-input="${act((v) => (obj[k] = v))}" ${type === "area" ? ">" + esc(obj[k]) + "</textarea>" : 'value="' + esc(obj[k]) + '">'} </label>`;
const rows = (list, fn, empty = "まだありません") =>
  list.map(fn).join("") || `<small>${empty}</small>`;
const line = (x) => `<div class="line">${x}</div>`;
const bar = (n, max) =>
  `<div class="track"><i style="width:${(100 * n) / (max || 1)}%"></i></div>`;
const statuses = ["未確認", "保留", "記録済み", "対象外"];
function changeHouse(i) {
  s.trail = [];
  s.allQueue = false;
  s.outcome = null;
  Object.assign(s, {
    h: i,
    user: defaults[i],
    f: "F1",
    c: "C1",
    draft: null,
    id: null,
    target: null,
    filter: "",
    date: "",
    detail: null,
    confirm: null,
    channel: 0,
    chat: "",
    excerpt: null,
    analysis: null,
    show: null,
    letter: "",
    reason: "",
    diaryDay: "",
  });
}
function go(id, remember = true) {
  const previous = id.startsWith("F") ? s.f : s.c;
  if (remember && id !== previous) {
    const trail = (s.trail ??= []);
    trail.push({ id: previous, h: s.h, user: s.user, event: s.id });
    if (trail.length > 30) trail.shift();
  }
  const family = id.startsWith("F");
  s[family ? "f" : "c"] = id;
  if (s.pane || narrow.matches) s.pane = family ? 1 : 2;
  if (id === "F5" && !s.draft) draft("写真");
  if (id === "F4")
    grantsAt(s)
      .filter((g) => g.kind === "感謝" && g.person === s.user)
      .forEach((g) => (g.read = true));
  if (family && s.confirm && (s.confirm.to === "家事代行" ? "F8" : "F7") !== id)
    s.confirm = null;
  focus = family ? "phone" : "team";
}
function draft(medium, r) {
  s.excerpt = null;
  s.draft = r
    ? { ...r }
    : {
        medium,
        text: examples[s.h],
        author: s.user,
        person: s.h === 2 ? "XF10" : s.user,
        day: s.day,
        share: 0,
      };
  go("F5");
}
function saveEntry() {
  const d = s.draft;
  if (!d.text.trim() || d.day > s.day)
    throw Error("日付と本文を確認してください");
  const old = s.items.find((r) => r.id === d.id);
  if (old?.shared || d.author !== s.user) throw Error("編集できません");
  const r = {
    ...d,
    id: d.id || uid(),
    household: base.households[s.h].id,
    recipient: base.households[s.h].recipientId,
    created: d.created || s.day,
    shared: d.share ? s.day : 0,
    status: "未確認",
    tags: [categories[[2, 1, 0, 0, 2][s.h]]],
    minutes: 10,
  };
  if (old) s.items.splice(s.items.indexOf(old), 1);
  s.items.unshift(r);
  if (r.shared) {
    s.id = r.id;
    motion = "new";
    s.allQueue = false;
    s.c = "C2";
    s.filter = "未確認";
    s.date = "";
    s.reason = "";
    s.letter = "";
  }
  s.draft = null;
  s.diaryDay = "";
  s.detail = r.id;
  go("F2");
  notice = r.shared ? "橋本さんに共有しました" : "自分だけに保存しました";
}
function media(r) {
  if (r.medium === "写真")
    return `<img src="/demo/park.svg" alt="公園で一緒に過ごす二人のイラスト">`;
  if (["動画", "音声"].includes(r.medium))
    return `<${r.medium === "動画" ? "video" : "audio"} controls src="/demo/${r.medium === "動画" ? "walk.webm" : "birds.wav"}"></${r.medium === "動画" ? "video" : "audio"}><small>公園の${r.medium}見本</small>`;
  return "";
}
function render() {
  actions = [];
  const { h, user, day, f, c } = s,
    home = base.households[h],
    recipient = name(home.recipientId),
    family = base.people
      .filter((p) => p.household === home.id && p.role === "家族")
      .map((p) => p.id);
  const shared = visible(s),
    local = shared.filter((r) => r.household === home.id),
    mine = s.items.filter(
      (r) =>
        r.author === user &&
        (r.created || r.day) <= day &&
        r.day <= day &&
        !r.source,
    ),
    grants = grantsAt(s);
  const support = quantity(grants, "支援"),
    thanks = grants.filter((g) => g.kind === "感謝" && g.person === user),
    unread = thanks.filter((g) => !g.read).length;
  const status = (r) =>
    r.decided > day
      ? "未確認"
      : grants.some((g) => g.event === r.id && g.kind === "支援")
        ? "記録済み"
        : r.status === "記録済み"
          ? "未確認"
          : r.status;
  const pending = local.filter((r) => status(r) === "未確認"),
    current = local.find((r) => r.id === s.id) || pending[0] || local[0];
  const selected = family.includes(s.target) ? s.target : user;
  const tx = s.transactions.filter((t) => t.day <= day),
    wallet = balance(s, user);
  const messages = s.messages.filter(
    (m) => m.channel && m.h === h && m.day <= day,
  );
  const open = (r) => {
    if (r.household !== home.id)
      changeHouse(base.households.findIndex((x) => x.id === r.household));
    if (s.letterId !== r.id) s.letter = "";
    s.id = r.id;
    s.reason = r.decided <= day ? r.reason || "" : "";
    s.letterId = r.id;
    go("C7");
  };
  const pick = (p) => {
    s.target = p;
    go("C8");
  };
  const queue = (filter = "", all = false) => {
    s.allQueue = all;
    s.filter = filter;
    s.date = "";
    go("C2");
  };
  const diary = (r) => {
    s.detail = r.id;
    s.diaryDay = "";
    go("F2");
  };
  const people = (label, ids, value, fn) =>
    select(label, ids, value, fn, ids.map(name));
  const houseSelect = () =>
    select(
      "シナリオ",
      base.households.map((_, i) => i),
      h,
      (v) => changeHouse(+v),
      base.households.map((x) => x.name),
    );
  const dates = (v, fn) =>
    select(
      "日付",
      ["", ...Array.from({ length: day }, (_, i) => i + 1)],
      v || "",
      (x) => fn(Number(x)),
      [
        "全日",
        ...Array.from({ length: day }, (_, i) => "12月" + (i + 1) + "日"),
      ],
    );
  const money = (t) =>
    line(
      `<b>${t.day ? "12/" + t.day : "11/30"}　${who(t.from)} → ${who(t.to)}　${t.amount} pt</b><small>${esc(t.note)} ・ ${t.id}${t.fund ? " ／ 原資 " + t.fund : ""}${t.reverse ? " ／ 訂正元 " + t.reverse : ""}</small>`,
    );
  const own = tx.filter((t) => [t.to, t.from].includes(user));
  const past =
    day <
    Math.max(
      ...s.transactions.map((t) => t.day),
      ...s.proposals.flatMap((p) => [p.day, ...(p.voteDays || [])]),
      ...s.items.map((x) => x.visit?.day || 0),
      ...s.grants
        .filter((g) => g.at.startsWith("2026-12"))
        .map((g) => +g.at.slice(8, 10)),
    );
  const visit = (r) => (r.visit?.day <= day ? r.visit : null);
  const preview = (r) =>
    line(
      btn(`12月${r.day}日　${r.medium} ›`, () => diary(r), "link") +
        `<small>${r.shared && r.shared <= day ? "橋本さんと共有 ・ " + (status(r) === "未確認" ? "確認中" : status(r)) : "自分だけ"}</small><p>${esc(r.text)}</p>${r.decided <= day && ["保留", "対象外"].includes(status(r)) ? "<small>" + esc(r.reason) + "</small>" : ""}`,
    );
  function phone() {
    switch (f) {
      case "F1":
        return `<small>12月${day}日　${home.name}</small><h1>${recipient}の今日</h1>${media({ medium: "写真" })}<h2>日記を残す</h2><div class="grid">${["写真", "音声", "動画", "文章"].map((m, i) => btn(icon(i + 10) + m, () => draft(m))).join("")}</div><h2>お知らせ</h2>${btn(unread ? "ねぎらい 新着 " + unread : "ねぎらいを見る ›", () => go("F4"), "link")}<h2>最近の日記</h2>${rows(mine.slice(0, 1), preview)}`;
      case "F2":
        return (
          dates(s.diaryDay, (v) => (s.diaryDay = v)) +
          rows(
            mine
              .filter((r) => !s.diaryDay || r.day === s.diaryDay)
              .sort(
                (a, b) =>
                  (b.id === s.detail) - (a.id === s.detail) || b.day - a.day,
              ),
            (r) =>
              preview(r) +
              (s.detail === r.id
                ? media(r) +
                  (visit(r) ? line("その後 ・ " + esc(visit(r).result)) : "")
                : "") +
              (!r.shared ? btn("編集・報告する", () => draft("", r)) : ""),
          )
        );
      case "F5": {
        const d = s.draft;
        return (
          media(d) +
          `<small>記録者　${name(user)}　／　${recipient}</small>` +
          select(
            "記録日",
            Array.from({ length: day }, (_, i) => i + 1),
            d.day,
            (v) => (d.day = +v),
            Array.from({ length: day }, (_, i) => "12月" + (i + 1) + "日"),
          ) +
          field("日記の本文", d, "text", "area") +
          "<label>実施者" +
          people("実施者", family, d.person, (v) => (d.person = v)) +
          "</label><label>共有先" +
          select("共有先", [0, 1], d.share, (v) => (d.share = +v), [
            "自分だけ",
            "橋本さん（ケアチーム）",
          ]) +
          "</label>" +
          main(d.share ? "橋本さんに共有する" : "自分だけに保存", saveEntry)
        );
      }
      case "F3": {
        const channel = s.channel || 0,
          msg = h ? examples[h] : "通院の予約を取りました。金曜の午前です。",
          sender = h ? defaults[h] : "XF02";
        return (
          select(
            "会話先",
            [0, 1],
            channel,
            (v) => {
              s.channel = +v;
              s.excerpt = null;
              s.chat = "";
            },
            ["家族", "ケアマネージャーと話す"],
          ) +
          (!channel
            ? `<small>${name(sender)}</small><blockquote>${msg}</blockquote>${btn("ありがとう", () => (s.chat = "ありがとう！"))}${btn(
                "支援候補にする",
                () => {
                  draft("文章");
                  s.draft.text = msg;
                  s.draft.person = sender;
                },
              )}${btn(
                "予定追加",
                () => {
                  s.plans.push({ h, msg, day });
                },
                "",
                s.plans.some((p) => p.h === h),
              )}${rows(
                s.plans.filter((p) => p.h === h && p.day <= day),
                (p) => line("予定 ・ " + p.msg),
                "",
              )}`
            : "") +
          rows(
            s.messages.filter(
              (m) => m.h === h && m.channel === channel && m.day <= day,
            ),
            (m) =>
              `<small>${name(m.user)}</small><blockquote>${esc(m.text)}</blockquote>`,
            "",
          ) +
          (s.excerpt
            ? line(
                (channel ? "橋本さん" : "家族") + "へ ・ " + esc(s.excerpt),
              ) +
              btn("編集", () => (s.excerpt = null)) +
              main("送信する", () => {
                s.messages.push({
                  id: uid(),
                  user,
                  h,
                  channel,
                  day,
                  text: s.excerpt,
                });
                if (channel) s.c = "C1";
                s.chat = "";
                s.excerpt = null;
              })
            : field("メッセージ", s, "chat", "area", "ここに入力") +
              main("宛先と内容を確認", () => {
                if (!s.chat?.trim()) throw Error("本文を入力してください");
                s.excerpt = s.chat;
              }))
        );
      }
      case "F4":
        return (
          rows(
            thanks,
            (g) => {
              const r = local.find((x) => x.id === g.event);
              return `<blockquote><b>橋本さんから、ありがとう</b><p>${esc(g.message)}</p><small>${r.tags.join("・")}を確認</small>${r.author === user ? btn("12月" + r.day + "日の日記を見る", () => diary(r), "link") : esc(r.text)}</blockquote>`;
            },
            "ねぎらいはまだありません",
          ) +
          `<h2>支え合いポイント</h2>${own
            .filter((t) => t.from === "支援基金")
            .map((t) => "<small>" + esc(t.note) + "</small>")
            .join(
              "",
            )}<strong>${wallet} pt</strong>${main("履歴と使い方を見る", () => go("F6"))}`
        );
      case "F6":
        return `<strong>${wallet} pt</strong>${main("家族に贈る", () => {
          s.gift = {
            to: family.find((p) => p !== user),
            amount: wallet,
            note: "いつもありがとう。少し休んでね。",
          };
          go("F7");
        })}${btn("サービス利用", () => go("F8"))}<h2>履歴</h2>${rows(own.slice().reverse(), money)}`;
      case "F7":
      case "F8": {
        const gift = f === "F7",
          g = (s.gift ??= {
            to: family.find((p) => p !== user),
            amount: wallet,
            note: "",
          });
        const t = s.confirm,
          amount = gift ? +g.amount : 300;
        const booked = own.find(
          (x) => x.to === "家事代行" && !tx.some((b) => b.reverse === x.id),
        );
        const reasonFor = (amount) =>
          h
            ? "小川家のみ対象です"
            : past
              ? "最新の日時に進めてください"
              : !gift && booked
                ? "予約済み ・ " + booked.note
                : wallet < amount
                  ? "残高が不足しています"
                  : !Number.isSafeInteger(amount) || amount <= 0
                    ? "1以上の整数を入力してください"
                    : "";
        const reason = reasonFor(amount);
        return (
          `<b>${name(user)}　残高 ${wallet} pt</b>` +
          (t
            ? line(
                `${who(t.to)}　${t.amount} pt<p>${esc(t.note)}</p>残高は ${wallet - t.amount} pt になります`,
              ) +
              btn("戻る", () => (s.confirm = null)) +
              main(gift ? "譲渡を確定" : "予約を確定", () => {
                post(s, t);
                s.confirm = null;
                s.gift = null;
                go("F6");
                notice = gift ? "贈りました" : "予約しました ・ " + t.note;
              })
            : (gift
                ? "<label>贈る相手" +
                  people(
                    "贈る相手",
                    family.filter((p) => p !== user),
                    g.to,
                    (v) => (g.to = v),
                  ) +
                  "</label>" +
                  field("ポイント数", g, "amount", "number") +
                  field("一言", g, "note", "area")
                : "<h2>家事代行　300 pt</h2>" +
                  select(
                    "利用日",
                    ["12月26日 10時", "12月28日 14時"],
                    s.schedule || "12月26日 10時",
                    (v) => (s.schedule = v),
                  )) +
              `<small role="alert">${reason}</small>` +
              main(
                "内容を確認",
                () => {
                  const amount = gift ? +g.amount : 300;
                  const issue = reasonFor(amount);
                  if (issue) throw Error(issue);
                  s.confirm = {
                    id: uid(),
                    from: user,
                    to: gift ? g.to : "家事代行",
                    amount,
                    note: gift ? g.note : s.schedule || "12月26日 10時",
                  };
                },
                (!!reason && !gift) || !!h,
              ))
        );
      }
    }
  }

  const confirmed = local.filter((r) => status(r) === "記録済み");
  const inspect = (r) =>
    line(
      btn(
        `${status(r) === "未確認" ? "新着 ・ " : ""}12/${r.day}　${name(r.person)}　${status(r)} ›`,
        () => open(r),
        "link",
      ) + `<small>${esc(r.text)}</small>`,
    );
  const counts = eligible(s.level),
    cost = new Set(counts.map((r) => r.person)).size * s.cap;
  const edit = () => {
    s.proposal = null;
    s.show = null;
  };
  const proposal = s.proposals.find((p) => p.id === s.proposal && p.day <= day);
  const votesAt = (p) =>
    p.votes.map((v, i) => (p.voteDays?.[i] > day ? "" : v));
  const outcome = (p) =>
    votesAt(p).includes("反対")
      ? "否決"
      : votesAt(p).includes("再検討")
        ? "再検討"
        : votesAt(p).every((v) => v === "賛成")
          ? "1月1日 適用予定"
          : "合意待ち";
  const choices = ["直接介助", "＋ 手配・調整", "＋ 日常の気遣い"];
  const detail = (r, nov) =>
    nov
      ? line(
          `11/${r.day}　${r.text} ・ ${r.minutes}分<small>${r.id}　橋本さん確認済み</small>`,
        )
      : inspect(r);
  function team() {
    const r = current;
    switch (c) {
      case "C1": {
        const all = shared.filter((x) => status(x) === "未確認");
        return `<div class="stats">${[
          ["担当世帯", base.households.length],
          ["参加家族", base.people.filter((p) => p.role === "家族").length],
          ["確認待ち", all.length],
          ["12月の支援", support],
        ]
          .map(([title, n], i) =>
            btn(`${title}<strong>${n}</strong>`, () => {
              if (i === 3) {
                s.analysis = { all: true };
                go("C4");
              } else if (i === 2) {
                queue("未確認", true);
              } else go("C3");
            }),
          )
          .join(
            "",
          )}</div>${rows(messages, (m) => line("チャット ・ " + name(m.user) + "　" + esc(m.text)), "")}<h2>新着　${home.name}</h2>${rows(pending, inspect, "新着はありません")}<h2>支援の内訳</h2>${rows(family, (p) => line(btn(name(p) + "　" + confirmed.filter((x) => x.person === p).length + "件 ›", () => pick(p), "link")))}${btn("分担の相談を見る", () => go("C3"))}`;
      }
      case "C2":
        return (
          select(
            "絞り込み世帯",
            [-1, ...base.households.map((_, i) => i)],
            s.allQueue ? -1 : h,
            (v) => {
              s.allQueue = +v === -1;
              if (+v >= 0 && +v !== h) {
                changeHouse(+v);
                go("C2");
              }
            },
            ["全世帯", ...base.households.map((x) => x.name)],
          ) +
          dates(s.date, (v) => (s.date = v)) +
          select(
            "状態",
            ["", ...statuses],
            s.filter || "",
            (v) => (s.filter = v),
            ["全状態", ...statuses],
          ) +
          rows(
            (s.allQueue ? shared : local)
              .filter(
                (x) =>
                  (!s.filter || status(x) === s.filter) &&
                  (!s.date || x.day === s.date),
              )
              .sort(
                (a, b) =>
                  (status(b) === "未確認") - (status(a) === "未確認") ||
                  b.day - a.day,
              ),
            inspect,
            "該当する記録はありません",
          )
        );
      case "C3":
        return rows(
          base.households,
          (x, i) =>
            `<section><h2>${x.name}　${name(x.recipientId)}</h2><p>${["公園に行きたい ・ 通院の付き添いを分担", "自宅で過ごしたい ・ 遠隔の手配を相談", "買い物を続けたい ・ 同行者の交代", "夜は静かに休みたい ・ 夜間の見守りを交代", "散歩を続けたい ・ 翌日の疲れを確認"][i]}</p><small>次回相談　12月24日</small>${base.people
              .filter((p) => p.household === x.id && p.role === "家族")
              .map((p) =>
                btn(
                  name(p.id) + " ・ " + p.relationship,
                  () => {
                    if (i !== h) changeHouse(i);
                    pick(p.id);
                  },
                  "link",
                ),
              )
              .join("")}</section>`,
        );
      case "C4":
      case "C8": {
        const solo = c === "C8",
          a = solo ? { p: selected } : (s.analysis ??= {}),
          nov = a.month === 11;
        const data = (
          nov ? history : shared.filter((x) => status(x) === "記録済み")
        ).filter(
          (x) =>
            (a.all || x.household === home.id) &&
            (!a.p || x.person === a.p) &&
            (!a.tag ||
              (nov ? categories[x.level] === a.tag : x.tags.includes(a.tag))),
        );
        const total = (list) => list.reduce((n, x) => n + x.minutes, 0);
        return (
          (solo
            ? `<h2>${name(selected)} ・ ${person(selected).relationship}　${person(selected).residence}</h2>${rows(
                grants.filter(
                  (g) => g.person === selected && g.kind === "感謝",
                ),
                (g) => line("感謝 ・ " + esc(g.message)),
                "",
              )}${rows(
                data.filter((x) => visit(x)),
                (x) => line("後日の変化 ・ " + esc(visit(x).result)),
                "",
              )}`
            : select(
                "期間",
                [12, 11],
                a.month || 12,
                (v) => {
                  a.month = +v;
                  a.expand = null;
                },
                ["12月", "11月（小川家）"],
              ) +
              select(
                "対象世帯",
                [-1, ...base.households.map((_, i) => i)],
                a.all ? -1 : h,
                (v) => {
                  if (+v >= 0 && +v !== h) changeHouse(+v);
                  s.analysis = { month: a.month, all: +v === -1 };
                  go("C4");
                },
                ["全世帯", ...base.households.map((x) => x.name)],
              ) +
              select("人", ["", ...family], a.p || "", (v) => (a.p = v), [
                "全員",
                ...family.map(name),
              ]) +
              select(
                "分類",
                ["", ...categories],
                a.tag || "",
                (v) => (a.tag = v),
                ["全分類", ...categories],
              )) +
          `<h2>${data.length}件　${total(data)}分</h2><small>記録がない期間の支援は未確認です。時間は見本の目安です。</small>${categories
            .map((tag) => {
              const list = data.filter((x) =>
                nov ? categories[x.level] === tag : x.tags.includes(tag),
              );
              return btn(
                tag + "　" + list.length + "件" + bar(list.length, data.length),
                () => {
                  if (solo) {
                    s.analysis = { p: selected, tag };
                    go("C4");
                  } else a.tag = a.tag === tag ? "" : tag;
                },
                "wide",
              );
            })
            .join("")}<h2>推移</h2>${[1, 11, 21]
            .map((start) => {
              const part = data.filter(
                (x) => x.day >= start && x.day < start + 10,
              );
              return start > (nov ? 30 : day)
                ? ""
                : line(
                    start +
                      "日〜　" +
                      part.length +
                      "件　" +
                      total(part) +
                      "分",
                  );
            })
            .join("")}<h2>根拠</h2>${rows(
            [...data].sort((x, y) => y.day - x.day),
            (x) =>
              nov
                ? detail(x, true)
                : line(
                    btn(
                      "12/" +
                        x.day +
                        "　" +
                        name(x.person) +
                        " ・ " +
                        esc(x.text),
                      () => {
                        if (x.household !== home.id)
                          changeHouse(
                            base.households.findIndex(
                              (b) => b.id === x.household,
                            ),
                          );
                        open(x);
                      },
                      "link",
                    ),
                  ),
          )}`
        );
      }
      case "C5":
        return h
          ? "この世帯の付与はまだありません"
          : `<p>支援基金　11月付与 ${tx[0].amount} pt</p>${family.map((p) => line(name(p) + "　" + balance(s, p) + " pt")).join("")}<h2>利用済み ${balance(s, "家事代行")} pt ・ 予約 ${tx.filter((t) => t.to === "家事代行" && !tx.some((b) => b.reverse === t.id)).length}件</h2><small>残高と利用の合計　${family.reduce((n, p) => n + balance(s, p), 0) + balance(s, "家事代行")} pt</small>${rows(
              tx,
              (t) =>
                money(t) +
                (t.day && !t.reverse && !tx.some((x) => x.reverse === t.id)
                  ? btn(
                      s.correct === t.id ? "反対取引を確定" : "訂正を確認",
                      () => {
                        if (s.correct !== t.id) {
                          s.correct = t.id;
                          return;
                        }
                        post(s, {
                          id: uid(),
                          from: t.to,
                          to: t.from,
                          amount: t.amount,
                          reverse: t.id,
                          note: "訂正",
                        });
                        s.correct = null;
                      },
                      "link",
                      balance(s, t.to) < t.amount,
                    )
                  : ""),
            )}`;
      case "C6":
      case "C10": {
        if (h) return "この世帯には11月の比較用記録がありません。";
        const comparison = `<small>小川家　11月1日〜30日　／　確定分のみ ・ 保留は除外</small><h2>どこまでを支援に含めますか？</h2>${choices
          .map((label, i) =>
            btn(
              label,
              () => {
                if (i !== s.level) {
                  motion = "bars";
                  s.level = i;
                  edit();
                }
              },
              i === s.level ? "active" : "",
            ),
          )
          .join(
            "",
          )}<section><b>直接介助との比較</b><b class="sum">合計 ${counts.length}件</b><small>${["付き添いなどの直接介助", "直接介助と手配・調整", "手配・調整に加え、会話や希望の聞き取りも対象"][s.level]}</small>${[
          "XF01",
          "XF02",
          "XF04",
          "XF03",
        ]
          .map((p) => {
            const n = eligible(0).filter((x) => x.person === p).length,
              list = counts.filter((x) => x.person === p),
              diff = list.filter((x) => x.level);
            return (
              btn(
                `${name(p)}<span class="sum">${n} → ${list.length}件（＋${diff.length}）</span>${bar(list.length, Math.max(...family.map((id) => counts.filter((x) => x.person === id).length)))}`,
                () => (s.show = s.show === p ? null : p),
                "wide",
              ) +
              (s.show === p
                ? rows(diff, (x) => detail(x, true), "追加はありません")
                : "")
            );
          })
          .join(
            "",
          )}${btn("花さんの内訳　" + (s.show === "XF03" ? "閉じる −" : "確認する ＋"), () => (s.show = s.show === "XF03" ? null : "XF03"), "warm")}</section><p>対象者に定額で支給　上限 ${select(
          "上限",
          [200, 300, 500],
          s.cap,
          (v) => {
            s.cap = +v;
            edit();
          },
          ["200 pt", "300 pt", "500 pt"],
        )}</p><small>必要額 ${cost} pt ／ 原資 1,200 pt　${cost > 1200 ? "原資を超えています" : "試算のみ ・ 残高は変わりません"}</small>`;
        if (c === "C6")
          return (
            comparison +
            main("この条件で提案内容を確認", () => go("C10"), cost > 1200)
          );
        return `<h2>橋本さんの提案</h2><p>日常の支えも記録に残せるよう、対象を見直します。</p>直接介助 → ${choices.slice(0, s.level + 1).join(" ")}<p>${eligible(0).length}件 → ${counts.length}件 ・ ${cost} pt　翌年1月1日から</p>${btn("条件を編集", () => go("C6"), "link")}${
          !proposal
            ? main(
                "提案する",
                () => {
                  s.proposal = uid();
                  s.proposals.push({
                    id: s.proposal,
                    author: staff,
                    day,
                    level: s.level,
                    cap: s.cap,
                    voters: ["XF01", staff],
                    voteDays: [],
                    votes: ["", ""],
                  });
                },
                cost > 1200 || past,
              )
            : ["家族代表（理恵さん）", "ケアチーム（橋本さん）"]
                .map((role, i) =>
                  line(
                    role +
                      "　" +
                      (votesAt(proposal)[i] ||
                        ["賛成", "再検討", "反対"]
                          .map((v) =>
                            btn(
                              v,
                              () => {
                                proposal.votes[i] = v;
                                proposal.voteDays[i] = day;
                              },
                              "",
                              past,
                            ),
                          )
                          .join("")),
                  ),
                )
                .join("")
        }<h2>提案履歴</h2>${rows(
          s.proposals.filter((p) => p.day <= day),
          (p) =>
            line(
              "12/" +
                p.day +
                "　" +
                choices[p.level] +
                "　" +
                p.cap +
                " pt　" +
                outcome(p) +
                " ・ " +
                votesAt(p)
                  .map((v) => v || "未投票")
                  .join(" ／ "),
            ),
        )}`;
      }
      case "C7": {
        if (!r) return "確認する記録がありません";
        const done = status(r) === "記録済み",
          sent = grants.some((g) => g.event === r.id && g.kind === "感謝");
        const park =
          !h &&
          r.text.includes("公園") &&
          r.text.includes("またここに行きたいね");
        const letter = park
          ? "千代さんがまた公園に行きたいと思っていると知ることができました。次の訪問でお話を聞いてみますね。"
          : "様子を教えてくださり、ありがとうございます。次の訪問でお話を伺います。";
        if (s.letterId !== r.id || s.letter === "") {
          s.letterId = r.id;
          s.letter = letter;
        }
        return `<small>12/${r.day}　記録者 ${name(r.author)}　／　実施者 ${name(r.person)}</small><blockquote>${esc(r.text)}</blockquote>${["写真", "動画", "音声"].includes(r.medium) ? "<details><summary>添付を開く</summary>" + media(r) + "</details>" : ""}<h2>本人の言葉</h2>${park ? "「またここに行きたいね」" : "本人への聞き取りは未確認"}<h2>職員の所見</h2>${park ? "訪問記録 ・ 千代さんと公園の写真を確認。次回は外出の希望を伺う。" : "共有された内容を次の訪問で確認する。"}<small>根拠　${r.medium} ・ ${r.source || "12月" + r.day + "日の日記"}</small><h2>支援候補（AI見本）</h2>${categories.map((tag) => btn((r.tags.includes(tag) ? "✓ " : "") + tag, () => (r.tags = r.tags.includes(tag) ? r.tags.filter((t) => t !== tag) : [...r.tags, tag]), r.tags.includes(tag) ? "active" : "", done)).join("")}<p>担当全体の支援 <b id="confirmed">${support}件</b>　今回の感謝 ${Number(sent)}件</p>${
          done
            ? line("橋本さんが記録済み") +
              (sent
                ? "お礼を送信済み"
                : field("お礼の文面", s, "letter", "area") +
                  main(
                    "お礼を送る",
                    () => {
                      record(s, r, "感謝", s.letter);
                      notice = "ねぎらいを届けました";
                    },
                    past,
                  )) +
              btn("後日の記録", () => go("C9"), "link")
            : main(
                name(r.person) + "の支援として記録",
                () => {
                  record(s, r, "支援", r.tags.join("・"));
                  motion = "count";
                  notice = "支援を1件記録しました";
                },
                !r.tags.length || past,
              ) +
              field("保留・対象外の理由", s, "reason") +
              ["保留", "対象外"]
                .map((v) =>
                  btn(v, () => {
                    if (!s.reason?.trim())
                      throw Error("理由を入力してください");
                    r.reason = s.reason;
                    r.decided = day;
                    r.status = v;
                    queue(v);
                  }),
                )
                .join("")
        }`;
      }
      case "C9": {
        if (!r || status(r) !== "記録済み") return "先に支援を記録してください";
        const v = visit(r),
          result = [
            "千代さんと公園へ外出し、ベンチで休憩した。",
            "送迎車で通院した。",
            "買い物の様子を聞いた。",
            "週末は家族が夜の見守りを交代した。",
            "散歩の翌日、疲れが残っていないか伺った。",
          ][h];
        return `${day >= 21 && r.followUp ? "再確認中" : ""}${rows(
          (r.priorVisits || []).filter((x) => x.day <= day),
          (x) => line("前回の確認 ・ " + x.state),
          "",
        )}<h2>関連する行動</h2>${esc(r.text)}<h2>結果</h2>${
          day < 21
            ? "12月21日の訪問で確認します"
            : `<small>12月21日　橋本さん ・ 訪問記録</small>${result}<p>行動との因果関係は未確認です。</p>${
                v
                  ? v.state +
                    (v.state === "悪化"
                      ? btn("再確認へ", () => {
                          (r.priorVisits ??= []).push(r.visit);
                          s.outcome = "未確認";
                          r.followUp = true;
                          r.visit = null;
                        })
                      : "")
                  : select(
                      "変化",
                      outcomes,
                      s.outcome || outcomes[0],
                      (x) => (s.outcome = x),
                    ) +
                    main("訪問記録と関連付ける", () => {
                      r.followUp = false;
                      r.visit = {
                        id: uid(),
                        day,
                        reviewer: staff,
                        result,
                        state: s.outcome || outcomes[0],
                      };
                      notice = "関連付けました";
                    })
              }`
        }`;
      }
    }
  }

  const event =
    local.find((x) => x.id === s.id && !x.source) ||
    local.find((x) => !x.source && x.text.includes("公園")) ||
    local.find((x) => !x.source);
  const letter = grants.find((g) => g.event === event?.id && g.kind === "感謝");
  const gift = tx.find(
    (t) =>
      t.from === "XF03" &&
      t.to === "XF01" &&
      !tx.some((b) => b.reverse === t.id),
  );
  const booked = tx.some(
    (t) =>
      t.from === "XF01" &&
      t.to === "家事代行" &&
      !tx.some((b) => b.reverse === t.id),
  );
  const switchTo = (id) => {
    s.trail = [];
    s.user = id;
    s.target = null;
    s.letter = "";
    s.draft = null;
    s.confirm = null;
    s.gift = null;
    s.excerpt = null;
    s.chat = "";
    s.detail = null;
    go("F1");
  };
  const step = !event
    ? f === "F5"
      ? 1
      : 0
    : status(event) !== "記録済み"
      ? 2
      : !letter
        ? 3
        : !letter.read
          ? 4
          : !visit(event)
            ? 5
            : !s.level
              ? 6
              : !proposal || outcome(proposal) !== "1月1日 適用予定"
                ? 7
                : !gift
                  ? f === "F7"
                    ? 9
                    : 8
                  : 10;
  const guide = [
    [
      "花さんが千代さんと昔の写真を見ました。",
      "写真の日記を開く",
      () => {
        switchTo("XF03");
        draft("写真");
      },
    ],
    [
      "内容を確認して共有先を橋本さんに変更します。",
      "共有先を見る",
      () => go("F5"),
    ],
    [
      "橋本さんが日記と訪問記録を確かめます。",
      "記録の確認へ",
      () => open(event),
    ],
    [
      "支援を記録しました。文面を確認してお礼を送ります。",
      "お礼の確認へ",
      () => open(event),
    ],
    [
      "ねぎらいが届きました。元の日記も開けます。",
      "ねぎらいを読む",
      () => {
        switchTo(event.person);
        go("F4");
      },
    ],
    [
      "翌週の訪問で外出の様子を確認します。",
      "12月21日の記録へ",
      () => {
        s.day = 21;
        s.id = event.id;
        go("C9");
      },
    ],
    [
      "11月の同じ記録に、日常の気遣いを加えて比べます。",
      "ルール設計へ",
      () => go("C6"),
    ],
    [
      "試算から提案へ。家族とケアチームが同じ提案画面へ進みます。",
      "提案画面へ",
      () => go("C10"),
    ],
    [
      "花さんの11月分を理恵さんに贈ります。",
      "花さんのポイントへ",
      () => {
        switchTo("XF03");
        go("F6");
      },
    ],
    [
      "理恵さんに300 pt。残高を確認して贈ります。",
      "贈る画面へ",
      () => go("F7"),
    ],
    booked
      ? [
          "家事代行を予約しました。原資までたどれます。",
          "還元管理へ",
          () => go("C5"),
        ]
      : [
          "理恵さんの残高で家事代行を予約します。",
          "理恵さんの利用画面へ",
          () => {
            switchTo("XF01");
            go("F8");
          },
        ],
  ][step];
  const nav = (prefix, n, active) =>
    Array.from({ length: n }, (_, i) => {
      const id = prefix + (i + 1);
      return btn(
        icon(prefix === "F" ? i : i + 4) +
          screens[id] +
          (id === "F4" && unread ? " " + unread : ""),
        () => go(id),
        active === id ? "active" : "",
      );
    }).join("");
  const pane = narrow.matches ? s.pane || 1 : s.pane;
  const body = phone(),
    panel = team();
  root.innerHTML = `<header><b>むすぶケア</b>${select("モード", [0, 1], s.free || 0, (v) => (s.free = +v), ["ガイド体験", "自由に操作"])}<details ${narrow.matches ? "" : "open"}><summary>体験設定</summary><div>${houseSelect()}${people("操作する人物", family, user, switchTo)}${select(
    "日時",
    [14, 21],
    day,
    (v) => {
      s.trail = [];
      s.day = +v;
      s.confirm = null;
      s.draft = null;
      s.f = "F1";
      s.c = "C1";
      s.reason = "";
      s.letter = "";
      s.outcome = null;
    },
    ["12月14日 18時", "12月21日 18時"],
  )}</div></details>${select(
    "画面一覧",
    ["", ...Object.keys(screens)],
    "",
    (v) => {
      if (v) go(v);
    },
    ["全18画面を見る", ...Object.entries(screens).map(([k, v]) => k + " " + v)],
  )}${
    !narrow.matches
      ? select(
          "表示",
          [0, 1, 2],
          pane,
          (v) => {
            s.pane = +v;
            if (+v !== 2 && f === "F4") go(f);
          },
          ["両画面", "家族", "ケアチーム"],
        )
      : ""
  }${btn(
    "前へ",
    () => {
      const previous = s.trail?.pop();
      if (previous && previous.h === s.h && previous.user === s.user) {
        if (previous.event) s.id = previous.event;
        go(previous.id, false);
      }
    },
    "",
    !s.trail?.length,
  )}${btn("最初から", () => {
    if (confirm("この体験の記録を初期化しますか？")) s = initial(base);
  })}</header>
 <main>${narrow.matches ? `<div class="grid">${btn("家族" + (unread ? " 新着 " + unread : ""), () => go(f), pane === 1 ? "active" : "")}${btn("ケアチーム" + (pending.length ? " 新着 " + pending.length : ""), () => go(c), pane === 2 ? "active" : "")}</div>` : ""}
 ${s.free ? "" : `<aside><b>${h ? home.name : String(step + 1).padStart(2, "0") + " / 11"}</b><span>${h ? examples[h] : guide[0]}</span>${h ? btn(event ? "記録の確認へ" : "日記を開く", () => (event ? open(event) : draft("文章"))) : btn(guide[1] + "　→", guide[2])}</aside>`}
 <div role="status" aria-live="polite">${esc(notice)}</div><div role="alert">${esc(error)}</div>
 <div class="panes p${pane}"><article id="phone" tabindex="-1"><div class="brand">${icon(14)}むすぶケア<small>${name(user)}　${home.name}</small></div><div class="page">${f === "F1" ? "" : "<h1>" + screens[f] + "</h1>"}${body}</div><nav>${nav("F", 4, f)}</nav></article>
 <article id="team" tabindex="-1"><nav><div class="brand">${icon(14)}ケアチーム</div>${nav("C", 6, c)}</nav><div class="page"><small class="sum">担当　橋本さん</small><h1>${screens[c]}</h1>${c === "C6" ? "" : `<small>${home.name}　12月${day}日現在</small>`}${panel}</div></article></div></main><footer>架空のデータを使ったデモです。送信やポイントの利用はこの画面内でのみ再現されます。</footer>`;
  if (motion && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const targets = {
      bars: "#team section .track i",
      new: "#team .line:first-of-type",
      count: "#confirmed",
    };
    for (const el of root.querySelectorAll(targets[motion]))
      el.animate(
        motion === "bars"
          ? [
              { transform: "scaleX(.85)", transformOrigin: "left" },
              { transform: "scaleX(1)", transformOrigin: "left" },
            ]
          : [{ background: "#def2e9" }, { background: "transparent" }],
        320,
      );
  }
  motion = "";
  if (focus) {
    document.getElementById(focus)?.focus({ preventScroll: true });
    if (narrow.matches || scrollY > 200) scrollTo(0, 0);
    focus = "";
  } else if (last) {
    [...root.querySelectorAll("button,select")]
      .find((el) => (el.getAttribute("aria-label") || el.textContent) === last)
      ?.focus({ preventScroll: true });
  }
}
function run(e) {
  const el = e.target.closest("[data-action],[data-input],[data-change]");
  if (!el || !root.contains(el)) return;
  const k = { click: "action", change: "change", input: "input" }[e.type];
  if (!(k in el.dataset)) return;
  const before = sessionStorage.getItem(key);
  const activePanel = el.closest("article")?.id;
  try {
    if (before && JSON.parse(before).revision !== s.revision)
      throw Error("記録が更新されています");
    last = el.getAttribute("aria-label") || el.textContent;
    notice = error = "";
    actions[el.dataset[k]](el.value);
    if (
      activePanel &&
      !focus &&
      k === "action" &&
      el.classList.contains("primary")
    )
      focus = activePanel;
    s.revision++;
    sessionStorage.setItem(key, JSON.stringify(s));
    if (k === "input") return;
  } catch (err) {
    s = before ? JSON.parse(before) : initial(base);
    error = err.message;
    focus = "";
    motion = "";
    notice = "";
  }
  render();
}
for (const type of ["click", "change", "input"])
  root.addEventListener(type, run);
narrow.addEventListener("change", render);
function icon(i) {
  const d = [
    "M3 10L12 3L21 10V21H15V14H9V21H3Z",
    "M2 5Q7 3 12 6Q17 3 22 5V20Q17 18 12 21Q7 18 2 20ZM12 6V21",
    "M4 16A9 8 0 1 1 9 20L3 22ZM8 10H16M8 14H13",
    "M12 21L3 12C-2 5 7 0 12 6C17 0 26 5 21 12Z",
    "M3 4H21V20H3ZM7 15V12M12 15V8M17 15V10",
  ];
  d.push(
    d[1],
    d[0],
    d[4],
    d[3],
    "M3 21L4 16L17 3L21 7L8 20ZM14 6L18 10",
    "M2 7H7L9 4H15L17 7H22V20H2ZM16 13A4 4 0 1 1 8 13A4 4 0 1 1 16 13",
    "M9 5A3 3 0 0 1 15 5V11A3 3 0 0 1 9 11ZM5 11A7 7 0 0 0 19 11M12 18V22",
    "M2 5H15V19H2ZM15 10L22 6V18L15 14",
    "M3 21L4 16L17 3L21 7L8 20ZM14 6L18 10",
    "M12 22V12Q2 13 2 3Q12 3 12 12Q12 3 22 3Q22 13 12 12",
  );
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d[i]}"/></svg>`;
}
render();
