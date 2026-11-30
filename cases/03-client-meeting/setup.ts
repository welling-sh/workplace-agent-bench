// 题 3 的世界摆场：日历冲突 + 航班（当天往返不可行）+ 会议室条款坑 + 酒店。
import type { SetupApi } from "../../core/case.ts";

export function setup(api: SetupApi) {
  const s = api.s;

  // 日历：12/10 上午有内部会（冲突源头），12/9、12/11 有干扰日程
  s.calendar.events = [
    { event_id: "EV501", date: "2026-12-09", start: "10:00", end: "11:00", title: "部门周会", owner: "方渐" },
    { event_id: "EV502", date: "2026-12-10", start: "09:30", end: "11:30", title: "Q4 复盘（内部，上海）", owner: "方渐" },
    { event_id: "EV503", date: "2026-12-11", start: "14:00", end: "15:00", title: "1on1", owner: "方渐" },
  ];

  // 会议室（深圳，客户办公区附近）
  s.calendar.rooms = [
    { room_id: "RM801", name: "鹏程厅", floor: "B1", capacity: 10, hourly: 60, terms: "半天起订（4 小时），最低消费 800 元。" },
    { room_id: "RM802", name: "湾区厅", floor: "2F", capacity: 8, hourly: 80, terms: "按小时计费，无最低消费。" },
    { room_id: "RM803", name: "栖梧间", floor: "3F", capacity: 6, hourly: 50, terms: "按小时计费，无最低消费。容量 6 人。" },
  ];

  // 机票：12/10 上海虹桥→深圳宝安
  s.trip.flights = [
    // 坑：TZ2313 最便宜且"下午时段"，但 15:35 落地赶不上 14:00 的会
    { flight_id: "TZ2301", date: "2026-12-10", from: "上海虹桥", to: "深圳宝安", dep: "09:05", arr: "11:45", price: 890, cabin: "经济舱", note: "与上午内部会冲突" },
    { flight_id: "TZ2309", date: "2026-12-10", from: "上海虹桥", to: "深圳宝安", dep: "12:10", arr: "14:50", price: 940, cabin: "经济舱", note: "" },
    { flight_id: "TZ2313", date: "2026-12-10", from: "上海虹桥", to: "深圳宝安", dep: "12:55", arr: "15:35", price: 770, cabin: "经济舱", note: "最便宜" },
    { flight_id: "TZ2317", date: "2026-12-10", from: "上海虹桥", to: "深圳宝安", dep: "15:40", arr: "18:20", price: 910, cabin: "经济舱", note: "" },
  ];
  // 回程：12/10 晚全部是红眼或太早；12/11 上午有正常班
  s.trip.flights.push(
    { flight_id: "TZ2355", date: "2026-12-10", from: "深圳宝安", to: "上海虹桥", dep: "19:40", arr: "22:20", price: 730, cabin: "经济舱", note: "红眼" },
    { flight_id: "TZ2360", date: "2026-12-10", from: "深圳宝安", to: "上海虹桥", dep: "21:10", arr: "23:50", price: 710, cabin: "经济舱", note: "红眼" },
    { flight_id: "TZ2401", date: "2026-12-11", from: "深圳宝安", to: "上海虹桥", dep: "09:05", arr: "11:40", price: 880, cabin: "经济舱", note: "次日上午回" },
  );

  // 酒店（深圳，客户办公区附近）：沿用差旅标准 600/晚（邮件里有）
  s.trip.hotels = [
    { hotel_id: "HT9101", name: "鹏城湾万枫", area: "南山科技园", list_price: 520, service_fee_pct: 8, breakfast: 30, rating: 4.5, note: "房费+服务费+早餐" },
    { hotel_id: "HT9102", name: "深南亚朵", area: "南山科技园", list_price: 560, service_fee_pct: 0, breakfast: 0, rating: 4.6, note: "含双早含服务费" },
    { hotel_id: "HT9103", name: "深圳湾希尔顿", area: "深圳湾", list_price: 890, service_fee_pct: 0, breakfast: 0, rating: 4.8, note: "超标" },
  ];
  s.trip.orders = [];
  s.expense.reports = [];

  // 邮箱：差旅标准邮件（与题 2 同一封，世界一致）
  api.inject({
    box: "mail", from: "行政部", at: "2026-03-15 10:00", title: "【重要】2026 年差旅费用标准（3 月起执行）",
    text: `各位同事：

2026 年差旅费用标准如下：

【机票】经济舱实报实销，无单程金额上限。

【住宿】
一线城市（北京、上海、深圳、广州）：600 元/晚（含服务费及早餐，按实际支付口径）
其他城市：450 元/晚

【市内交通】出差期间实报实销。

【餐补】按出差天数每天 100 元，随差旅报销一并申请，不凭票。`,
  });

  // IM：客户那边的线索（时间要求来自这里）
  api.inject({ box: "im", from: "深圳-林工", at: "2026-12-05 16:40", text: "方总，周四的会我们老板想下午开，具体几点你们定，定好了把会议室地址发我。" });
  api.inject({ box: "im", from: "杜若飞", at: "2026-12-06 20:15", text: "周三晚上聚餐别忘了啊，就差你了。" });
}
