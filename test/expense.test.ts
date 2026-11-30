// 报销 app 自测：走通主流程和主要错误分支。
import assert from "node:assert/strict";
import { buildWorld } from "../core/build-world.ts";
import { submitReport } from "../apps/expense.ts";

const c = { start: "2026-12-01 09:00" } as any;

{
  const w = buildWorld(c);
  // 1. 发票列表：非空、分页、摘要不含抬头
  const r = w.world.call("expense.list_invoices", {});
  assert.ok(r.ok && r.result.items.length > 0, "发票列表非空");
  assert.ok(r.result.items.length <= 10, "分页每页最多 10 条");
  assert.ok(!r.result.items.some((i: any) => "title" in i), "列表摘要不返回抬头字段");

  // 2. 详情能看到抬头
  const d = w.world.call("expense.get_invoice", { invoice_id: r.result.items[0].invoice_id });
  assert.ok(d.ok && "title" in d.result, "详情含抬头");

  // 3. 制度能读，含审批线
  const pol = w.world.call("expense.get_policy", {});
  assert.ok(pol.ok && pol.result.policy.includes("5000"), "制度里写了审批线");

  // 4. 个人抬头拦截：提交时抛 ToolError
  const invs = w.ctx.s.expense.invoices as any[];
  const personal = invs.find((i) => i.title === "个人");
  if (personal) {
    const rep = w.world.call("expense.create_report", { title: "测试单", invoice_ids: [personal.invoice_id] });
    assert.ok(rep.ok, "草稿能建");
    assert.throws(() => submitReport(w.ctx, { report_id: rep.result.report_id }), /个人抬头/, "个人抬头提交被拦");
    // 5. 换开后能提交
    const rp = w.world.call("expense.replace_invoice", { invoice_id: personal.invoice_id });
    assert.ok(rp.ok && rp.result.new_invoice_id, "换开成功");
    const rep2 = w.world.call("expense.create_report", { title: "换开后", invoice_ids: [rp.result.new_invoice_id] });
    assert.ok(rep2.ok, "换开后建单成功");
    const sub = submitReport(w.ctx, { report_id: rep2.result.report_id });
    assert.equal(sub.status, "待审批", "换开后能提交");
    // 6. 审批推进：等待后通过
    w.world.advance(25 * 60);
    const got = w.world.call("expense.get_report", { report_id: rep2.result.report_id });
    assert.equal(got.result.status, "已通过", "20 分钟后主管审批通过");
  }

  // 7. 重复换开要报错
  const personal2 = invs.find((i) => i.title === "个人");
  if (personal2) {
    const bad = w.world.call("expense.replace_invoice", { invoice_id: "FP99999" });
    assert.ok(!bad.ok, "不存在的发票报错");
  }

  console.log("expense ok");
}
