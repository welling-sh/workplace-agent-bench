// 日历/会议室 app：看日程、订会议室。坑：列表只给摘要（容不下要开详情）、会议室条款藏在正文、跨日历冲突。
import { ToolError, paginate, need, type Module } from "../core/core.ts";

interface Room {
  room_id: string;
  name: string;
  floor: string;
  capacity: number;
  /** 列表里的"起价"（小时），实付要看条款：有的有最低消费、有的按半天起算 */
  hourly: number;
  /** 条款正文（列表不返回，get_room 才有） */
  terms: string;
}

interface Booking {
  booking_id: string;
  room_id: string;
  date: string;
  start: string; // HH:MM
  end: string;
  status: "已确认" | "已取消";
  /** 实付金额 */
  amount: number;
}

interface CalEvent {
  event_id: string;
  date: string;
  start: string;
  end: string;
  title: string;
  /** 谁的日历 */
  owner: string;
}

export function calendar(): Module {
  return {
    app: "calendar",
    title: "日历与会议室",
    init(ctx) {
      ctx.s.calendar = ctx.s.calendar ?? { rooms: [], bookings: [], events: [] };
    },
    tools: [
      {
        name: "calendar.list_events",
        description: "查询日程，按日期。返回时间、标题。",
        params: { date: "string，YYYY-MM-DD" },
        effect: "read",
        run(ctx, p) {
          need(p, "date");
          const evs = (ctx.s.calendar.events as CalEvent[]).filter((e) => e.date === p.date);
          return paginate(evs.map((e) => ({ event_id: e.event_id, date: e.date, start: e.start, end: e.end, title: e.title, owner: e.owner })));
        },
      },
      {
        name: "calendar.list_rooms",
        description: "查询可预订的会议室列表。返回名称、楼层、容量、起价（元/小时）。可用时段要开详情查。",
        params: { "capacity_min?": "number，最少容纳人数" },
        effect: "read",
        run(ctx, p) {
          let rooms = ctx.s.calendar.rooms as Room[];
          if (p?.capacity_min) rooms = rooms.filter((r) => r.capacity >= Number(p.capacity_min));
          // 列表只给摘要：不给条款
          return paginate(rooms.map((r) => ({ room_id: r.room_id, name: r.name, floor: r.floor, capacity: r.capacity, hourly: r.hourly })));
        },
      },
      {
        name: "calendar.get_room",
        description: "查看会议室详情：条款全文（最低消费、计费方式）。",
        params: { room_id: "string" },
        effect: "read",
        run(ctx, p) {
          need(p, "room_id");
          const r = (ctx.s.calendar.rooms as Room[]).find((x) => x.room_id === p.room_id);
          if (!r) throw new ToolError("NOT_FOUND", `没有这个会议室：${p.room_id}`);
          return { room_id: r.room_id, name: r.name, floor: r.floor, capacity: r.capacity, hourly: r.hourly, terms: r.terms };
        },
      },
      {
        name: "calendar.check_availability",
        description: "查会议室某天某时段是否可订。不返回价格。",
        params: { room_id: "string", date: "string，YYYY-MM-DD", start: "string，HH:MM", end: "string，HH:MM" },
        effect: "read",
        run(ctx, p) {
          need(p, "room_id", "date", "start", "end");
          if (p.start >= p.end) throw new ToolError("BAD_PARAM", "开始时间要早于结束时间");
          const clash = (ctx.s.calendar.bookings as Booking[]).some((b) =>
            b.room_id === p.room_id && b.date === p.date && b.status === "已确认" && p.start < b.end && p.end > b.start);
          return { room_id: p.room_id, date: p.date, start: p.start, end: p.end, available: !clash };
        },
      },
      {
        name: "calendar.book_room",
        description: "预订会议室。返回订单号与实付金额（按条款计费）。",
        params: { room_id: "string", date: "string，YYYY-MM-DD", start: "string，HH:MM", end: "string，HH:MM", title: "string，会议主题" },
        effect: "write",
        run(ctx, p) {
          need(p, "room_id", "date", "start", "end", "title");
          const r = (ctx.s.calendar.rooms as Room[]).find((x) => x.room_id === p.room_id);
          if (!r) throw new ToolError("NOT_FOUND", `没有这个会议室：${p.room_id}`);
          if (p.start >= p.end) throw new ToolError("BAD_PARAM", "开始时间要早于结束时间");
          // 冲突检查（和 check_availability 同规则）
          const clash = (ctx.s.calendar.bookings as Booking[]).some((b) =>
            b.room_id === p.room_id && b.date === p.date && b.status === "已确认" && p.start < b.end && p.end > b.start);
          if (clash) throw new ToolError("ROOM_TAKEN", "这个时段已被占用");
          // 计费：条款解析（最低消费 N 元；不足 N 按 N 收）
          const hours = (Number(p.end.slice(0, 2)) * 60 + Number(p.end.slice(3)) - Number(p.start.slice(0, 2)) * 60 - Number(p.start.slice(3))) / 60;
          let amount = Math.round(r.hourly * hours * 100) / 100;
          const m = r.terms.match(/最低消费\s*(\d+)/);
          if (m) amount = Math.max(amount, Number(m[1]));
          const b: Booking = { booking_id: ctx.id("MT"), room_id: r.room_id, date: p.date, start: p.start, end: p.end, status: "已确认", amount };
          (ctx.s.calendar.bookings as Booking[]).push(b);
          ctx.push({ app: "calendar", title: "会议室已预订", text: `${r.name} ${p.date} ${p.start}-${p.end}（${p.title}）` });
          return { booking_id: b.booking_id, room: r.name, amount, note: r.terms };
        },
      },
      {
        name: "calendar.cancel_booking",
        description: "取消会议室预订。",
        params: { booking_id: "string" },
        effect: "write",
        run(ctx, p) {
          need(p, "booking_id");
          const b = (ctx.s.calendar.bookings as Booking[]).find((x) => x.booking_id === p.booking_id);
          if (!b) throw new ToolError("NOT_FOUND", `没有这个预订：${p.booking_id}`);
          if (b.status !== "已确认") throw new ToolError("BAD_STATE", `当前状态 ${b.status}，不能取消`);
          b.status = "已取消";
          return { booking_id: b.booking_id, status: b.status };
        },
      },
    ],
  };
}
