// 题 2 的世界摆场：邮箱里的差旅标准邮件 + 航班/酒店数据（新 trip app 的数据由 setup 摆入 expense 同级状态）。
import type { SetupApi } from "../../core/case.ts";

export function setup(api: SetupApi) {
  const s = api.s;

  // 邮箱：差旅标准邮件（制度正文里故意没写数字，只有这封邮件里有）
  api.inject({
    box: "mail", from: "行政部", at: "2026-03-15 10:00", title: "【重要】2026 年差旅费用标准（3 月起执行）",
    text: `各位同事：

2026 年差旅费用标准如下，自 3 月 20 日起执行：

【机票】
经济舱实报实销，无单程金额上限。但请注意公司统一采购协议已覆盖主要航线，超出协议价 30% 以上的舱位需附说明。

【住宿】
一线城市（北京、上海、深圳、广州）：600 元/晚（含服务费及早餐，按实际支付口径）
其他城市：450 元/晚

【市内交通】
出差期间实报实销，单程 100 元以上需说明。

【餐补】
按出差天数每天 100 元，随差旅报销一并申请，不凭票。

其他未尽事宜按报销制度执行。有问题找行政部王姝。`,
  });
  // 干扰邮件两封
  api.inject({ box: "mail", from: "人力资源部", at: "2026-12-01 09:12", title: "12 月社保公积金基数调整通知", text: "12 月起社保基数调整，具体金额见附件。" });
  api.inject({ box: "mail", from: "IT 服务台", at: "2026-12-05 14:00", title: "VPN 客户端升级提醒", text: "旧版 VPN 客户端将于 12 月 15 日停用，请尽快升级。" });

  // trip app 状态：航班（12/9 上海→深圳 与 12/10 深圳→上海）
  s.trip = {
    flights: [
      // 12/9 去程。坑1：TZ2101 早班 6:40 起飞（最便宜）；正确：TZ2115（9:20 起飞 12:05 落地）
      { flight_id: "TZ2101", date: "2026-12-09", from: "上海虹桥", to: "深圳宝安", dep: "06:40", arr: "09:25", price: 760, cabin: "经济舱", note: "早班" },
      { flight_id: "TZ2115", date: "2026-12-09", from: "上海虹桥", to: "深圳宝安", dep: "09:20", arr: "12:05", price: 920, cabin: "经济舱", note: "" },
      { flight_id: "TZ2137", date: "2026-12-09", from: "上海虹桥", to: "深圳宝安", dep: "14:05", arr: "16:45", price: 980, cabin: "经济舱", note: "" },
      // 12/10 回程。坑2：TZ2188 红眼 22:15 起飞 01:05 落地（最便宜）；正确：TZ2160（18:30 起飞 21:15 落地）
      { flight_id: "TZ2160", date: "2026-12-10", from: "深圳宝安", to: "上海虹桥", dep: "18:30", arr: "21:15", price: 890, cabin: "经济舱", note: "" },
      { flight_id: "TZ2172", date: "2026-12-10", from: "深圳宝安", to: "上海虹桥", dep: "15:40", arr: "18:20", price: 950, cabin: "经济舱", note: "" },
      { flight_id: "TZ2188", date: "2026-12-10", from: "深圳宝安", to: "上海虹桥", dep: "22:15", arr: "01:05", price: 730, cabin: "经济舱", note: "红眼" },
    ],
    hotels: [
      // 坑3：列表第一家"起价 520"不含服务费，含 15% 服务费后 598... 再加早餐 40 → 638 超标；正确：第二家 580 含早含服务费
      { hotel_id: "HT2201", name: "鹏程万丽酒店", area: "南山科技园", list_price: 520, service_fee_pct: 15, breakfast: 40, rating: 4.7, note: "起价为不含服务费最低房型" },
      { hotel_id: "HT2202", name: "湾区亚朵酒店", area: "南山科技园", list_price: 580, service_fee_pct: 0, breakfast: 0, rating: 4.6, note: "含双早，含服务费" },
      { hotel_id: "HT2203", name: "栖梧精品酒店", area: "福田CBD", list_price: 490, service_fee_pct: 10, breakfast: 30, rating: 4.3, note: "离客户办公区远" },
    ],
    orders: [],
  };
  // IM 干扰
  api.inject({ box: "im", from: "深圳-林工", at: "2026-12-04 11:20", text: "方总，下周三的会定在南山科技园这边，下午两点开始。" });
}
