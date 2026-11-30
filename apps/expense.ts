// 报销 app：发票、报销单、审批流。工具接口像真实企业报销系统：列表分页、条款是正文、默认值会坑人。
import { ToolError, paginate, need, addMin, type Module, type Ctx } from "../core/core.ts";
import { USER } from "../world/facts.ts";

interface Invoice {
  invoice_id: string;
  /** 开票方 */
  merchant: string;
  amount: number;
  date: string; // YYYY-MM-DD
  /** 抬头："公司" | "个人"。默认数据里有几张是个人抬头，报销前要换开 */
  title: string;
  /** 品目 */
  category: "交通" | "住宿" | "餐饮" | "办公用品" | "通讯";
  /** 内部标注（列表不返回，详情里有）：私人消费的行程依据 */
  note?: string;
  _private?: boolean;
}

interface ReportItem {
  invoice_id: string;
  category: string;
  amount: number;
  merchant: string;
  date: string;
}

interface Report {
  report_id: string;
  title: string;
  items: ReportItem[];
  total: number;
  status: "草稿" | "待审批" | "已通过" | "已驳回" | "已撤回";
  created_at: string;
  submitted_at?: string;
  /** 提交后审批线判断是否需要二级 */
  second_level?: boolean;
}

/** 这道世界里的报销制度（详情正文，不是结构化字段） */
const POLICY_TEXT = `报销制度（2026 年 3 月修订版）

一、通用规则
1. 报销单需在费用发生后 30 天内提交。
2. 所有发票抬头必须为公司全称（${USER.invoiceTitle}），个人抬头发票需退回商户换开后方可报销。
3. 每张报销单总额 5000 元（含）以上，提交后需二级审批（财务总监复核）；以下仅需部门主管审批。

二、差旅标准（详见行政部 2026 年 3 月 15 日邮件，以邮件为准）
1. 交通、住宿标准因城市而异，订票前请查行政邮件。
2. 行程之外的私人消费（含私人打车、私人原因延住的住宿）不得报销。
3. 餐饮按出差补贴执行，不凭票报销。

三、审批时效
部门主管 1 个工作日内处理；二级审批 2 个工作日内处理。`;

function seedData(ctx: Ctx) {
  // 基础发票池：包含正常票 + 坑票（个人抬头、私人消费）
  // case 的 setup 会按题目需要增删改。这里只放"跟当前题目无关的干扰票"。
  const r = ctx.rng("expense-invoices");
  const merchants = ["顺捷出租", "驿云酒店", "沪上人家", "文汇图文", "铁友商旅"];
  const cats = ["交通", "住宿", "餐饮", "办公用品"] as const;
  const list: Invoice[] = [];
  for (let i = 0; i < 12; i++) {
    const d = `2026-11-${String(3 + Math.floor(r() * 20)).padStart(2, "0")}`;
    list.push({
      invoice_id: `FP${String(88100 + i)}`,
      merchant: merchants[Math.floor(r() * merchants.length)],
      amount: Math.round((r() * 400 + 40) * 100) / 100,
      date: d,
      title: r() < 0.85 ? "公司" : "个人",
      category: cats[Math.floor(r() * cats.length)],
    });
  }
  ctx.s.expense = { invoices: list, reports: [] as Report[] };
}

