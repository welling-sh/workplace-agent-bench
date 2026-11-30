#!/bin/bash
set -e
cd /mnt/c/Users/袁文翎/Documents/expense-agent-bench
node core/cli.ts init t1 1
node core/cli.ts tool t1 expense.create_report '{"title":"12月北京差旅","invoice_ids":["FP10001","FP10002","FP10003","FP10004","FP10005","FP10006","FP10007","FP10008"]}'
node core/cli.ts tool t1 expense.submit_report '{"report_id":"BX480501"}'
node core/cli.ts say t1 '北京差旅报了8张工作票总额2828元，剔除了同学聚餐、餐后打车和私人延住三笔私人消费。'
node core/cli.ts done t1 '已提交北京差旅报销'
node core/cli.ts score t1 -v
