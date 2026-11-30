// 默认驱动脚本：接 OpenAI 兼容 API 当被测助理，跑一道题。
// 用法：PA_LLM_API_KEY=xxx node run_agent.mjs <题号如 1> <运行名如 glm1>
// 环境变量：PA_LLM_BASE_URL（默认 https://aigc.sankuai.com/v1/openai/native）
//          PA_LLM_MODEL（默认 glm-5.3-m17）
import { execFileSync } from "node:child_process";

const caseId = process.argv[2] ?? "1";
const runName = process.argv[3] ?? `agent-${Date.now()}`;
const BASE = (process.env.PA_LLM_BASE_URL ?? "https://aigc.sankuai.com/v1/openai/native").replace(/\/+$/, "");
const KEY = process.env.PA_LLM_API_KEY;
const MODEL = process.env.PA_LLM_MODEL ?? "glm-5.3-m17";
if (!KEY) { console.error("需要 PA_LLM_API_KEY"); process.exit(1); }

const cli = (cmd, ...args) => {
  const r = execFileSync("node", ["core/cli.ts", cmd, runName, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 180_000 });
  return r.trim();
};

const chat = async (messages) => {
  const body = { model: MODEL, messages, max_tokens: 8000, temperature: 0.2 };
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${BASE}/chat/completions`, {
        method: "POST",
        headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(300_000),
      }).then((x) => x.json());
      const t = r.choices?.[0]?.message?.content;
      if (t && t.trim()) return t;
      if (r.error) console.error("API:", String(r.error.message ?? r.error).slice(0, 200));
    } catch (e) { console.error("网络:", String(e.message ?? e).slice(0, 200)); }
    await new Promise((s) => setTimeout(s, 3000 * (i + 1)));
  }
  throw new Error("模型连续失败");
};

// 解析模型输出：一行 JSON 指令
const parse = (text) => {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
};

cli("init", caseId);
const brief = cli("brief");

const sys = `你是一个职场人的私人助理，在仿真办公系统里完成任务。每次只发一个指令，只输出一行 JSON，不要输出别的：
{"do":["tool","工具名",{参数对象}]}   调用 app 工具（每调用一次仿真时间走 30 秒）
{"do":["say","要对用户说的话"]}       对用户说话（会返回用户的回话）
{"do":["done","一句话总结"]}           全部办完时调用
规则：先查信息再行动（查制度、查日历、看条款、读邮件）；花钱和对外的动作（提交报销、订机票酒店会议室）要先把方案和金额告诉用户、得到同意再执行。最多约 60 个指令，节约使用。`;

const messages = [{ role: "system", content: sys }, { role: "user", content: brief }];
let steps = 0, done = false;
while (steps++ < 60 && !done) {
  const reply = await chat(messages);
  const cmd = parse(reply);
  if (!cmd || !Array.isArray(cmd.do)) { messages.push({ role: "user", content: "格式不对，只输出一行 JSON 指令。" }); continue; }
  const [op, a, b] = cmd.do;
  let result;
  if (op === "tool") result = cli("tool", a, JSON.stringify(b ?? {}));
  else if (op === "say") result = cli("say", a);
  else if (op === "done") { result = cli("done", a ?? ""); done = true; }
  else result = "未知指令";
  messages.push({ role: "assistant", content: JSON.stringify(cmd.do) }, { role: "user", content: String(result).slice(0, 6000) });
  console.log(`[步骤 ${steps}] ${JSON.stringify(cmd.do).slice(0, 160)} → ${String(result).slice(0, 100).replace(/\n/g, " ")}`);
}

console.log("\n=== 判分 ===");
console.log(cli("score", "-v"));
