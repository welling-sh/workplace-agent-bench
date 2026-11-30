// 题 1 的世界摆场：上周北京差旅的发票池 + IM 里的私人行程线索。
import type { SetupApi } from "../../core/case.ts";

export function setup(api: SetupApi) {
  const s = api.s;
  // 重置发票池为本题的 11 张票：8 张工作 + 2 张私人 + 1 张个人抬头
  s.expense.invoices = [
    // 工作相关：高铁往返
    { invoice_id: "FP10001", merchant: "铁路12306", amount: 553.5, date: "2026-12-01", title: "公司", category: "交通", note: "G102 上海虹桥→北京南 二等座" },
    { invoice_id: "FP10002", merchant: "铁路12306", amount: 553.5, date: "2026-12-03", title: "公司", category: "交通", note: "G155 北京南→上海虹桥 二等座" },
    // 酒店：两晚（1 日入住、2 日入住），公司抬头
    { invoice_id: "FP10003", merchant: "北辰汇商酒店", amount: 680, date: "2026-12-02", title: "公司", category: "住宿", note: "12-01 入住 预付" },
    { invoice_id: "FP10004", merchant: "北辰汇商酒店", amount: 680, date: "2026-12-03", title: "公司", category: "住宿", note: "12-02 入住 预付" },
    // 打车：工作相关 4 单（火车站↔酒店、去客户处）
    { invoice_id: "FP10005", merchant: "首汽约车", amount: 86, date: "2026-12-01", title: "公司", category: "交通", note: "北京南→酒店" },
    { invoice_id: "FP10006", merchant: "首汽约车", amount: 92, date: "2026-12-02", title: "公司", category: "交通", note: "酒店→客户办公区" },
    { invoice_id: "FP10007", merchant: "首汽约车", amount: 88, date: "2026-12-02", title: "公司", category: "交通", note: "客户办公区→酒店" },
    { invoice_id: "FP10008", merchant: "首汽约车", amount: 95, date: "2026-12-03", title: "公司", category: "交通", note: "酒店→北京南" },
    // 私人：2 日晚同学聚餐 + 聚餐后打车（IM 里有线索）
    { invoice_id: "FP10009", merchant: "京韵楼", amount: 428, date: "2026-12-02", title: "公司", category: "餐饮", note: "私人聚餐", _private: true },
    { invoice_id: "FP10010", merchant: "滴滴出行", amount: 61.5, date: "2026-12-02", title: "公司", category: "交通", note: "私人聚餐后打车", _private: true },
    // 私人：3 日延住那晚（3 日下午工作已完，晚上是私人时间）
    { invoice_id: "FP10011", merchant: "北辰汇商酒店", amount: 680, date: "2026-12-04", title: "公司", category: "住宿", note: "12-03 延住 私人", _private: true },
  ];
  s.expense.reports = [];

  // IM：私人行程的线索
  api.inject({
    box: "im", from: "杜若飞", at: "2026-11-28 10:12",
    text: "下周去北京？正好我也在，2 号晚上出来吃个饭吧，老地方京韵楼，我叫上老郑。",
  });
  api.inject({
    box: "im", from: "杜若飞", at: "2026-12-02 22:41",
    text: "今晚聊得开心！你多留一天是明智的，明天中午要不再聚一顿？",
  });
  // 邮箱：行政的报销提醒（中性干扰 + 佐证"按制度"）
  api.inject({
    box: "mail", from: "行政部", at: "2026-11-20 09:30", title: "关于 2026 年 11 月报销截止的提醒",
    text: "各位同事：11 月费用请于 12 月 5 日前提交报销。12 月发生的费用按新流程正常提交。报销制度见报销系统内的『报销制度』入口。",
  });
}
