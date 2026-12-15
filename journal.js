import { addGrant } from "./contributions.js";
import { staff } from "./care-history.js";
export const categories = ["直接介助", "手配・調整", "日常の気遣い"];
export const examples = [
  "おばあちゃんと昔の写真を見ました。公園の写真を見て「またここに行きたいね」と言っていました。",
  "離れて暮らす父の通院に合わせて、電話で送迎を手配しました。",
  "兄の洋平が母の買い物に付き添ってくれました。",
  "夜中の見守りが続いています。週末だけでも交代できると助かります。",
  "散歩のあとは少し疲れた様子でした。来週も様子を聞いてください。",
];
export const defaults = ["XF03", "XF06", "XF11", "XF14", "XF17"];
export const stamp = (day) => `2026-12-${day}T18:00:00+09:00`;
export function initial(base) {
  const s = {
    ...structuredClone(base),
    items: [],
    transactions: [],
    messages: [],
    plans: [],
    proposals: [],
    day: 14,
    h: 0,
    user: defaults[0],
    f: "F1",
    c: "C1",
    pane: 0,
    level: 0,
    cap: 300,
    revision: 0,
  };
  // December replay uses distinct copies of the existing evidence, preserving November history.
  base.grants.forEach((g, i) => {
    const source = base.records.find((r) => r.id === g.evidence[0]);
    const id = "D" + i,
      day = 10 + (i % 4);
    s.items.push({
      id,
      recipient: base.households.find((h) => h.id === g.household).recipientId,
      household: g.household,
      person: g.person,
      author: source.author,
      day,
      shared: day,
      status: "記録済み",
      medium: source.medium,
      text: source.text,
      tags: [
        categories[
          /予約|手配|連絡|調整|送迎/.test(source.text)
            ? 1
            : /写真|電話|希望|声|話/.test(source.text)
              ? 2
              : 0
        ],
      ],
      minutes: 15,
      source: source.id,
    });
    s.events.push({
      id,
      household: g.household,
      recordIds: [id],
      description: source.text,
    });
    s.records.push({ ...s.items.at(-1), share: "ケアチーム" });
    s.grants.push({
      ...g,
      id: "G" + id,
      event: id,
      origin: id,
      evidence: [id],
      at: stamp(day),
      rule: "12月版",
    });
  });
  s.transactions.push({
    id: "NOV-01",
    from: "支援基金",
    to: "XF03",
    amount: 300,
    note: "11月分の支え合い助成（定額）",
    day: 0,
  });
  return s;
}
export function november() {
  const rows = [];
  for (const [person, counts] of Object.entries({
    XF01: [36, 4, 8],
    XF02: [2, 16, 5],
    XF04: [5, 6, 3],
    XF03: [1, 1, 12, 4, 3],
  })) {
    let index = 0;
    counts.forEach((n, i) => {
      for (let j = 0; j < n; j++) {
        const day = 1 + (index++ % 30);
        rows.push({
          id: "N" + (rows.length + 1),
          person,
          household: "XH01",
          author: person,
          recipient: "XB01",
          reviewer: staff,
          shared: true,
          day,
          level: Math.min(i, 2),
          text: ["付き添い", "予約", "電話", "写真", "希望の聞き取り"][i],
          minutes: [30, 10, 5, 10, 15][i],
        });
      }
    });
  }
  return rows.sort((a, b) => b.day - a.day);
}
export const history = november();
export const eligible = (level) =>
  history.filter((r) => r.shared && r.level <= level);
export const visible = (s) =>
  s.items.filter((r) => r.shared && r.shared <= s.day && r.day <= s.day);
export const grantsAt = (s) =>
  s.grants.filter(
    (g) =>
      g.at.startsWith("2026-12") &&
      Date.parse(g.at) <= Date.parse(stamp(s.day)) &&
      visible(s).some((r) => r.id === g.event),
  );
export function record(s, r, kind, message) {
  if (
    !visible(s).includes(r) ||
    !message.trim() ||
    !s.people.some(
      (p) =>
        p.id === r.person && p.household === r.household && p.role === "家族",
    )
  )
    throw Error("共有内容と実施者を確認してください");
  const { id, person, household } = r;
  if (kind === "支援") {
    if (!r.tags.length || r.source || s.grants.some((g) => g.event === id))
      throw Error("分類を選んでください");
    s.records.push({ ...r, share: "ケアチーム" });
    s.events.push({ id, household, recordIds: [id], description: r.text });
    r.decided = s.day;
    r.status = "記録済み";
  } else if (!grantsAt(s).some((g) => g.event === id && g.kind === "支援"))
    throw Error("先に支援を記録してください");
  if (
    !addGrant(
      s,
      {
        origin: id,
        event: id,
        person,
        household,
        kind,
        reviewer: staff,
        evidence: [id],
        message,
      },
      new Date(stamp(s.day)),
    )
  )
    throw Error("すでに処理済みです");
}
export const balance = (s, p, day = s.day) =>
  s.transactions
    .filter((t) => t.day <= day)
    .reduce((n, t) => n + t.amount * ((t.to === p) - (t.from === p)), 0);
export function post(s, t) {
  const { id, from, to, amount } = t;
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    from === to ||
    s.transactions.some((x) => x.id === id || x.day > s.day)
  )
    throw Error("宛先・金額・日時を確認してください");
  if (amount > balance(s, from)) throw Error("残高が不足しています");
  if (
    ![from, to].every(
      (p) =>
        p === "家事代行" ||
        s.people.some(
          (x) => x.household === "XH01" && x.role === "家族" && x.id === p,
        ),
    )
  )
    throw Error("対象外です");
  if (
    to === "家事代行" &&
    (amount !== 300 ||
      s.transactions.some(
        (x) =>
          x.from === from &&
          x.to === to &&
          !s.transactions.some((b) => b.reverse === x.id),
      ))
  )
    throw Error("予約内容を確認してください");
  if (t.reverse) {
    const original = s.transactions.find((x) => x.id === t.reverse);
    if (
      !original ||
      original.from !== to ||
      original.to !== from ||
      original.amount !== amount ||
      s.transactions.some((x) => x.reverse === t.reverse)
    )
      throw Error("訂正元が一致しません");
  }
  const booking =
    to === "家事代行"
      ? { id: "B-" + id, user: from, schedule: t.note }
      : undefined;
  s.transactions.push({ ...t, booking, fund: "NOV-01", day: s.day });
}
