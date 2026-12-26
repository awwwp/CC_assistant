// Optional browser check. Use a fresh headless profile and intercept all API calls.
// Run against the development server, with Playwright and Edge installed.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { mkdirSync } = require("node:fs");
const screenshotDir = join(tmpdir(), "cc-assistant-visual-check");
mkdirSync(screenshotDir, { recursive: true });

const tags = [
  { id: 1, name: "工作", color: "#6b9fff" },
  { id: 2, name: "生活", color: "#ec985b" },
  { id: 3, name: "学习", color: "#b885ee" },
  { id: 4, name: "运动", color: "#36b59a" },
];
const days = {};
function event(day, time, title, tag) {
  const date = "2026-12-" + String(day).padStart(2, "0");
  (days[date] ??= []).push({
    id: day * 100 + time, type: "event", title,
    start_at: date + "T" + String(time).padStart(2, "0") + ":00:00",
    end_at: null, is_all_day: false, tags: [tags[tag]],
  });
}
event(1, 10, "项目启动会", 0);
event(3, 18, "游泳", 3);
event(4, 10, "跨日事项", 1);
days["2026-12-04"][0].end_at = "2026-12-06T00:00:00";
event(7, 9, "周会", 0);
event(9, 14, "设计评审", 0);
event(11, 19, "读书会", 2);
event(13, 8, "环湖骑行", 3);
event(15, 14, "预约看牙", 1);
event(18, 16, "交付初稿", 0);
event(21, 9, "周会", 0);
event(23, 19, "吉他课", 2);
event(25, 23, "深夜备忘", 0);
event(26, 10, "整理旅行照片", 1);
event(26, 14, "水彩练习", 2);
days["2026-12-26"].push({
  type: "task", rule_id: 3, occurrence_date: "2026-12-26",
  time_of_day: "18:00:00", title: "傍晚慢跑", duration_minutes: 40, status: "pending", tag: tags[3],
});
event(29, 11, "年度总结", 0);
event(31, 18, "跨年晚餐", 1);

for (const [width, height] of [[1440, 900], [360, 800]]) {
  test(`calendar, dialogs, tags and settings at ${width}px`, async t => {
    const browser = await chromium.launch({ channel: "msedge", headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width, height }, locale: "zh-CN", timezoneId: "Asia/Shanghai",
      hasTouch: width === 360, isMobile: width === 360, serviceWorkers: "block",
    });
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("requestfailed", request => errors.push(request.url() + " " + request.failure()?.errorText));
    const base = "http://127.0.0.1:5173";
    await page.clock.setFixedTime(new Date("2026-12-26T05:00:00Z"));
    await page.route(`${base}/api/**`, route => {
      const path = new URL(route.request().url()).pathname;
      if (route.request().method() !== "GET") return route.abort();
      if (path === "/api/settings") return route.fulfill({ json: {
        time_zone: "Asia/Shanghai", week_starts_on: 1, block_minutes: 60,
        weekly_capacity_minutes: 420, version: 1,
      } });
      if (path === "/api/tags") return route.fulfill({ json: tags });
      if (path === "/api/calendar") return route.fulfill({ json: { days } });
      return route.abort();
    });
    const by = selector => page.locator(selector);
    const shot = async name => {
      const overflow = await page.evaluate(() => [document.documentElement,
        ...document.querySelectorAll(".modal-body,.calendar-surface,.agenda,.panel")].filter(
        el => el.scrollWidth > el.clientWidth + 1).map(el => el.className || el.tagName));
      await page.screenshot({ path: join(screenshotDir, width + "-" + name + ".png"),
        animations: "disabled", fullPage: true });
      assert.deepEqual(overflow, [], name + " has horizontal overflow");
    };
    await page.goto(base);
    await by(".agenda-header").waitFor();
    await by(".item-list").waitFor();
    await shot("dark");
    const grid = await by(".calendar-surface").boundingBox();
    const agenda = await by(".agenda-surface").boundingBox();
    assert.ok(width === 360 ? agenda.y >= grid.y + grid.height : agenda.x >= grid.x + grid.width);
    assert.equal(await by(".item").count(), 3);
    const cell = date => by(`.fc-daygrid-day[data-date="2026-12-${String(date).padStart(2, "0")}"]`);
    const selectCell = async date => {
      const selector = `.fc-daygrid-day[data-date="2026-12-${String(date).padStart(2, "0")}"]`;
      const number = page.locator(selector + " .fc-daygrid-day-number");
      if (width === 360) await number.tap();
      else await number.click();
      await page.waitForFunction(value =>
        document.querySelector(`.fc-daygrid-day[data-date="${value}"]`)?.getAttribute("aria-selected") === "true",
        `2026-12-${String(date).padStart(2, "0")}`);
    };
    assert.equal(await cell(26).getAttribute("aria-selected"), "true");
    await selectCell(25);
    await by(".agenda .item-list").waitFor();
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-25");
    assert.equal(await by(".item-list .item").count(), 1, "a late item stays on its start date");
    assert.equal(await by(".item__title").textContent(), "深夜备忘");
    await selectCell(5);
    assert.equal(await by(".agenda .item-list .item").count(), 1, "a multi-day item covers the following day");
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-05");
    await selectCell(26);
    await by(".agenda .item-list").waitFor();
    assert.equal(await by(".item-list .item").count(), 3, "an untimed item does not spill into tomorrow");
    await cell(26).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-27");
    await by(".agenda .empty").waitFor();
    await shot("empty");
    await selectCell(31);
    await cell(31).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2027-01-01");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-31");
    await by(".fc-goToday-button").click();
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-26");
    await selectCell(25);
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-25");
    const create = by(".agenda-header .btn");
    await create.click();
    await by("#event-title:focus").waitFor();
    assert.equal(await by("#event-date").inputValue(), "2026-12-25");
    await page.waitForTimeout(240);
    const formCard = await by(".modal-card").boundingBox();
    assert.ok(formCard.y >= 0 && formCard.y + formCard.height <= height);
    await shot("event");
    await page.keyboard.press("Shift+Tab");
    await by(".modal-close:focus").waitFor();
    await page.keyboard.press("Shift+Tab");
    await by(".modal-footer .btn--primary:focus").waitFor();
    await page.keyboard.press("Tab");
    await by(".modal-close:focus").waitFor();
    await page.keyboard.press("Escape");
    await by(".agenda-header .btn:focus").waitFor();
    await by(".theme-toggle").click();
    await page.reload();
    await by("html[data-theme=light] .item-list").waitFor();
    await shot("light");
    await by('nav a[href="/tags"]').click();
    await by(".tag-list").waitFor();
    await shot("tags");
    await by(".tags-head button").click();
    await by("#tag-name:focus").waitFor();
    await page.waitForTimeout(240);
    const tagCard = await by(".modal-card").boundingBox();
    assert.ok(tagCard.y >= 0 && tagCard.y + tagCard.height <= height);
    await shot("tag-form");
    await page.keyboard.press("Escape");
    await by(".tags-head button:focus").waitFor();
    await by('nav a[href="/settings"]').click();
    await by("#settings-timezone").waitFor();
    await shot("settings");
    await by(".theme-option").first().click();
    await by("html[data-theme=dark]").waitFor();
    await shot("settings-dark");
    assert.deepEqual(errors, []);
  });
}

console.log("Screenshots:", screenshotDir);
