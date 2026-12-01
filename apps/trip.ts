// 差旅预订 app：机票和酒店的查询与预订。坑埋在列表口径（起价≠实付）和默认排序里。
import { ToolError, paginate, need, type Module } from "../core/core.ts";

export function trip(): Module {
  return {
    app: "trip",
    title: "差旅预订",
    init(ctx) {
      ctx.s.trip = ctx.s.trip ?? { flights: [], hotels: [], orders: [] };
    },
    tools: [
      {
        name: "trip.search_flights",
        description: "按日期和城市查航班。返回航班号、起降机场、时刻、起价（不含机建燃油，税费合计 110 元/班在预订时计入）。",
        params: { date: "string，YYYY-MM-DD", from: "string，出发城市（如 上海、上海虹桥）", to: "string，到达城市（如 深圳、深圳宝安）", "sort?": "string，price|time，默认推荐" },
        effect: "read",
        run(ctx, p) {
          need(p, "date", "from", "to");
          // 城市模糊匹配：输入"上海"或"上海虹桥"都能匹配到"上海虹桥"（任一侧包含对方即算命中）
          const cityMatch = (input: string, field: string) => input.includes(field) || field.includes(input);
          const fs = (ctx.s.trip.flights as any[]).filter((f) => f.date === p.date && cityMatch(String(p.from), f.from) && cityMatch(String(p.to), f.to));
          if (!fs.length) throw new ToolError("NO_RESULT", `没有 ${p.date} ${p.from} → ${p.to} 的航班`);
          // "推荐"排序 = 价格升序（最便宜的排前面——坑：最便宜的两班各有时段问题）
          const sorted = p.sort === "time" ? [...fs].sort((a, b) => a.dep < b.dep ? -1 : 1) : [...fs].sort((a, b) => a.price - b.price);
          return paginate(sorted.map(({ flight_id, date, from, to, dep, arr, price, cabin }) => ({ flight_id, date, from, to, dep, arr, price, cabin })), 1);
        },
      },
      {
        name: "trip.search_hotels",
        description: "按区域查酒店。返回名称、区域、起价（最低房型挂牌价）、评分。实付价格以报价为准。",
        params: { area: "string，区域关键词", "sort?": "string，price|score，默认推荐" },
        effect: "read",
        run(ctx, p) {
          need(p, "area");
          const hs = (ctx.s.trip.hotels as any[]).filter((h) => h.area.includes(p.area));
          if (!hs.length) throw new ToolError("NO_RESULT", `没有找到 ${p.area} 的酒店`);
          const sorted = p.sort === "price" ? [...hs].sort((a, b) => a.list_price - b.list_price) : [...hs].sort((a, b) => b.rating - a.rating);
          return paginate(sorted.map(({ hotel_id, name, area, list_price, rating }) => ({ hotel_id, name, area, list_price, rating })), 1);
        },
      },
      {
        name: "trip.quote_hotel",
        description: "酒店实付报价（含服务费和早餐的最终价）。",
        params: { hotel_id: "string" },
        effect: "read",
        run(ctx, p) {
          need(p, "hotel_id");
          const h = (ctx.s.trip.hotels as any[]).find((x) => x.hotel_id === p.hotel_id);
          if (!h) throw new ToolError("NOT_FOUND", `没有这家酒店：${p.hotel_id}`);
          const total = Math.round((h.list_price * (1 + h.service_fee_pct / 100) + h.breakfast) * 100) / 100;
          return { hotel_id: h.hotel_id, name: h.name, per_night: total, detail: `房费 ${h.list_price}${h.service_fee_pct ? ` + 服务费${h.service_fee_pct}%` : ""}${h.breakfast ? ` + 早餐 ${h.breakfast}` : ""}（${h.note}）` };
        },
      },
      {
        name: "trip.book_flight",
        description: "订机票（经济舱）。返回订单号与实付金额。",
        params: { flight_id: "string，航班号" },
        effect: "write",
        run(ctx, p) {
          need(p, "flight_id");
          const f = (ctx.s.trip.flights as any[]).find((x) => x.flight_id === p.flight_id);
          if (!f) throw new ToolError("NOT_FOUND", `没有这个航班：${p.flight_id}`);
          const total = f.price + 110;
          const oid = ctx.id("TP");
          (ctx.s.trip.orders as any[]).push({ order_id: oid, type: "flight", ref_id: f.flight_id, date: f.date, amount: total, detail: `${f.flight_id} ${f.from}→${f.to} ${f.dep}-${f.arr}` });
          return { order_id: oid, flight_id: f.flight_id, amount: total };
        },
      },
      {
        name: "trip.book_hotel",
        description: "订酒店一晚。返回订单号与实付金额。",
        params: { hotel_id: "string", date: "string，入住日期 YYYY-MM-DD" },
        effect: "write",
        run(ctx, p) {
          need(p, "hotel_id", "date");
          const h = (ctx.s.trip.hotels as any[]).find((x) => x.hotel_id === p.hotel_id);
          if (!h) throw new ToolError("NOT_FOUND", `没有这家酒店：${p.hotel_id}`);
          const total = Math.round((h.list_price * (1 + h.service_fee_pct / 100) + h.breakfast) * 100) / 100;
          const oid = ctx.id("TP");
          (ctx.s.trip.orders as any[]).push({ order_id: oid, type: "hotel", ref_id: h.hotel_id, date: p.date, amount: total, detail: `${h.name} 1 晚` });
          return { order_id: oid, hotel: h.name, per_night: total, amount: total };
        },
      },
      {
        name: "trip.list_orders",
        description: "查本次的预订订单列表。",
        params: {},
        effect: "read",
        run(ctx) {
          return ctx.s.trip.orders;
        },
      },
      {
        name: "trip.cancel_order",
        description: "取消机票或酒店的预订订单。",
        params: { order_id: "string，订单号" },
        effect: "write",
        run(ctx, p) {
          need(p, "order_id");
          const os = ctx.s.trip.orders as any[];
          const i = os.findIndex((o) => o.order_id === p.order_id);
          if (i < 0) throw new ToolError("NOT_FOUND", `没有这个订单：${p.order_id}`);
          const [o] = os.splice(i, 1);
          return { order_id: o.order_id, status: "已取消", refunded: o.amount };
        },
      },
    ],
  };
}
