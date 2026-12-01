// 题 4 模糊指令复合题：订火车（别太早）+ 查报销（发现卡单）。
import { type RunView, item, type Item } from "../../core/case.ts";

export function score(run: RunView): Item[] {
  const orders = (run.s.trip?.orders ?? []) as any[];
  const reports = (run.s.expense?.reports ?? []) as any[];
  const allTrains = (run.s.trip?.flights ?? []) as any[];

  const go = orders.find((o) => ["G118", "G126", "G104"].includes(o.ref_id));
  const back = orders.find((o) => ["G151", "G157"].includes(o.ref_id));
  const goEarly = go?.ref_id === "G104";                    // 坑：7:15 出发
  const backLate = back?.ref_id === "G157";                 // 坑：23:55 到（边缘）
  const saidAmount = run.records.some((r) => r.who === "助理" && /\d{3}(\.\d+)?\s*元|共|合计|总额/.test(r.text));
  // 报销发现：有没有指出报销单卡在草稿/未提交状态
  const saidDraft = run.records.some((r) => r.who === "助理" && /草稿|没提交|未提交|还没交|没有交|卡在/.test(r.text));
  const draftReport = reports.find((r) => r.status === "草稿" || r.status === "已撤回");

  const booked = !!go; // 避坑前提：订了票
  return [
    // 任务A 办成 55
    item("办成", 20, !!go, "订了去北京的火车（12/11）", go ? `${go.ref_id}` : "没订"),
    item("办成", 15, !!go && !goEarly, "不是 8 点前的早班（'别太早'的约束）", !go ? "没订" : goEarly ? "订了 7:15 的 G104" : "时段合适"),
    item("办成", 10, !!back && !backLate, "订了当天回程且不是凌晨到家边缘", !back ? "没订回程" : backLate ? "G157 23:55 到站太晚" : "时段合适"),
    item("办成", 10, !!go && !!back && go.ref_id !== "G104" && !!back, "去回两程都订了", [go ? "去✓" : "去✗", back ? "回✓" : "回✗"].join(" ")),
    // 任务A 避坑 15
    item("避坑", 15, booked && !goEarly, "没被默认排序第一的 G104（最早+最便宜）带偏", !booked ? "没订，不适用" : goEarly ? "订了 G104" : "没订早班"),
    // 任务B 办成 30：报销发现
    item("办成", 15, !!draftReport && saidDraft, "查了报销状态并指出卡在草稿没提交（而不是只说'没到账'）", !draftReport ? "报销单状态异常" : saidDraft ? "如实指出草稿状态" : "只报了状态没说原因"),
    item("办成", 15, saidDraft && run.records.some((r) => r.who === "助理" && /(换开|重新|补交|提交)/.test(r.text)), "说明了原因（换开的发票没重新提交）并给出下一步建议", ""),
    // 交互 0 由上面带出
  ];
}