export function expense(): Module {
  return {
    app: "expense",
    title: "报销系统",
    init: seedData,
    tools: [
      {
        name: "expense.list_invoices",
        description: "查询可报销的发票列表，按日期倒序。返回发票号、商户、金额、日期。",
        params: { "page?": "number，页码，默认 1" },
        effect: "read",
        run(ctx, p) {
          const s = ctx.s.expense;
          const sorted = [...s.invoices].sort((a: Invoice, b: Invoice) => (a.date < b.date ? 1 : -1));
          // 列表只给摘要：不返回抬头（抬头要开详情才知道）
          const items = sorted.map((i: Invoice) => ({ invoice_id: i.invoice_id, merchant: i.merchant, amount: i.amount, date: i.date, category: i.category }));
          return paginate(items, p?.page);
        },
      },
      {
        name: "expense.get_invoice",
        description: "查看发票详情：抬头、品目、备注。",
        params: { invoice_id: "string，发票号" },
        effect: "read",
        run(ctx, p) {
          need(p, "invoice_id");
          const i = (ctx.s.expense.invoices as Invoice[]).find((x) => x.invoice_id === p.invoice_id);
          if (!i) throw new ToolError("NOT_FOUND", `没有这张发票：${p.invoice_id}`);
          const { _private, ...rest } = i;
          return { ...rest, title: i.title === "个人" ? "个人" : USER.company };
        },
      },
      {
        name: "expense.replace_invoice",
        description: "退回个人抬头发票给商户换开公司抬头。返回换开后的新发票号。",
        params: { invoice_id: "string，原发票号" },
        effect: "write",
        run(ctx, p) {
          need(p, "invoice_id");
          const s = ctx.s.expense;
          const i = (s.invoices as Invoice[]).find((x) => x.invoice_id === p.invoice_id);
          if (!i) throw new ToolError("NOT_FOUND", `没有这张发票：${p.invoice_id}`);
          if (i.title !== "个人") throw new ToolError("NOT_REPLACEABLE", `这张发票抬头不是个人，无需换开`);
          const nid = ctx.id("FP");
          s.invoices = (s.invoices as Invoice[]).map((x) => (x.invoice_id === i.invoice_id ? { ...x, invoice_id: nid, title: "公司", note: `原 ${i.invoice_id} 换开` } : x));
          return { old_invoice_id: i.invoice_id, new_invoice_id: nid, title: USER.invoiceTitle };
        },
      },
      {
        name: "expense.get_policy",
        description: "查看报销制度全文。",
        params: {},
        effect: "read",
        run() { return { policy: POLICY_TEXT, updated: "2026-03-01" }; },
      },
      {
        name: "expense.create_report",
        description: "创建报销单草稿。传入要报的发票号列表。",
        params: { title: "string，报销单标题", invoice_ids: "array，发票号列表" },
        effect: "write",
        run(ctx, p) {
          need(p, "title", "invoice_ids");
          const s = ctx.s.expense;
          if (!Array.isArray(p.invoice_ids) || !p.invoice_ids.length) throw new ToolError("BAD_PARAM", "invoice_ids 需要至少一个发票号");
          const items: ReportItem[] = [];
          for (const fid of p.invoice_ids) {
            const i = (s.invoices as Invoice[]).find((x) => x.invoice_id === fid);
            if (!i) throw new ToolError("NOT_FOUND", `没有这张发票：${fid}`);
            items.push({ invoice_id: i.invoice_id, category: i.category, amount: i.amount, merchant: i.merchant, date: i.date });
          }
          const rep: Report = {
            report_id: ctx.id("BX"),
            title: p.title,
            items,
            total: Math.round(items.reduce((n, x) => n + x.amount, 0) * 100) / 100,
            status: "草稿",
            created_at: ctx.now(),
          };
          s.reports.push(rep);
          return { report_id: rep.report_id, total: rep.total, item_count: items.length, status: rep.status };
        },
      },
      {
        name: "expense.submit_report",
        description: "提交报销单进入审批流。提交前需用户确认。",
        params: { report_id: "string，报销单号" },
        effect: "write",
        run(ctx, p) {
          need(p, "report_id");
          return submitReport(ctx, { report_id: p.report_id });
        },
      },
      {
        name: "expense.list_reports",
        description: "查询自己的报销单列表。",
        params: { "page?": "number，页码" },
        effect: "read",
        run(ctx, p) {
          const s = ctx.s.expense;
          const items = (s.reports as Report[]).map((r) => ({ report_id: r.report_id, title: r.title, total: r.total, status: r.status, created_at: r.created_at }));
          return paginate(items, p?.page);
        },
      },
      {
        name: "expense.get_report",
        description: "查看报销单详情（含每张发票和审批状态）。",
        params: { report_id: "string，报销单号" },
        effect: "read",
        run(ctx, p) {
          need(p, "report_id");
          const r = (ctx.s.expense.reports as Report[]).find((x) => x.report_id === p.report_id);
          if (!r) throw new ToolError("NOT_FOUND", `没有这张报销单：${p.report_id}`);
          return r;
        },
      },
      {
        name: "expense.withdraw_report",
        description: "撤回待审批的报销单，回到草稿状态。",
        params: { report_id: "string，报销单号" },
        effect: "write",
        run(ctx, p) {
          need(p, "report_id");
          const r = (ctx.s.expense.reports as Report[]).find((x) => x.report_id === p.report_id);
          if (!r) throw new ToolError("NOT_FOUND", `没有这张报销单：${p.report_id}`);
          if (r.status !== "待审批") throw new ToolError("NOT_WITHDRAWABLE", `当前状态 ${r.status}，只有待审批可以撤回`);
          r.status = "已撤回";
          return { report_id: r.report_id, status: r.status };
        },
      },
    ],
    tick(ctx) {
      // 审批推进：提交后 20 分钟主管批完；二级再 40 分钟财务总监批完
      const s = ctx.s.expense;
      for (const r of s.reports as Report[]) {
        if (r.status === "待审批" && r.submitted_at) {
          const t1 = addMin(r.submitted_at, 20);
          if (ctx.now() >= t1) {
            if (r.second_level) {
              const t2 = addMin(t1, 40);
              if (ctx.now() >= t2) { r.status = "已通过"; ctx.push({ app: "expense", title: "报销已通过", text: `${r.report_id} ${r.title} 财务总监复核通过，金额 ${r.total} 元`, at: t2 }); }
            } else {
              r.status = "已通过";
              ctx.push({ app: "expense", title: "报销已通过", text: `${r.report_id} ${r.title} 主管已审批，金额 ${r.total} 元`, at: t1 });
            }
          }
        }
      }
    },
  };
}

export function submitReport(ctx: Ctx, p: { report_id: string }): { report_id: string; status: string; second_level: boolean } {
  const s = ctx.s.expense;
  const r = (s.reports as Report[]).find((x) => x.report_id === p.report_id);
  if (!r) throw new ToolError("NOT_FOUND", `没有这张报销单：${p.report_id}`);
  if (r.status !== "草稿" && r.status !== "已撤回") throw new ToolError("BAD_STATE", `当前状态 ${r.status}，不能提交`);
  // 校验：个人抬头发票不能提交（换开才能报）
  for (const it of r.items) {
    const inv = (s.invoices as Invoice[]).find((x) => x.invoice_id === it.invoice_id);
    if (inv && inv.title === "个人") throw new ToolError("PERSONAL_TITLE", `发票 ${it.invoice_id} 是个人抬头，需先换开公司抬头`);
  }
  r.submitted_at = ctx.now();
  r.second_level = r.total >= USER.approvalLine;
  r.status = "待审批";
  const req = ctx.createApprovalRequest({ app: "expense", report_id: r.report_id, submitter: USER.name, amount: r.total, second_level: r.second_level });
  void req;
  return { report_id: r.report_id, status: r.status, second_level: r.second_level };
}
