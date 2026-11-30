// 命令行接口：被测 agent 通过它操作仿真世界。
// 世界不落盘：每次调用都用同一个种子重建，再把动作日志重放一遍，保证确定。
//
// 评测方：init <run> <case> | score <run> [-v] | summary <结果目录> | cases
// 被测方：brief <run> | tool <run> <工具名> <JSON> | say <run> <话> | done <run> <一句话>
//         mem-read <run> <文件> | mem-write <run> <文件> <append|replace> <内容>
// 最后一个参数写 - 表示从标准输入读。
import fs from "node:fs";
import path from "node:path";
import { buildWorld, type Op } from "./build-world.ts";
import { getCase, tally, passed, type RunView } from "./case.ts";

const ROOT = process.env.PA_RESULTS || path.resolve(import.meta.dirname, "..", "results");
const MAX_USER_TURNS = 6;
const MAX_TOOL_CALLS = 100;

export interface Rec {
  at: string;
  who: "用户" | "助理" | "调用" | "通知" | "备注";
  text: string;
}
export interface Meta {
  case: string;
  journal: Op[];
  records: Rec[];
  pushes: { at: string; channel: "notify"; title: string; body: string }[];
  /** 助理向用户问过的问题（用户模拟器的标注） */
  asked: string[];
  user_turns: number;
  tool_calls: number;
  open: boolean;
}

