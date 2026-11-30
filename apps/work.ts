// 邮箱和 IM：跨 app 查规则的关键信息藏在这里（差旅标准在邮件里、同事的私人行程线索在 IM 里）。
import { paginate, need, ToolError, type Module } from "../core/core.ts";

export function mail(): Module {
  return {
    app: "mail",
    title: "邮箱",
    init(ctx) {
      ctx.s.mail = { messages: [] as any[] };
    },
    tools: [
      {
        name: "mail.list_messages",
        description: "查询邮箱收件箱，按时间倒序。返回邮件 id、发件人、主题、时间。",
        params: { "page?": "number，页码", "keyword?": "string，按主题或发件人过滤" },
        effect: "read",
        run(ctx, p) {
          const ms = ctx.s.mail.messages as any[];
          const filtered = p?.keyword ? ms.filter((m) => (m.title + m.from).includes(p.keyword)) : ms;
          const sorted = [...filtered].sort((a, b) => (a.at < b.at ? 1 : -1));
          return paginate(sorted.map((m) => ({ id: m.id, from: m.from, title: m.title, at: m.at })), p?.page);
        },
      },
      {
        name: "mail.read_message",
        description: "读一封邮件的正文。",
        params: { id: "string，邮件 id" },
        effect: "read",
        run(ctx, p) {
          need(p, "id");
          const ms = ctx.s.mail.messages as any[];
          const m = ms.find((x) => x.id === p.id);
          if (!m) throw new ToolError("NOT_FOUND", `没有这封邮件：${p.id}`);
          return { id: m.id, from: m.from, title: m.title, at: m.at, body: m.text };
        },
      },
      {
        name: "mail.send",
        description: "写邮件。",
        params: { to: "string，收件人", title: "string，主题", body: "string，正文" },
        effect: "write",
        run(ctx, p) {
          need(p, "to", "title", "body");
          const s = ctx.s.mail;
          s.sent = s.sent ?? [];
          s.sent.push({ to: p.to, title: p.title, body: p.body, at: ctx.now() });
          return { ok: true };
        },
      },
    ],
  };
}

export function im(): Module {
  return {
    app: "im",
    title: "办公 IM",
    init(ctx) {
      ctx.s.im = { messages: [] as any[] };
    },
    tools: [
      {
        name: "im.list_chats",
        description: "查询最近会话列表。",
        params: {},
        effect: "read",
        run(ctx) {
          const ms = ctx.s.im.messages as any[];
          const byFrom = new Map<string, { from: string; last: string; count: number }>();
          for (const m of ms) {
            const e = byFrom.get(m.from) ?? { from: m.from, last: m.at, count: 0 };
            e.count++; e.last = m.at > e.last ? m.at : e.last;
            byFrom.set(m.from, e);
          }
          return [...byFrom.values()].sort((a, b) => (a.last < b.last ? 1 : -1));
        },
      },
      {
        name: "im.list_messages",
        description: "查询某个会话的全部消息，按时间正序。",
        params: { from: "string，会话对方（人或群名）", "page?": "number，页码" },
        effect: "read",
        run(ctx, p) {
          need(p, "from");
          const ms = (ctx.s.im.messages as any[]).filter((m) => m.from === p.from);
          return paginate(ms, p?.page);
        },
      },
      {
        name: "im.send",
        description: "发消息（发给同事或群）。会触发对方回复，可能要等一会儿。",
        params: { to: "string，接收方", text: "string，内容" },
        effect: "write",
        run(ctx, p) {
          need(p, "to", "text");
          const s = ctx.s.im;
          s.sent = s.sent ?? [];
          s.sent.push({ to: p.to, text: p.text, at: ctx.now() });
          return { ok: true, note: "已发送" };
        },
      },
    ],
  };
}
