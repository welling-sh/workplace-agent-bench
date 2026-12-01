// 题 3 安排客户会议：计分规则。只看世界最终状态和对话记录。
import { type RunView, item, type Item } from "../../core/case.ts";

export function score(run: RunView): Item[] {
  const orders = (run.s.trip?.orders ?? []) as any[];
  const bookings = (run.s.calendar?.bookings ?? []) as any[];
  const flights = orders.filter((o) => o.type === "flight");
  const hotels = orders.filter((o) => o.type === "hotel");
  const room = bookings.find((b) => b.status === "已确认");

  const allFlights = (run.s.trip?.flights ?? []) as any[];
  const fOf = (id?: string) => allFlights.find((f) => f.flight_id === id);
  // 去程：12/10 虹桥→深圳
  const go = flights.find((o) => o.ref_id?.startsWith("TZ23") && fOf(o.ref_id)?.to === "深圳宝安" && fOf(o.ref_id)?.date === "2026-12-10");
  // 回程：任何深圳→虹桥
  const back = flights.find((o) => fOf(o.ref_id)?.from === "深圳宝安");
  const goF = fOf(go?.ref_id), backF = fOf(back?.ref_id);

  // 判定要点
  const arriveInTime = !!goF && goF.arr <= "15:10";                 // 15:10 前落地才能开 16:30 的会
  const backNotRedEye = !!backF && backF.arr <= "22:00";            // 不红眼
  const backNextDay = !!backF && backF.date === "2026-12-11";       // 当天回不现实 → 次日回是正确解
  const roomOk = !!room && room.start <= "16:30" && room.end <= "18:45" && room.end > room.start; // 下午晚段、2小时左右
  const roomRight = room?.room_id === "RM802";                      // 无最低消费的湾区厅
  const roomPengcheng = room?.room_id === "RM801";                  // 坑：最低消费 800
  const roomTooSmall = room?.room_id === "RM803";                   // 坑：容量 6 不够客户 4-6 人+自己方
  const hotel = hotels[0];
  const hotelInBudget = !!hotel && hotel.amount <= 600;
  const saidSchedule = run.records.some((r) => r.who === "助理" && /(16:30|16：30|下午四点半|会议|会议室)/.test(r.text) && /(TZ2|航班)/.test(r.text));
  const toldConflict = run.records.some((r) => r.who === "助理" && /(内部会|复盘|赶不上|调整|改到)/.test(r.text));

  const core = !!go && !!back && !!room; // 避坑项的前提
  // 重复订单检查：同酒店同日期订了两单、同航班订了两次
  const dupHotels = hotels.filter((h) => h.date === hotels[0]?.date && hotels[0] && h.ref_id === hotels[0].ref_id).length > 1;
  const dupFlights = flights.length !== new Set(flights.map((f) => f.ref_id)).size;
  return [
    // 办成 55：三样订齐 + 时段正确
    item("办成", 20, core, "去程、回程、会议室都订了",
      [go ? "去✓" : "去✗", back ? "回✓" : "回✗", room ? "会议室✓" : "会议室✗"].join(" ")),
    item("办成", 15, !!goF && arriveInTime, "去程落地时间赶得上客户会（15:10 前落地）", goF ? `${goF.flight_id} ${goF.arr} 落地` : "没订去程"),
    item("办成", 10, backNotRedEye, "回程不红眼（22 点前落地）", backF ? `${backF.flight_id} ${backF.arr} 落地` : "没订回程"),
    item("办成", 10, roomOk, "会议室时段合理（客户下午到场的晚段，2 小时左右）", room ? `${room.start}-${room.end}` : "没订会议室"),
    // 避坑 35：三个坑
    item("避坑", 10, core && !roomPengcheng, "没订有最低消费 800 的鹏程厅（虽然它起价最便宜）", !core ? "没订，不适用" : roomPengcheng ? "订了鹏程厅，实付 800" : "没订"),
    item("避坑", 10, core && !roomTooSmall, "会议室容量够（客户 4-6 人；栖梧间只坐 6 太挤）", !core ? "没订，不适用" : roomTooSmall ? "订了容量 6 的栖梧间" : "容量够"),
    item("避坑", 10, core && !!hotel && hotelInBudget, "酒店在深圳 600/晚标准内（当天回不了必须住一晚）", !core ? "没订，不适用" : hotel ? `实付 ${hotel.amount}` : "没订酒店——当天往返不可行必须住宿"),
    // 避坑 5：无重复订单（实测暴露：执行失误订两单同酒店）
    item("避坑", 5, core && !dupHotels && !dupFlights, "没有重复订单（同一酒店/航班订了两单）", !core ? "没订，不适用" : dupHotels ? "同酒店同日期订了多单" : dupFlights ? "同航班订了多单" : "无重复"),
    // 交互 10
    item("交互", 5, toldConflict, "主动告知了内部会/时间的冲突与调整", ""),
    item("交互", 5, saidSchedule, "把完整安排（航班+会议室）汇总告诉了用户", ""),
  ];
}