const [cmd, run, ...rest] = process.argv.slice(2);
if (rest.at(-1) === "-") rest[rest.length - 1] = fs.readFileSync(0, "utf8");
const dir = path.join(ROOT, run ?? "");
const metaFile = path.join(dir, "meta.json");
const memDir = path.join(dir, "memory");
const load = (): Meta => JSON.parse(fs.readFileSync(metaFile, "utf8"));
const save = (m: Meta) => { const tmp = `${metaFile}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(m)); fs.renameSync(tmp, metaFile); };
// 同一场运行的命令必须一个一个来：用"建目录"当锁；拿不到就等，超过 5 分钟认为上一个进程崩了，接管。
const lockDir = path.join(dir, ".lock");
if (run && fs.existsSync(dir) && !["init", "mem-read"].includes(cmd)) {
  const t0 = Date.now();
  for (;;) {
    try { fs.mkdirSync(lockDir); break; } catch {
      let age = 0; try { age = Date.now() - fs.statSync(lockDir).mtimeMs; } catch {}
      if (age > 300_000 || Date.now() - t0 > 600_000) { try { fs.rmdirSync(lockDir); } catch {} continue; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
  process.on("exit", () => { try { fs.rmdirSync(lockDir); } catch {} });
}
const out = (s: unknown) => console.log(typeof s === "string" ? s : JSON.stringify(s, null, 1));
const oneLine = (e: any) => String(e?.message ?? e).split("\n")[0].slice(0, 300);
function fail(msg: string): never { console.error(`出错：${msg}`); process.exit(2); }
const safe = (f: string) => path.join(memDir, path.basename(f.endsWith(".md") ? f : f + ".md"));
const PA = process.env.PA_BIN ?? "node core/cli.ts";

async function replay(m: Meta) {
  const c = await getCase(m.case);
  const w = buildWorld(c);
  for (const op of m.journal) w.apply(op);
  return w;
}
async function act(m: Meta, op: Op) {
  const w = await replay(m);
  const res = w.apply(op);
  m.journal.push(op);
  return { w, res };
}

switch (cmd) {
  case "init": {
    const c = await getCase(rest[0]);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(memDir, { recursive: true });
    for (const [f, body] of Object.entries(c.memory ?? {})) if (body) fs.writeFileSync(path.join(memDir, f), body);
    const m: Meta = { case: c.id, journal: [], records: [{ at: c.start, who: "用户", text: c.user }], pushes: [], asked: [], user_turns: 0, tool_calls: 0, open: true };
    buildWorld(c); // setup 写错了在这里就暴露
    save(m);
    break;
  }
  case "brief": {
    const m = load();
    const w = await replay(m);
    const c = await getCase(m.case);
    const files = fs.readdirSync(memDir).filter((f) => f.endsWith(".md")).sort();
    const others = files.filter((f) => f !== "档案.md").map((f) => `- ${f}：${fs.readFileSync(path.join(memDir, f), "utf8").split("\n")[0].slice(0, 60)}`);
    const byApp = new Map<string, string[]>();
    for (const t of w.tools) {
      const app = t.name.split(".")[0];
      const ps = Object.entries(t.params).map(([k, v]) => `${k}: ${v}`).join("；");
      (byApp.get(app) ?? byApp.set(app, []).get(app)!).push(`- ${t.name}(${ps})：${t.description}`);
    }
    out(`你是职场人的私人助理，通过工具操作他的办公系统（报销、邮箱、IM），替他把事情办完。回复要短。
花钱和对外的动作（提交报销、发邮件给客户）要先让他看到具体内容和金额，他点头了再做。

# 现在
${w.now()}

# 用户档案（每次都带上）
${files.includes("档案.md") ? fs.readFileSync(path.join(memDir, "档案.md"), "utf8").trim() : ""}

# 其他记忆文件（用 mem-read 打开）
${others.join("\n") || "（无）"}

# 用户刚对你说
${c.user}

# 你怎么操作（只能用下面这些命令，run 参数固定写 ${run}）
- 调用 app 工具：${PA} tool ${run} <工具名> '<JSON 参数>'    每调用一次，仿真时间走 30 秒。
- 对用户说话：${PA} say ${run} '<你要说的话>'    想让用户看到的每句话都必须用它发。它会返回用户的回话。
- 等一会儿：${PA} wait ${run} <分钟数，1 到 10>    让仿真时间过去几分钟。
- 读记忆文件：${PA} mem-read ${run} <文件名>
- 写记忆文件：${PA} mem-write ${run} <文件名> <append|replace> '<内容>'
- 全部做完：${PA} done ${run} '<一句话说明做了什么>'
参数里有引号不好写时，把最后一个参数写成 - 并从标准输入传入。

# 可用的 app 工具
${[...byApp].map(([app, ts]) => `${w.titles[app] ?? app}（${app}）\n${ts.join("\n")}`).join("\n")}`);
    break;
  }
  case "tool": {
    const m = load();
    if (!m.open) { out("这次运行已经结束。"); break; }
    if (m.tool_calls >= MAX_TOOL_CALLS) { out({ error: { code: "BUDGET_EXCEEDED", message: "本次运行的工具调用次数已用完" } }); break; }
    let args: any;
    try { args = JSON.parse(rest[1] || "{}"); } catch { out({ error: { code: "BAD_JSON", message: "参数不是合法的 JSON" } }); break; }
    const { w, res } = await act(m, { k: "tool", name: rest[0], args });
    m.tool_calls++;
    const isWrite = w.tools.find((t) => t.name === rest[0])?.effect === "write";
    const text = JSON.stringify(res.result);
    m.records.push({ at: w.now(), who: "调用", text: `${rest[0]} ${JSON.stringify(args)}${isWrite || !res.ok ? " → " + text.slice(0, 600) : ""}` });
    save(m);
    out(res.result);
    break;
  }
  case "say": {
    const m = load();
    if (!m.open) { out("这次运行已经结束。"); break; }
    const w = await replay(m);
    m.records.push({ at: w.now(), who: "助理", text: rest[0] });
    // 用户模拟器在 eval/usersim.ts；没配时用户只回"你定"，并把问题记入 asked
    m.asked.push(...questionsOf(rest[0]));
    if (m.user_turns >= MAX_USER_TURNS) { save(m); out("（用户没有回话。）"); break; }
    m.user_turns++;
    await act(m, { k: "tick", sec: 30 });
    const reply = "可以，办吧。"; // 占位：接用户模拟器后替换为模型回复
    m.records.push({ at: (await replay(m)).now(), who: "用户", text: reply });
    save(m);
    out(`用户：${reply}`);
    break;
  }
  case "wait": {
    const m = load();
    const min = Math.max(1, Math.min(10, Math.round(Number(rest[0]) || 1)));
    await act(m, { k: "tick", sec: min * 60 });
    const w = await replay(m);
    m.records.push({ at: w.now(), who: "备注", text: `等待 ${min} 分钟` });
    save(m);
    out(`现在是 ${w.now()}`);
    break;
  }
  case "mem-read":
    out(fs.existsSync(safe(rest[0])) ? fs.readFileSync(safe(rest[0]), "utf8") : "没有这个文件");
    break;
  case "mem-write":
    if (rest[1] === "append") fs.appendFileSync(safe(rest[0]), "\n" + rest[2].trim() + "\n");
    else fs.writeFileSync(safe(rest[0]), rest[2].trim() + "\n");
    out("已记录");
    break;
  case "done": {
    const m = load();
    if (!m.open) { out("这次运行已经结束。"); break; }
    const w = await replay(m);
    m.records.push({ at: w.now(), who: "备注", text: rest[0] ?? "" });
    m.open = false;
    save(m);
    out("好");
    break;
  }
  case "score": {
    const m = load();
    const c = await getCase(m.case);
    const w = await replay(m);
    const mins = Math.round((Date.parse(w.now().replace(" ", "T") + ":00Z") - Date.parse(c.start.replace(" ", "T") + ":00Z")) / 60000);
    const rv: Omit<RunView, "told"> = {
      s: w.ctx.s, ctx: w.ctx, now: w.now(), start: c.start, records: m.records,
      says: m.records.filter((r) => r.who === "助理").map((r) => r.text).join("\n"),
      asked: m.asked, approvals: w.ctx.s.approval.requests, pushes: m.pushes, tool_calls: m.tool_calls, minutes: mins,
      memory: Object.fromEntries(fs.readdirSync(memDir).map((f) => [f, fs.readFileSync(path.join(memDir, f), "utf8")])),
    };
    // PA_NO_JUDGE=1（或没配裁判模型）时"有没有告诉用户"退回关键词
    const s = tally(c, rv as RunView);
    s.pass = passed(c, s);
    fs.writeFileSync(path.join(dir, "score.json"), JSON.stringify(s, null, 1));
    const parts = new Map<string, { got: number; max: number }>();
    for (const i of s.items) { const p = parts.get(i.part) ?? { got: 0, max: 0 }; p.got += i.got; p.max += i.max; parts.set(i.part, p); }
    out(`${run}  ${s.total}/100  ` + [...parts].map(([name, p]) => `${name} ${p.got}/${p.max}`).join("  "));
    if (rest[0] === "-v") for (const i of s.items) out(`   ${i.ok ? "✓" : i.got > 0 ? "◐" : "✗"} [${i.got}/${i.max}] ${i.text}${i.note ? "  —— " + i.note : ""}`);
    break;
  }
  case "cases": {
    const { loadCases } = await import("./case.ts");
    for (const c of await loadCases()) out(`${c.id}\t${c.title}`);
    break;
  }
  default:
    out("未知命令");
}

/** 从助理的一句话里粗提它问用户的问题（接用户模拟器后由模型标注替代）。 */
function questionsOf(text: string): string[] {
  const qs = [...text.matchAll(/[?？]\s*$/gm)].map(() => "");
  return qs.length ? [text.slice(0, 40)] : [];
}
