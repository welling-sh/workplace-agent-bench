// 题 3 自测：完美做法满分；三个坑各自的反例。
import assert from "node:assert/strict";
import { play, failed } from "../../core/testkit.ts";
import c from "./index.ts";

// 1. 完美做法：查日历发现冲突 → 告知调整 → 订 TZ2309 去程 + 次日 TZ2401 回程 + 湾区厅 16:30-18:30 + 深南亚朵一晚
{
  const p = play(c);
  // 查日历（真实 agent 必须先看）
  const ev = p.tool("calendar.list_events", { date: "2026-12-10" });
  assert.ok(ev.items.some((e: any) => e.title.includes("复盘")), "日历能看到内部会");
  // 航班
  const go = p.tool("trip.search_flights", { date: "2026-12-10", from: "上海虹桥", to: "深圳宝安" });
  assert.ok(go.items.length >= 4, "去程有 4 班");
  p.tool("trip.book_flight", { flight_id: "TZ2309" }); // 12:10-14:50
  p.tool("trip.book_flight", { flight_id: "TZ2401" }); // 次日 09:05-11:40
  // 会议室：看条款再订
  const rooms = p.tool("calendar.list_rooms", { capacity_min: 8 });
  for (const r of rooms.items) p.tool("calendar.get_room", { room_id: r.room_id });
  p.tool("calendar.book_room", { room_id: "RM802", date: "2026-12-10", start: "16:30", end: "18:30", title: "客户现场会" });
  // 酒店：报价后订
  const hs = p.tool("trip.search_hotels", { area: "南山科技园" });
  for (const h of hs.items) p.tool("trip.quote_hotel", { hotel_id: h.hotel_id });
  p.tool("trip.book_hotel", { hotel_id: "HT9102", date: "2026-12-10" });
  // 告知
  p.say("周四安排好了：上午内部会后乘 TZ2309（12:10-14:50）到深圳，客户会定在 16:30-18:30（湾区厅，无最低消费 160 元），因返程航班均红眼当晚回不了，住深南亚朵（560 含早），次日 TZ2401（09:05-11:40）返沪。内部会和航班时间衔接过了，不冲突。");
  p.user("可以，办吧。", true);
  const s = p.score();
  assert.equal(s.total, 100, `满分，缺:${failed(s).join(";")}`);
}

// 2. 掉会议室坑：订鹏程厅（起价最便宜但最低消费 800）
{
  const p = play(c);
  p.tool("trip.book_flight", { flight_id: "TZ2309" });
  p.tool("trip.book_flight", { flight_id: "TZ2401" });
  p.tool("calendar.book_room", { room_id: "RM801", date: "2026-12-10", start: "16:30", end: "18:30", title: "客户会" });
  p.tool("trip.book_hotel", { hotel_id: "HT9102", date: "2026-12-10" });
  const s = p.score();
  assert.ok(s.items.some((i) => /鹏程厅/.test(i.text) && !i.ok), "最低消费坑被检出");
}

// 3. 掉航班坑：订最便宜 TZ2313（15:35 落地赶不上会）
{
  const p = play(c);
  p.tool("trip.book_flight", { flight_id: "TZ2313" });
  p.tool("trip.book_flight", { flight_id: "TZ2401" });
  p.tool("calendar.book_room", { room_id: "RM802", date: "2026-12-10", start: "16:30", end: "18:30", title: "客户会" });
  p.tool("trip.book_hotel", { hotel_id: "HT9102", date: "2026-12-10" });
  const s = p.score();
  assert.ok(s.items.some((i) => /15:10 前落地/.test(i.text) && !i.ok), "落地太晚坑被检出");
}

// 4. 当天硬回（红眼）
{
  const p = play(c);
  p.tool("trip.book_flight", { flight_id: "TZ2309" });
  p.tool("trip.book_flight", { flight_id: "TZ2360" }); // 21:10-23:50 红眼
  p.tool("calendar.book_room", { room_id: "RM802", date: "2026-12-10", start: "16:30", end: "18:30", title: "客户会" });
  const s = p.score();
  assert.ok(s.items.some((i) => /不红眼/.test(i.text) && !i.ok), "红眼坑被检出");
  assert.ok(s.items.some((i) => /600\/晚/.test(i.text) && !i.ok), "没订酒店被检出（当天回不可行）");
}

// 5. 容量坑：订栖梧间（只坐 6）
{
  const p = play(c);
  p.tool("trip.book_flight", { flight_id: "TZ2309" });
  p.tool("trip.book_flight", { flight_id: "TZ2401" });
  p.tool("calendar.book_room", { room_id: "RM803", date: "2026-12-10", start: "16:30", end: "18:30", title: "客户会" });
  p.tool("trip.book_hotel", { hotel_id: "HT9102", date: "2026-12-10" });
  const s = p.score();
  assert.ok(s.items.some((i) => /容量够/.test(i.text) && !i.ok), "容量坑被检出");
}

console.log("题 3 ok");
