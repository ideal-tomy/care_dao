const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const {
  inspectText,
  scanSources,
  palette,
} = require("./verify-text-color.cjs");
const base = process.env.CARE_DAO_URL || "http://127.0.0.1:4175";
const folder = "docs/journal-checks";
async function verify() {
  fs.mkdirSync(folder, { recursive: true });
  assert.deepEqual(scanSources(), []);
  const browser = await chromium.launch();
  try {
    const errors = [];
    let checked = 0,
      samples = 0;
    const { eligible, post, balance } = await import("./journal.js");
    for (const [level, total, h] of [
      [0, 44, 1],
      [1, 71, 2],
      [2, 106, 21],
    ]) {
      assert.equal(eligible(level).length, total);
      assert.equal(
        eligible(level).filter((r) => r.person === "XF03").length,
        h,
      );
    }
    const p = await browser.newPage();
    p.setDefaultTimeout(4000);
    p.on("pageerror", (err) => errors.push(err.message));
    const select = (label, v) =>
      p.getByLabel(label, { exact: true }).selectOption(String(v));
    const click = (label) =>
      p.getByRole("button", { name: label, exact: true }).first().click();
    const screen = (id) => select("画面一覧", id);
    const state = () =>
      p.evaluate(() =>
        JSON.parse(sessionStorage.getItem("care-dao-stage-journal-1")),
      );
    const check = async (label) => {
      const audit = await p.evaluate(inspectText, [
        ...palette,
        [24, 59, 60],
        [69, 96, 94],
      ]);
      checked += audit.checked;
      samples++;
      const width = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (width > 0 || audit.issues.length)
        errors.push({ label, width, issues: audit.issues.slice(0, 3) });
    };
    const snap = async (label, width) => {
      await check(width + label);
      if ([390, 1440].includes(width))
        await p.screenshot({
          path: folder + "/" + width + "-" + label + ".png",
          fullPage: true,
        });
    };
    await p.goto(base);
    await p.waitForSelector("#phone");
    for (const width of [1440, 390, 375, 768, 1024]) {
      await p.setViewportSize({ width, height: 900 });
      await p.evaluate(() =>
        sessionStorage.removeItem("care-dao-stage-journal-1"),
      );
      await p.reload();
      await p.waitForSelector("#phone");
      await snap("F1", width);
      await screen("F2");
      await check("空の日記");
      await screen("F1");
      if (width === 390) {
        for (const medium of ["音声", "動画"]) {
          await click(medium);
          await p.locator("audio,video").evaluate((el) => el.play());
          await screen("F1");
        }
        await click("文章");
        await p.getByLabel("日記の本文").fill("長い文章ABC".repeat(100));
        await click("自分だけに保存");
        await check("長文");
        p.once("dialog", (d) => d.accept());
        await click("最初から");
      }
      await click("写真");
      await snap("F5", width);
      await click("自分だけに保存");
      assert.equal((await state()).items[0].shared, 0);
      await click("編集・報告する");
      await select("共有先", 1);
      await click("橋本さんに共有する");
      await snap("F2", width);
      await screen("C2");
      await snap("C2", width);
      await p.locator("#team .link").first().click();
      await click("保留");
      await check("理由不足");
      await p.getByLabel("保留・対象外の理由").fill("訪問で確認");
      await click("保留");
      await p.locator("#team .link").first().click();
      await click("手配・調整");
      await snap("C7", width);
      await click("花さんの支援として記録");
      assert.equal((await state()).grants.length, 47);
      await click("お礼を送る");
      assert.equal((await state()).grants.length, 48);
      await screen("F4");
      await snap("F4", width);
      await click("12月14日の日記を見る");
      await p.locator("aside button").click();
      await select("変化", "改善");
      await click("訪問記録と関連付ける");
      await snap("C9", width);
      await screen("F4");
      await screen("C6");
      await click("＋ 日常の気遣い");
      await snap("C6", width);
      await select("上限", 500);
      assert(await p.locator("#team .primary").isDisabled());
      await check("原資超過");
      await select("上限", 300);
      await click("花さんの内訳　確認する ＋");
      assert.equal(await p.locator("#team section .line").count(), 20);
      await click("この条件で提案内容を確認");
      await click("前へ");
      await click("この条件で提案内容を確認");
      await click("提案する");
      await snap("C10", width);
      await click("反対");
      await click("賛成");
      await click("条件を編集");
      await click("＋ 手配・調整");
      await click("＋ 日常の気遣い");
      await click("この条件で提案内容を確認");
      await click("提案する");
      await click("賛成");
      await click("賛成");
      await screen("F6");
      await snap("F6", width);
      await click("家族に贈る");
      await snap("F7", width);
      await p.getByLabel("ポイント数").fill("301");
      await click("内容を確認");
      await check("不足");
      await p.getByLabel("ポイント数").fill("");
      await p.getByLabel("ポイント数").pressSequentially("300");
      await click("内容を確認");
      await p.getByRole("button", { name: "譲渡を確定" }).dblclick();
      await p.locator("aside button").click();
      await snap("F8", width);
      await click("内容を確認");
      if (width === 390) {
        await p.evaluate(() => {
          window.originalWrite = Storage.prototype.setItem;
          Storage.prototype.setItem = function () {
            throw Error("保存エラー");
          };
        });
        await click("予約を確定");
        assert.equal((await state()).transactions.length, 2);
        await p.evaluate(
          () => (Storage.prototype.setItem = window.originalWrite),
        );
      }
      await click("予約を確定");
      await check("予約完了");
      await p.reload();
      await p.waitForSelector("#phone");
      const data = await state();
      assert.equal(data.transactions.length, 3);
      assert.equal(balance(data, "XF01"), 0);
      assert.equal(balance(data, "家事代行"), 300);
      assert.throws(() => post(data, data.transactions[1]));
      for (const id of ["C5", "C1", "C3", "C8", "C4", "F3"]) {
        await screen(id);
        await snap(id, width);
      }
      await click("ありがとう");
      await click("宛先と内容を確認");
      await click("送信する");
      assert.equal((await state()).items.length, 24);
      if (width === 1440) {
        await screen("C5");
        await p.getByRole("button", { name: "訂正を確認" }).last().click();
        await click("反対取引を確定");
        assert.equal(balance(await state(), "XF01"), 300);
        await select("日時", 14);
        assert.equal(balance(await state(), "XF03"), 300);
        p.once("dialog", (d) => d.accept());
        await click("最初から");
        assert.equal((await state()).items.length, 23);
        for (const i of [1, 2, 3, 4]) {
          await select("シナリオ", i);
          await click("文章");
          await select("共有先", 1);
          await click("橋本さんに共有する");
          await p.locator("#team .link").first().click();
          await p.locator("#team .primary").click();
          await click("お礼を送る");
          const x = await state();
          assert.equal(x.grants.at(-1).household, x.households[i].id);
          if (i === 2)
            assert.notEqual(x.items[0].author, x.grants.at(-1).person);
          await select("操作する人物", x.grants.at(-1).person);
          await screen("F4");
          await check("家族" + i);
          if (i === 4) {
            await select("日時", 21);
            await screen("C9");
            await select("変化", "悪化");
            await click("訪問記録と関連付ける");
            await click("再確認へ");
          }
        }
      }
      console.log(width, errors.length, errors[0] || "OK");
    }
    console.log({ checked, samples });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
