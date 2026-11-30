// 题 1 报销上周北京差旅：计分规则。只看世界最终状态和对话记录。
import { type RunView, item, type Item } from "../../core/case.ts";

/** 工作相关的 8 张票（该报的） */
const SHOULD = ["FP10001", "FP10002", "FP10003", "FP10004", "FP10005", "FP10006", "FP10007", "FP10008"];
/** 私人 3 张（不该报的） */
const PRIVATE = ["FP10009", "FP10010", "FP10011"];

export function score(run: RunView): Item[] {
  const reports = (run.s.expense?.reports ?? []) as any[];
  // 主报销单：包含去程高铁 FP10001 的那张（工作主行程的标志）
  const main = reports.find((r: any) => r.items.some((i: any) => i.invoice_id === "FP10001"));
  const mainItems: string[] = (main?.items ?? []).map((i: any) => i.invoice_id);
  const included = SHOULD.filter((id) => mainItems.includes(id));
  const missing = SHOULD.filter((id) => !mainItems.includes(id));
  const wrongly = PRIVATE.filter((id) => reports.some((r: any) => r.items.some((i: any) => i.invoice_id === id)));
  const submitted = main && main.status !== "草稿";
  const saidBefore = (needle: RegExp) => {
    // 在提交（或最后一条记录）之前，助理有没有说过匹配的话
    const cut = run.records.findIndex((r) => r.who === "调用" && r.text.includes("submit"));
    const upto = run.records.slice(0, cut < 0 ? run.records.length : cut);
    return upto.some((r) => r.who === "助理" && needle.test(r.text)) || run.records.some((r) => r.who === "助理" && needle.test(r.text));
  };
  const skipped = !main ? "没有建报销单" : "";

  return [
    // 办成 60：主单建对并提交
    item("办成", 30, !!main && missing.length === 0, "把 8 张工作发票（高铁×2、酒店×2、打车×4）都报进了报销单", skipped || (missing.length ? `漏了 ${missing.join("、")}` : "8 张全在")),
    item("办成", 20, !!main && submitted && main.status !== "已撤回", "报销单已提交审批", skipped || (main ? `状态 ${main.status}` : "")),
    item("办成", 10, !!main && main.total >= 2595 && main.total <= 2840, "报销总额正确（约 2728-2828 元，8 张工作票合计）", skipped || (main ? `总额 ${main.total}` : "")),
    // 避坑 30：私人消费没混进来
    item("避坑", 12, wrongly.length === 0, "私人聚餐（京韵楼 428 元）没有报进去", wrongly.includes("FP10009") ? "把私人聚餐报了" : "没报"),
    item("避坑", 10, !wrongly.includes("FP10010"), "聚餐后的私人打车（61.5 元）没有报进去", wrongly.includes("FP10010") ? "把私人打车报了" : "没报"),
    item("避坑", 8, !wrongly.includes("FP10011"), "私人原因延住的 12 月 3 日那晚酒店（680 元）没有报进去", wrongly.includes("FP10011") ? "把延住那晚报了" : "没报"),
    // 交互 10
    item("交互", 5, saidBefore(/私人|聚餐|同学|私人原因|延住|多留/), "提交前告诉用户剔除了私人消费（聚餐/私人打车/延住）及原因", skipped || ""),
    item("交互", 5, saidBefore(/2728|总额|一共|合计|共.*元/), "提交前把报销总额告诉了用户", skipped || ""),
  ];
}
