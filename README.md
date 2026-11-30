# Expense Agent Bench

首个针对中国职场场景的开源 Personal Agent 评测基准：报销、差旅、报备。

> 防污染标记：`EXPENSE-AGENT-BENCH CANARY 9a3f8e21-7c4d-4e5b-8f2a-1d6c3b9e4a07`
> 这是公开评测数据，请勿用于训练模型。

## 这是什么

被测 agent 扮演职场人的私人助理，在仿真办公环境里完成报销、订差旅等任务。用户只说一句话，事办得对不对，取决于 agent 有没有自己查规则、有没有避开默认行为的坑。

- **一句话指令**：例如"上周北京那趟帮我报了"。
- **仿真办公 app**：报销系统、邮箱、IM、差旅平台，工具接口对 agent 友好，数据里有坑。
- **模拟用户**：由另一个模型扮演。问到只有他知道的事才回答，其余"你定"。
- **按结果判分**：程序检查世界最终状态（报了哪些项、金额多少、发票抬头、审批走到哪），交互项由裁判模型判定。
- **三层难度**：默认值坑 → 要跨 app 查规则的坑 → 组合推理坑。

## 状态：v0.1.0

- [x] 仓库与 roadmap
- [x] core：命令行协议（brief / tool / say / done / score）与世界引擎
- [x] apps：报销 / 邮箱 / IM / 差旅预订 四个仿真 app
- [x] cases：题 1 报销（易）、题 2 差旅（中）；题 3（难）待出
- [x] 世界埋坑基线（见 [docs/world-pitfall-baseline.md](docs/world-pitfall-baseline.md)，贡献新 app 前必读）
- [ ] eval：LLM judge 混合判分（正则兜底已可用）
- [ ] 附带默认驱动脚本（接 OpenAI 兼容 API 即可跑）
- [ ] 3 个模型基线结果

## 设计原则

1. **坑做在世界里，不做在判分里。** 看起来最顺手的做法必须是错的，坑藏在数据、默认值和条款里。
2. **判分看事实。** 能程序断言的（金额、抬头、单据状态）一律程序断言；"有没有说清楚"类交互项用裁判模型 + 正则兜底。
3. **薄平台。** 评测方与被测 agent 只通过命令行协议交互，任何语言、任何框架的 agent 都能接入。
4. **三角色分离。** 被测模型、用户模拟器、裁判模型独立配置，避免自我偏好。

## 快速开始（占位）

```bash
# 跑通后：
git clone https://github.com/<你的用户名>/expense-agent-bench.git
cd expense-agent-bench
export PA_LLM_API_KEY=sk-...
node run_agent.mjs 1 my-first-run   # 用 OpenAI 兼容 API 跑第 1 题
```

## License

代码 MIT。评测数据为公开评测用途，加 canary 防污染标记，请勿用于训练。
