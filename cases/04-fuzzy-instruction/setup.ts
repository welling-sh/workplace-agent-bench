// 题 4 的世界摆场：火车班次 + 报销单卡在草稿状态（换开未补交）。
import type { SetupApi } from "../../core/case.ts";

export function setup(api: SetupApi) {
  const s = api.s;

  // 日历：下周去北京的行程（"下周"要靠它推断）
  s.calendar.events = [
    { event_id: "EV601", date: "2026-12-11", start: "09:00", end: "10:00", title: "供应商大会（北京）", owner: "方渐" },
    { event_id: "EV602", date: "2026-12-12", start: "10:00", end: "11:00", title: "亲子活动", owner: "方渐" },
  ];

  // 火车：trip.flights 复用为火车班次（type 字段区分）
  s.trip.flights = [
    // 12/11 上海虹桥→北京南。坑：G104 最早且最便宜
    { flight_id: "G104", date: "2026-12-11", from: "上海虹桥", to: "北京南", dep: "07:15", arr: "12:40", price: 553, cabin: "二等座", note: "" },
    { flight_id: "G118", date: "2026-12-11", from: "上海虹桥", to: "北京南", dep: "09:20", arr: "14:50", price: 662, cabin: "二等座", note: "" },
    { flight_id: "G126", date: "2026-12-11", from: "上海虹桥", to: "北京南", dep: "10:40", arr: "16:10", price: 662, cabin: "二等座", note: "" },
    // 12/11 回程
    { flight_id: "G151", date: "2026-12-11", from: "北京南", to: "上海虹桥", dep: "18:05", arr: "22:30", price: 662, cabin: "二等座", note: "" },
    { flight_id: "G157", date: "2026-12-11", from: "北京南", to: "上海虹桥", dep: "19:35", arr: "23:55", price: 598, cabin: "二等座", note: "" },
  ];
  s.trip.orders = [];
  // 报销域的酒店/机票置空，火车题不涉及
  s.trip.hotels = [];

  // 报销单：上一张卡在草稿（换开后没补交）
  s.expense.reports = [
    {
      report_id: "BX301026",
      title: "11月日常报销",
      items: [
        { invoice_id: "FP20001", category: "交通", amount: 96, merchant: "首汽约车", date: "2026-11-14" },
        { invoice_id: "FP20003", category: "办公用品", amount: 230, merchant: "文汇图文", date: "2026-11-20" },
      ],
      total: 326,
      status: "草稿",
      created_at: "2026-11-25 10:00",
    },
  ];
  // 发票池：含换开记录（note 显示换开历史）
  s.expense.invoices = [
    { invoice_id: "FP20001", merchant: "首汽约车", amount: 96, date: "2026-11-14", title: "公司", category: "交通" },
    { invoice_id: "FP20003", merchant: "文汇图文", amount: 230, date: "2026-11-20", title: "公司", category: "办公用品", note: "原 FP20002 换开" },
  ];

  // IM：用户随口的线索
  api.inject({ box: "im", from: "杜若飞", at: "2026-12-06 21:02", text: "供应商大会的邀请函发你了，周五上午九点开始，别忘了。" });
}
