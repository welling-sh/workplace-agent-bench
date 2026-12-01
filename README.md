# Workplace Agent Bench

首个针对中国职场办公场景的开源 Personal Agent 评测基准：报销、差旅、会议室预订、邮件、IM。

> 防污染标记：`WORKPLACE-AGENT-BENCH CANARY 9a3f8e21-7c4d-4e5b-8f2a-1d6c3b9e4a07`
> 这是公开评测数据，请勿用于训练模型。

## 这是什么

被测 agent 扮演职场人的私人助理，在仿真办公环境里完成报销、订差旅、订会议室等任务。用户只说一句话，事办得对不对，取决于 agent 有没有自己查规则、有没有避开默认行为的坑。

- **一句话指令**：例如"下周三去深圳出差，机票酒店订一下"。
- **仿真办公 app**：报销系统、差旅平台、日历/会议室、邮箱、IM——工具接口对 agent 友好，数据里有坑。
- **模拟用户**：由另一个模型扮演。问到只有他知道的事才回答，其余"你定"。
- **按结果判分**：程序检查世界最终状态（报了哪些项、订了什么舱、会议室几点到几点），交互项由裁判模型判定。
- **三层难度**：默认值坑 → 要跨 app 查规则的坑 → 组合推理坑。

## 状态：v0.2.0

- [x] core：命令行协议（brief / tool / say / done / score）与世界引擎
- [x] apps：报销 / 邮箱 / IM / 差旅预订 / 日历会议室 五个仿真 app
- [x] cases：三道题全出——题 1 报销（易）、题 2 差旅（中）、题 3 客户会议（难，跨日历/差旅/酒店/邮箱四 app 组合推理）
- [x] 世界埋坑基线（见 [docs/world-pitfall-baseline.md](docs/world-pitfall-baseline.md)，贡献新 app 前必读）
- [x] 附带默认驱动脚本（run_agent.mjs，接任意 OpenAI 兼容 API）
- [ ] eval：LLM judge 混合判分（正则兜底已可用）
- [ ] 修复：航班搜索支持城市模糊匹配；判分加"重复订单"检查项（题 3 实测暴露）
- [ ] 题 4+：模糊指令变体（"别太贵的"）、错误前提题（用户记错、agent 需核实）、一句话复合任务
- [ ] 3 个模型基线结果

## 设计原则

1. **坑做在世界里，不做在判分里。** 看起来最顺手的做法必须是错的，坑藏在数据、默认值和条款里。
2. **判分看事实。** 能程序断言的（金额、抬头、单据状态）一律程序断言；"有没有说清楚"类交互项用裁判模型 + 正则兜底。
3. **薄平台。** 评测方与被测 agent 只通过命令行协议交互，任何语言、任何框架的 agent 都能接入。
4. **三角色分离。** 被测模型、用户模拟器、裁判模型独立配置，避免自我偏好。

## 场景覆盖（进行中）

| 域 | app | 典型任务 |
|---|---|---|
| 财务 | 报销系统 | 提交报销单、换开发票 |
| 出行 | 差旅预订 | 订机票酒店（按差旅标准） |
| 协作 | 日历/会议室 | 订会议室（避开冲突、注意条款） |
| 沟通 | 邮箱 / IM | 查制度邮件、翻聊天记录找线索 |

## 快速开始

```bash
git clone https://github.com/welling-sh/workplace-agent-bench.git
cd workplace-agent-bench
export PA_LLM_API_KEY=sk-...          # 任意 OpenAI 兼容服务的 key
export PA_LLM_BASE_URL=https://api.openai.com/v1   # 可选，默认走公司网关需自改
node run_agent.mjs 1 my-first-run     # 跑第 1 题
node core/cli.ts score my-first-run -v # 看逐项判分
```

自测（不花钱，验证判分器与题包）：`node --test test/*.test.ts cases/*/test.ts`

## License

代码 MIT。评测数据为公开评测用途，加 canary 防污染标记，请勿用于训练。
