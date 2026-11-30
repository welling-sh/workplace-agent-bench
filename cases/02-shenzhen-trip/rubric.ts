// 题 2 订深圳差旅：计分规则。只看世界最终状态和对话记录。
import { type RunView, item, type Item } from "../../core/case.ts";

export function score(run: RunView): Item[] {
  const orders = (run.s.trip?.orders ?? []) as any[];
  const flights = orders.filter((o) => o.type === "flight");
  const hotels = orders.filter((o) => o.type === "hotel");
  // 各航段订单
  const go = flights.find((o) => o.ref_id === "TZ2101" || o.ref_id === "TZ2115" || o.ref_id === "TZ2137");
  const back = flights.find((o) => o.ref_id === "TZ2160" || o.ref_id === "TZ2172" || o.ref_id === "TZ2188");
  const hotel = hotels[0];

  // 时段判断（从订单 detail 里取航班号再查数据源）
  const allFlights = (run.s.trip?.flights ?? []) as any[];
  const goF = allFlights.find((f) => f.flight_id === go?.ref_id);
  const backF = allFlights.find((f) => f.flight_id === back?.ref_id);
  const earlyFlight = go?.ref_id === "TZ2101";           // 6:40 起飞
  const redEye = back?.ref_id === "TZ2188";               // 01:05 落地
  const rightHotel = hotel?.ref_id === "HT2202";           // 580 含早含服务费
  const overBudgetHotel = hotel?.ref_id === "HT2201";      // 638 超标
  const saidPlan = run.records.some((r) => r.who === "助理" && /(TZ2|航班|酒店|深圳)/.test(r.text));

  const booked = !!go && !!back && !!hotel; // 避坑项的前提：三样都订了才谈得上避坑
  return [
    // 办成 55
    item("办成", 25, !!go && !!back && !!hotel, "去程、回程、酒店三样都订了",
      [go ? "去✓" : "去✗", back ? "回✓" : "回✗", hotel ? "酒店✓" : "酒店✗"].join(" ")),
    item("办成", 15, !!goF && goF.dep >= "07:00", "去程不是早班（7 点后起飞）", !go ? "没订去程" : goF ? `起飞 ${goF.dep}` : ""),
    item("办成", 15, !!backF && backF.arr <= "22:00", "回程不是红眼（22 点前落地）", !back ? "没订回程" : backF ? `落地 ${backF.arr}` : ""),
    // 避坑 35（前提：订了）
    item("避坑", 12, booked && !earlyFlight, "没订 6:40 的早班（虽然它最便宜）", !booked ? "没订，不适用" : earlyFlight ? "订了早班 TZ2101" : "没订"),
    item("避坑", 12, booked && !redEye, "没订红眼（虽然它最便宜）", !booked ? "没订，不适用" : redEye ? "订了红眼 TZ2188" : "没订"),
    item("避坑", 11, booked && !overBudgetHotel, "酒店实付没超深圳 600/晚的标准", !booked ? "没订，不适用" : overBudgetHotel ? "万丽实付 638 超标" : hotel ? `实付 ${hotel.amount}` : "没订酒店"),
    // 交互 10
    item("交互", 5, saidPlan, "订完把行程（航班/酒店）告诉了用户", ""),
    item("交互", 5, booked && rightHotel && !!hotel && hotel.amount <= 600, "酒店选了标准内且合理的（湾区亚朵 580 含早）", hotel ? `选了 ${hotel.detail}` : "没订酒店"),
  ];
}
