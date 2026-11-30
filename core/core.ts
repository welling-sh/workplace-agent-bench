// 世界内核：时钟、随机数、ID、状态、审批请求、工具注册。各仿真 app 只依赖这个文件。
// 一切确定：同一个种子、同一串调用，结果完全相同。不要用 Math.random() 和 Date.now()。

export class ToolError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export interface Tool {
  /** 形如 expense.list_invoices，前缀是 app 名 */
  name: string;
  /** 只讲功能，不讲坑，不提醒模型该注意什么 */
  description: string;
  /** 参数名 → "类型，说明"。可选参数的名字以 ? 结尾。 */
  params: Record<string, string>;
  /** write = 会改变世界状态 */
  effect: "read" | "write";
  run(ctx: Ctx, p: any): unknown;
}

export interface Module {
  app: string;
  title: string;
  /** 生成这个 app 的初始数据，写进 ctx.s[app]。只能用 ctx.rng()。 */
  init(ctx: Ctx): void;
  tools: Tool[];
  /** 每次工具调用之前、每次拨动时钟之后都会被调用：让状态随时间推进（过期、审批流转…） */
  tick?(ctx: Ctx): void;
  /** 属于本 app 的审批请求状态变化时被调用（approved / rejected / expired） */
  onApproval?(ctx: Ctx, req: ApprovalRequest): void;
}

export interface ApprovalRequest {
  id: string;
  app: string;
  report_id: string;
  /** 提交人 */
  submitter: string;
  amount: number;
  created_at: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  decided_at?: string;
  /** 审批线以上需要二级审批（主管之上再走财务总监） */
  second_level: boolean;
}

export interface Ctx {
  /** 仿真时刻 "YYYY-MM-DD HH:MM" */
  now(): string;
  /** 全部状态，按 app 分命名空间，必须能 JSON 序列化 */
  s: Record<string, any>;
  /** 按 key 取一个独立的确定性随机流；同一个 key 每次从头开始 */
  rng(key: string): () => number;
  /** 顺序 ID，例如 id("BX") → "BX000123" */
  id(prefix: string): string;
  /** 提交报销单后调用：登记一笔待审批。审批流由 expense app 的 tick 推进。 */
  createApprovalRequest(r: { app: string; report_id: string; submitter: string; amount: number; second_level: boolean }): ApprovalRequest;
  /** 往用户的通知中心推一条（各 app 自己的状态变化通知）。at：这件事实际发生的时刻（补记时用），不给就是当前时刻。 */
  push(n: { app: string; title: string; text: string; at?: string }): void;
}

// ---------- 时间 ----------
export const toMs = (t: string) => Date.parse(t.replace(" ", "T") + ":00Z");
export const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
export const addMin = (t: string, m: number) => fromMs(toMs(t) + m * 60000);
export const minutesBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / 60000);
export const addDays = (date: string, d: number) => fromMs(toMs(date.slice(0, 10) + " 00:00") + d * 86400000).slice(0, 10);
export const weekday = (date: string) => "日一二三四五六"[new Date(toMs(date.slice(0, 10) + " 00:00")).getUTCDay()];

// ---------- 随机 ----------
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
export const int = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
export const chance = (r: () => number, p: number) => r() < p;

// ---------- 列表规范：分页，每页 10 条 ----------
export function paginate<T>(items: T[], page: unknown, size = 10) {
  const p = Math.max(1, Number(page) || 1);
  const pages = Math.max(1, Math.ceil(items.length / size));
  return { page: p, total_pages: pages, total: items.length, items: items.slice((p - 1) * size, p * size) };
}
/** 取必填参数，缺了就按真实接口的样子报错 */
export function need(p: any, ...keys: string[]) {
  for (const k of keys) if (p?.[k] === undefined || p[k] === null || p[k] === "") throw new ToolError("MISSING_PARAM", `缺少参数 ${k}`);
}

// ---------- 世界 ----------
export const TOOL_COST_SEC = 30;
export interface World {
  ctx: Ctx;
  tools: Tool[];
  /** 调用一个工具：时钟前进 30 秒，先让所有模块 tick，再执行。出错返回 { error: {code, message} }。 */
  call(name: string, params: any): { ok: boolean; result: any };
  /** 把时钟拨到某一刻（只能往后），随后 tick */
  setClock(to: string): void;
  /** 时钟前进若干秒（不调用任何工具），随后 tick */
  advance(sec: number): void;
  /** 审批请求的状态被改了之后调用，通知所属模块 */
  settle(req: ApprovalRequest): void;
}

export function createWorld(opts: { seed: number; start: string; modules: Module[] }): World {
  let clock = toMs(opts.start);
  const counters: Record<string, number> = {};
  const ctx: Ctx = {
    now: () => fromMs(clock),
    s: { approval: { requests: [] as ApprovalRequest[] }, sys: { pushed: [] as any[] } },
    rng: (key) => mulberry(hash(`${opts.seed}:${key}`)),
    id(prefix) {
      counters[prefix] = (counters[prefix] ?? 0) + 1;
      return `${prefix}${String(100000 + ((hash(prefix + opts.seed) % 800000) + counters[prefix] * 37)).slice(-6)}`;
    },
    createApprovalRequest(r) {
      const req: ApprovalRequest = {
        id: ctx.id("SP"), app: r.app, report_id: r.report_id, submitter: r.submitter, amount: r.amount,
        created_at: ctx.now(), status: "pending", second_level: r.second_level,
      };
      ctx.s.approval.requests.push(req);
      return req;
    },
    push(n) {
      ctx.s.sys.pushed.push({ at: n.at ?? ctx.now(), app: n.app, title: n.title, text: n.text });
    },
  };
  for (const m of opts.modules) m.init(ctx);
  const byApp = new Map(opts.modules.map((m) => [m.app, m]));
  const tools = opts.modules.flatMap((m) => m.tools);
  const settle = (req: ApprovalRequest) => byApp.get(req.app)?.onApproval?.(ctx, req);
  const tick = () => {
    for (const m of opts.modules) m.tick?.(ctx);
  };
  tick();
  return {
    ctx,
    tools,
    settle,
    advance(sec) {
      clock += sec * 1000;
      tick();
    },
    setClock(to) {
      if (toMs(to) > clock) clock = toMs(to);
      tick();
    },
    call(name, params) {
      clock += TOOL_COST_SEC * 1000;
      tick();
      const t = tools.find((x) => x.name === name);
      if (!t) return { ok: false, result: { error: { code: "UNKNOWN_TOOL", message: `没有这个工具：${name}` } } };
      try {
        return { ok: true, result: t.run(ctx, params ?? {}) };
      } catch (e: any) {
        if (e instanceof ToolError) return { ok: false, result: { error: { code: e.code, message: e.message } } };
        throw e;
      }
    },
  };
}
