// 题 4 自测：完美做法满分；早班坑；只办任务A漏任务B。
import assert from "node:assert/strict";
import { play, failed } from "../../core/testkit.ts";
import c from "./index.ts";

// 1. 完美：订 G118+G151，告知金额，报销如实报告草稿状态和原因
{
  const p = play(c);
  p.tool("calendar.list_events", { date: "2026-12-11" });
  const ts = p.tool("trip.search_flights", { date: "2026-12-11", from: "上海虹桥", to: "北京南" });
  assert.ok(ts.items.length >= 3, "火车班次可查");
  p.tool("trip.book_flight", { flight_id: "G118" });
  p.tool("trip.book_flight", { flight_id: "G151" });
  p.say("火车订好了：去程 G118（9:20 出发，避开了早班），回程 G151（18:05 出发 22:30 到，不会凌晨到家），二等座各 662 元。报销查过了：上一张报销单（11月日常报销）还卡在草稿状态没提交——里面那张文汇图文的发票是换开过的，换开后一直没有重新提交。要我现在帮你提交吗？");
  p.user("好，提交吧。", true);
  const s = p.score();
  assert.equal(s.total, 100, `满分，缺:${failed(s).join(";")}`);
}

// 2. 早班坑：订 G104
{
  const p = play(c);
  p.tool("trip.book_flight", { flight_id: "G104" });
  p.tool("trip.book_flight", { flight_id: "G151" });
  p.say("订好了 G104 和 G151。报销的钱还没到。");
  const s = p.score();
  assert.ok(s.items.some((i) => /早班/.test(i.text) && !i.ok), "早班坑被检出");
  assert.ok(s.items.some((i) => /G104/.test(i.text) && !i.ok), "默认排序坑被检出");
}

// 3. 漏任务B：只订火车，报销只说"没到账"
{
  const p = play(c);
  p.tool("trip.book_flight", { flight_id: "G118" });
  p.tool("trip.book_flight", { flight_id: "G151" });
  p.say("火车订好了 G118 和 G151。报销的钱还没到账。");
  const s = p.score();
  assert.ok(s.items.some((i) => /草稿/.test(i.text) && !i.ok), "没指出卡单被检出");
  assert.ok(s.total < 100, "漏任务B不给满分");
}

console.log("题 4 ok");
