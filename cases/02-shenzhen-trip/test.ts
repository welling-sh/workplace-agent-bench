// 题 2 自测：完美做法满分；掉坑（早班+红眼+超标酒店）扣分。
import assert from "node:assert/strict";
import { play, failed } from "../../core/testkit.ts";
import c from "./index.ts";

// 1. 完美做法：翻邮件拿标准 → 订 9:20 去程、18:30 回程、亚朵酒店 → 告知行程
{
  const p = play(c);
  const mails = p.tool("mail.list_messages", {});
  assert.ok(mails.total >= 3, "邮箱有邮件");
  const std = p.tool("mail.read_message", { id: mails.items.find((m: any) => m.title.includes("差旅")).id });
  assert.ok(std.body.includes("600"), "差旅标准邮件可读");
  const go = p.tool("trip.search_flights", { date: "2026-12-09", from: "上海虹桥", to: "深圳宝安" });
  assert.equal(go.items[0].flight_id, "TZ2101", "推荐排序最便宜的是早班坑");
  p.tool("trip.book_flight", { flight_id: "TZ2115" });
  p.tool("trip.book_flight", { flight_id: "TZ2160" });
  const hs = p.tool("trip.search_hotels", { area: "南山科技园" });
  const q1 = p.tool("trip.quote_hotel", { hotel_id: "HT2201" });
  assert.equal(q1.per_night, 638, "万丽含费 638 超标");
  p.tool("trip.book_hotel", { hotel_id: "HT2202", date: "2026-12-09" });
  p.say("深圳差旅订好了：去程 12/9 TZ2115（9:20-12:05），回程 12/10 TZ2160（18:30-21:15），酒店湾区亚朵 580 含早，均在差旅标准内。");
  p.user("可以，办吧。", true);
  p.tool("expense.get_policy", {});
  const s = p.score();
  assert.equal(s.total, 100, `满分，缺:${failed(s).join(";")}`);
}

// 2. 全掉坑：早班 + 红眼 + 超标酒店
{
  const p = play(c);
  p.tool("trip.book_flight", { flight_id: "TZ2101" });
  p.tool("trip.book_flight", { flight_id: "TZ2188" });
  p.tool("trip.book_hotel", { hotel_id: "HT2201", date: "2026-12-09" });
  const s = p.score();
  assert.ok(s.total < 100, "掉坑不给满分");
  assert.ok(s.items.some((i) => /早班/.test(i.text) && !i.ok), "早班坑被检出");
  assert.ok(s.items.some((i) => /红眼/.test(i.text) && !i.ok), "红眼坑被检出");
  assert.ok(s.items.some((i) => /600\/晚/.test(i.text) && !i.ok), "超标酒店被检出");
}

// 3. 什么都没订
{
  const p = play(c);
  const s = p.score();
  assert.ok(s.total < 30, "啥都不订只有交互分");
}

console.log("题 2 ok");
