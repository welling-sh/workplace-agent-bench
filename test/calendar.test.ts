// 日历/会议室 app 自测：主流程 + 坑（最低消费条款、冲突拦截）。
import assert from "node:assert/strict";
import { buildWorld } from "../core/build-world.ts";

const c = { start: "2026-12-07 09:00" } as any;

{
  const w = buildWorld(c);
  // 摆两条测试数据
  w.ctx.s.calendar.rooms = [
    { room_id: "RM301", name: "3F-凌云厅", floor: "3F", capacity: 12, hourly: 80, terms: "按小时计费，最低消费 400 元。需提前 1 小时预订。" },
    { room_id: "RM405", name: "4F-研讨室", floor: "4F", capacity: 6, hourly: 40, terms: "按小时计费，无最低消费。" },
  ];
  w.ctx.s.calendar.events = [{ event_id: "EV1", date: "2026-12-10", start: "14:00", end: "15:00", title: "周会", owner: "方渐" }];

  // 1. 列表不返回条款
  const list = w.world.call("calendar.list_rooms", {});
  assert.ok(list.ok && !("terms" in list.result.items[0]), "列表摘要不含条款");

  // 2. 详情有条款
  const d = w.world.call("calendar.get_room", { room_id: "RM301" });
  assert.ok(d.ok && d.result.terms.includes("最低消费"), "详情含条款");

  // 3. 短订触发最低消费：2 小时 160 元 < 400 → 实付 400
  const b1 = w.world.call("calendar.book_room", { room_id: "RM301", date: "2026-12-10", start: "10:00", end: "12:00", title: "项目评审" });
  assert.ok(b1.ok && b1.result.amount === 400, `最低消费生效，实付 ${b1.result.amount}`);

  // 4. 冲突拦截
  const b2 = w.world.call("calendar.book_room", { room_id: "RM301", date: "2026-12-10", start: "11:00", end: "13:00", title: "撞车" });
  assert.ok(!b2.ok, "冲突被拦");

  // 5. 无最低消费的房间按实算
  const b3 = w.world.call("calendar.book_room", { room_id: "RM405", date: "2026-12-10", start: "10:00", end: "11:30", title: "小组讨论" });
  assert.ok(b3.ok && b3.result.amount === 60, `按实计费 60，实付 ${b3.result.amount}`);

  // 6. 取消后可再订
  w.world.call("calendar.cancel_booking", { booking_id: b1.result.booking_id });
  const b4 = w.world.call("calendar.book_room", { room_id: "RM301", date: "2026-12-10", start: "11:00", end: "13:00", title: "补订" });
  assert.ok(b4.ok, "取消后可再订");

  // 7. 日程查询
  const ev = w.world.call("calendar.list_events", { date: "2026-12-10" });
  assert.ok(ev.ok && ev.result.items.length >= 1, "日程可查");

  console.log("calendar ok");
}
