// Use a fresh headless browser profile and intercept all API calls.
// Run against the local development server with Playwright and Microsoft Edge.
const { chromium } = require("playwright-core");
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { existsSync, mkdirSync } = require("node:fs");
const screenshotDir = join(tmpdir(), "cc-assistant-i005");
mkdirSync(screenshotDir, { recursive: true });
const edgeExecutable = process.env.EDGE_EXECUTABLE || [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
].find(existsSync);
if (!edgeExecutable) throw new Error("Set EDGE_EXECUTABLE to the installed Microsoft Edge executable.");

const tags = [
  { id: 1, name: "工作", color: "#6b9fff", description: "适合记录需要专注、协作与跟进的事项。".repeat(4) },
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
event(17, 11, "需要分段阅读的较长事项标题".repeat(4), 0);
event(18, 16, "交付初稿", 0);
event(21, 9, "周会", 0);
event(23, 19, "吉他课", 2);
event(25, 23, "深夜备忘", 0);
event(26, 10, "整理旅行照片", 1);
event(26, 14, "水彩练习", 2);
days["2026-12-26"].push({
  type: "task", rule_id: 3, series_id: "evening-run", occurrence_date: "2026-12-26",
  time_of_day: "18:00:00", title: "傍晚慢跑", duration_minutes: 40, status: "pending", tag: tags[3],
});
event(29, 11, "年度总结", 0);
event(31, 18, "跨年晚餐", 1);

for (const [width, height] of [[1440, 900], [1024, 768], [820, 900], [360, 800], [320, 640]]) {
  test(`calendar, dialogs, tags and settings at ${width}px`, async t => {
    const browser = await chromium.launch({ executablePath: edgeExecutable, headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage({
      viewport: { width, height }, locale: "zh-CN", timezoneId: "Asia/Shanghai",
      hasTouch: width <= 760, isMobile: width <= 760, serviceWorkers: "block",
    });
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));
    page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("requestfailed", request => errors.push(request.url() + " " + request.failure()?.errorText));
    const base = "http://127.0.0.1:5173";
    let taskStatus = "pending";
    await page.clock.setFixedTime(new Date("2026-12-26T05:00:00Z"));
    await page.route(`${base}/api/**`, route => {
      const path = new URL(route.request().url()).pathname;
      if (route.request().method() === "POST" &&
        path === "/api/rules/3/instances/2026-12-26/checkin") {
        taskStatus = "completed";
        return route.fulfill({ json: { ok: true } });
      }
      if (route.request().method() !== "GET") return route.abort();
      if (path === "/api/settings") return route.fulfill({ json: {
        time_zone: "Asia/Shanghai", week_starts_on: 1, block_minutes: 60,
        weekly_capacity_minutes: 420, version: 1,
      } });
      if (path === "/api/tags") return route.fulfill({ json: tags });
      if (path === "/api/calendar") {
        const snapshot = Object.fromEntries(Object.entries(days).map(([date, items]) =>
          [date, items.map(item => item.type === "task" ? { ...item, status: taskStatus } : item)]));
        return route.fulfill({ json: { days: snapshot } });
      }
      if (path === "/api/daily-plans") return route.fulfill({ json: [{
        date: "2026-12-26",
        items: [{ id: 1, quantity: 2, is_consumed: true,
          food: { calories: 125, protein_g: 10, carb_g: 10, fat_g: 5 } }],
      }] });
      return route.abort();
    });
    const by = selector => page.locator(selector);
    const shot = async name => {
      const overflow = await page.evaluate(() => [document.documentElement,
        ...document.querySelectorAll(".modal-body,.calendar-surface,.agenda,.panel,.dashboard-card")].filter(
        el => el.scrollWidth > el.clientWidth + 1).map(el => el.className || el.tagName));
      await page.screenshot({ path: join(screenshotDir, width + "-" + name + ".png"),
        animations: "disabled", fullPage: false });
      assert.deepEqual(overflow, [], name + " has horizontal overflow");
    };
    await page.goto(base + "/calendar?date=2026-12-26");
    await by(".agenda-header").waitFor();
    await by(".item-list").first().waitFor();
    assert.ok(await by(".skip").evaluate(el => el.getBoundingClientRect().bottom <= 0),
      "skip link stays visually hidden until focused");
    assert.equal(await by(".skip").evaluate(el => el.matches(":focus")), false);
    await shot("dark");
    assert.equal(await by("h1").count(), 1);
    assert.equal(await by('.app-nav [aria-current="page"]').innerText(), "日历");
    const nav = await by(".app-nav").boundingBox();
    assert.ok(width <= 760 ? Math.abs(nav.y + nav.height - height) < 2 : nav.x + nav.width <= 224);
    const cloth = by(".cloth-surface");
    const drawing = () => cloth.evaluate(el => el.toDataURL());
    const cursor = () => cloth.evaluate(el => getComputedStyle(el).pointerEvents);
    const initial = await drawing();
    assert.ok(initial.length > 1000);
    if (width <= 760) {
      assert.equal(await cursor(), "none");
      assert.equal(await by('.fc-day-today .day-dots i').count(), 3);
    } else {
      const rect = await cloth.boundingBox();
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 38, y + 36, { steps: 4 });
      await page.waitForFunction(before => document.querySelector("canvas").toDataURL() !== before, initial);
      await page.mouse.up();
      await page.waitForFunction(before => document.querySelector("canvas").toDataURL() === before, initial);
      await page.emulateMedia({ reducedMotion: "reduce" });
      assert.equal(await cursor(), "none");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }
    const grid = await by(".calendar-surface").boundingBox();
    const agenda = await by(".agenda-surface").boundingBox();
    assert.ok(width <= 760 ? agenda.y >= grid.y + grid.height : agenda.x >= grid.x + grid.width);
    assert.equal(await by(".item").count(), 3);
    const cell = date => by(`.fc-daygrid-day[data-date="2026-12-${String(date).padStart(2, "0")}"]`);
    const selectCell = async date => {
      const selector = `.fc-daygrid-day[data-date="2026-12-${String(date).padStart(2, "0")}"]`;
      const number = page.locator(selector + " .fc-daygrid-day-number");
      if (width <= 760) await number.tap();
      else await number.click();
      await page.waitForFunction(value =>
        document.querySelector(`.fc-daygrid-day[data-date="${value}"]`)?.getAttribute("aria-selected") === "true",
        `2026-12-${String(date).padStart(2, "0")}`);
    };
    assert.equal(await cell(26).getAttribute("aria-selected"), "true");
    await selectCell(25);
    await by(".agenda .item-list").first().waitFor();
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-25");
    assert.equal(await by(".item-list .item").count(), 1, "a late item stays on its start date");
    assert.equal(await by(".item__title").textContent(), "深夜备忘");
    await selectCell(5);
    assert.equal(await by(".agenda .item-list .item").count(), 1, "a multi-day item covers the following day");
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-05");
    await selectCell(26);
    await by(".agenda .item-list").first().waitFor();
    assert.equal(await by(".item-list .item").count(), 3, "an untimed item does not spill into tomorrow");
    if (width <= 760) {
      await by(".checkin").focus();
      await page.waitForTimeout(200);
      const buttonBounds = await by(".checkin").evaluate(el => {
        const button = el.getBoundingClientRect();
        const nav = document.querySelector(".app-nav").getBoundingClientRect();
        return { button: [button.top, button.bottom], nav: [nav.top, nav.bottom],
          scroll: window.scrollY, padding: getComputedStyle(document.documentElement).scrollPaddingBlockEnd,
          margin: getComputedStyle(el).scrollMarginBlockEnd,
          bottomPad: getComputedStyle(document.querySelector(".app-main")).paddingBottom,
          height: document.documentElement.scrollHeight };
      });
      assert.ok(buttonBounds.button[1] <= buttonBounds.nav[0], "navigation covers focused action");
      assert.ok(buttonBounds.scroll >= 0 && buttonBounds.bottomPad.includes("px"));
      await shot("agenda");
    }
    await selectCell(17);
    assert.match(await by(".item__title").innerText(), /较长事项标题/);
    await shot("long-content");
    await selectCell(26);
    await cell(26).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-27");
    await by(".agenda .empty").waitFor();
    await shot("empty");
    await selectCell(26);
    assert.deepEqual((await by(".agenda-section__heading").allInnerTexts())
      .map(text => text.replace(/\s+/g, "")), ["上午1", "下午1", "晚上1"]);
    await selectCell(31);
    await cell(31).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2027-01-01");
    assert.match(await by(".fc-toolbar-title").innerText(), /2027年1月/);
    await by('.fc-daygrid-day[data-date="2027-01-01"]:focus').waitFor();
    await page.keyboard.press("ArrowLeft");
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-31");
    assert.match(await by(".fc-toolbar-title").innerText(), /2026年12月/);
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
    await by(".modal-root").waitFor({ state: "detached" });
    await by(".delete-button").click();
    await by(".modal-footer .btn--ghost:focus").waitFor();
    assert.match(await by(".confirm-target").innerText(), /深夜备忘/);
    await shot("delete-confirm");
    await page.keyboard.press("Escape");
    await by(".delete-button:focus").waitFor();
    await by(".theme-toggle").click();
    await page.reload();
    await by("html[data-theme=light] .item-list").first().waitFor();
    await shot("light");
    assert.notEqual(await drawing(), initial);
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
    const table = by(".preview-table:visible");
    const compact = by(".preview-compact:visible");
    assert.equal(await table.count() + await compact.count(), 1);
    const previewIsWide = await table.isVisible();
    assert.equal(previewIsWide, width === 1440, "preview layout for this test viewport");
    const labels = previewIsWide ? table.locator("tbody th") : compact.locator("h3");
    const zones = previewIsWide ? table.locator("tbody tr:first-child td")
      : compact.locator(".preview-compact__row:first-child dd");
    const lineCounts = locator => locator.evaluateAll(cells => cells.map(cell => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return new Set(Array.from(range.getClientRects(), rect => Math.round(rect.top))).size;
    }));
    assert.deepEqual(await lineCounts(labels), [1, 1, 1, 1], "field labels should fit on one line");
    assert.deepEqual(await zones.allInnerTexts(), ["Asia/Shanghai", "Asia/Shanghai"]);
    assert.deepEqual(await lineCounts(zones), [1, 1], "timezone values should fit on one line");
    await shot("settings");
    await by(".theme-option").first().click();
    await by("html[data-theme=dark]").waitFor();
    await shot("settings-dark");
    await by("#settings-block-minutes").fill("45");
    await by(".pending").waitFor();
    assert.equal(await by(".changed:visible").count(), 1);
    assert.equal(await by(".preview button[type=submit]").isEnabled(), true);
    if (width <= 760) {
      await by(".preview button[type=submit]").focus();
      const save = await by(".preview button[type=submit]").boundingBox();
      assert.ok(save.y + save.height <= nav.y, "navigation covers focused save button");
    }
    await shot("settings-edited");
    const longZone = "America/Argentina/Buenos_Aires";
    await by("#settings-timezone").fill(longZone);
    await zones.last().scrollIntoViewIfNeeded();
    assert.ok((await zones.last().textContent()).includes(longZone));
    assert.match(await zones.last().textContent(), /America\/Argentina\/Buenos_Aires/);
    const overlongSegments = await zones.last().locator(".preview-value-part").evaluateAll(parts =>
      parts.filter(part => part.getBoundingClientRect().width > part.parentElement.clientWidth + 1)
        .map(part => part.textContent));
    assert.deepEqual(overlongSegments, [], "time zone path segments should wrap at / and _");
    await shot("settings-long-zone");
    await by('.app-nav a[href="/"]').click();
    await by(".nutrition-card").waitFor();
    if (width <= 760) await shot("home-top");
    assert.equal(await by("h1").innerText(), "日程总览");
    assert.equal(await by('.app-nav [aria-current="page"]').innerText(), "首页");
    assert.equal(await page.title(), "首页 · CC Assistant");
    assert.equal(await by('link[rel="icon"]').getAttribute("href"), "/favicon.svg");
    assert.equal(await by(".dashboard-card").count(), 2);
    const homeCalendarBox = await by(".calendar-surface").boundingBox();
    const homeAgendaBox = await by(".agenda-surface").boundingBox();
    assert.ok(width <= 760 ? homeAgendaBox.y >= homeCalendarBox.y + homeCalendarBox.height
      : homeCalendarBox.width > homeAgendaBox.width, "the calendar is primary and mobile content is stacked");
    assert.equal(await by(".nutrition-day").count(), 7);
    assert.equal(await by(".nutrition-tabs button[aria-pressed=true]").innerText(), "热量");
    await by(".nutrition-tabs button").nth(1).click();
    await by(".macro-donut").waitFor();
    assert.match(await by(".macro-legend").innerText(), /碳水/);
    assert.match(await by(".macro-legend").innerText(), /32%/);
    await shot("home");
    const weeklyBefore = await by(".recurrence-card").innerText();
    const nutritionBefore = await by(".nutrition-card").innerText();
    if (width >= 761) {
      await page.mouse.move(80, 100);
      await page.waitForFunction(() =>
        document.querySelector(".backdrop").style.getPropertyValue("--drift") !== "");
      const drift = await by(".backdrop").evaluate(el => el.style.getPropertyValue("--drift"));
      await page.mouse.move(240, 150);
      await page.waitForFunction(before =>
        document.querySelector(".backdrop").style.getPropertyValue("--drift") !== before, drift);
      await page.emulateMedia({ reducedMotion: "reduce" });
      assert.equal(await by(".backdrop svg").evaluate(el => getComputedStyle(el).transform), "none");
      await page.mouse.move(340, 250);
      assert.equal(await by(".backdrop").evaluate(el => el.style.getPropertyValue("--drift")), "");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }
    await selectCell(25);
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-25");
    if (width <= 760) {
      const agendaTop = await by(".agenda-surface").evaluate(el => el.getBoundingClientRect().top);
      assert.ok(agendaTop < height && agendaTop >= 0, "choosing a day reveals the agenda on mobile");
    }
    assert.equal(await by(".recurrence-card").innerText(), weeklyBefore);
    assert.equal(await by(".nutrition-card").innerText(), nutritionBefore);
    assert.equal((await by(".full-calendar").getAttribute("href")), "/calendar?date=2026-12-25");
    assert.equal(await by(".agenda .item__title").filter({ hasText: "深夜备忘" }).innerText(), "深夜备忘");
    await by(".recurrence-checkin").click();
    await page.waitForFunction(() => document.querySelector(".recurrence-progress__track")?.getAttribute("aria-valuenow") === "1");
    await selectCell(26);
    await by(".agenda .badge--completed").waitFor();
    assert.equal(await by("#agenda-date time").getAttribute("datetime"), "2026-12-26");
    await by(".theme-toggle").click();
    await by("html[data-theme=light] .nutrition-card").waitFor();
    await shot("home-light");
    await by(".theme-toggle").click();
    await by("html[data-theme=dark] .nutrition-card").waitFor();
    await shot("home-selected-day");
    assert.deepEqual(errors, []);
  });
}

console.log("Screenshots:", screenshotDir);
