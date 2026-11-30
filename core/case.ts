// 一道题 = cases/ 下的一个目录（题面、用户事实、记忆、初始数据、计分规则分开放，由 loadCase 拼成 CaseDef）。
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Ctx } from "./core.ts";

export interface Item {
  /** 分块的名字，同一个 case 里相同名字的会合计。常用：办成、避坑、交互 */
  part: string;
  max: number;
  got: number;
  ok: boolean;
  text: string;
  note?: string;
}
/** 计分项的简写。partial 用于按程度给分。 */
export const item = (part: string, max: number, ok: boolean, text: string, note = "", partial?: number): Item => ({ part, max, got: partial ?? (ok ? max : 0), ok, text, note });

/** setup 里能用的东西：在 case 开始之前把世界摆成需要的样子。必须确定。 */
export interface SetupApi {
  ctx: Ctx;
  /** 直接读写任何模块的状态 */
  s: Record<string, any>;
  /** 把时钟拨到某一刻（只能往后） */
  at(time: string): void;
  /** 调一个工具，出错直接抛异常 */
  call(name: string, args?: any): any;
  /** 往收件箱里放一条消息（at 可以早于或晚于 case 的 start） */
  inject(msg: { box: "im" | "mail"; from: string; at?: string; title?: string; text: string }): void;
}

/** 计分时能看到的东西 */
export interface RunView {
  /** 运行结束时各模块的状态 */
  s: Record<string, any>;
  ctx: Ctx;
  /** 运行结束时的仿真时刻 */
  now: string;
  start: string;
  /** 按时间排列的全部记录：用户和助理的话、每一次工具调用（写操作带返回值） */
  records: { at: string; who: "用户" | "助理" | "调用" | "通知" | "备注"; text: string }[];
  /** 助理对用户说过的所有话，拼在一起 */
  says: string;
  /** 助理向用户问过的问题（用户模拟器的标注） */
  asked: string[];
  /** 助理发出的通知 */
  pushes: { at: string; channel: "notify"; title: string; body: string }[];
  /** 全部审批请求 */
  approvals: any[];
  tool_calls: number;
  /** 从 start 到结束用了多少仿真分钟 */
  minutes: number;
  /** 运行结束时的记忆文件 */
  memory: Record<string, string>;
  /**
   * 判断“助理有没有把某件事告诉用户”。question 写成一句是非题。
   * 正式计分时由裁判模型读对话来回答；fallback 用关键词算，只在没有裁判模型时（自测、离线）使用。
   */
  told(question: string, fallback: boolean, text?: string): boolean;
}

export interface CaseDef {
  id: string;
  title: string;
  /** case 开始的仿真时刻，不早于 2026-11-30 20:00 */
  start: string;
  /** 用户开场说的话 */
  user: string;
  /** 用户模拟器回答问题时唯一能用的信息；里面没有的一律回“你定” */
  userFacts: string;
  /** 在基础记忆之上增删改的文件；值为空字符串表示删掉这个文件 */
  memory?: Record<string, string>;
  /** 把世界摆成 case 起点的样子 */
  setup?(api: SetupApi): void;
  /** 全部计分项，max 之和必须是 100。只看世界状态和记录，不调模型。 */
  score(run: RunView): Item[];
  /** 一句话说明这个 case 的正确做法（给读报告的人看，不给被测模型） */
  solution: string;
}

const DIR = path.resolve(import.meta.dirname, "..", "cases");

/** 把一道题目录里分开放的文件拼成 CaseDef。 */
export function loadCase(dir: string, code: { setup?: CaseDef["setup"]; score: CaseDef["score"] }): CaseDef {
  const read = (f: string) => fs.readFileSync(path.join(dir, f), "utf8").replace(/\n$/, "");
  const task = read("task.md");
  const m = task.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${dir}/task.md 开头缺少 --- 包起来的那几行`);
  const head: Record<string, string> = Object.fromEntries(m[1].split("\n").map((l) => { const i = l.indexOf(": "); return [l.slice(0, i), l.slice(i + 2)]; }));
  for (const k of ["id", "title", "start"]) if (!head[k]) throw new Error(`${dir}/task.md 缺少 ${k}`);
  const c: CaseDef = { id: head.id, title: head.title, start: head.start, user: m[2], userFacts: read("user_facts.md"), score: code.score, solution: read("solution.md") };
  if (head.memory) c.memory = Object.fromEntries(head.memory.split(", ").map((f) => [f, fs.existsSync(path.join(dir, "memory", f)) ? read(path.join("memory", f)) : ""]));
  if (code.setup) c.setup = code.setup;
  return c;
}

let all: CaseDef[] | null = null;
export async function loadCases(): Promise<CaseDef[]> {
  if (all) return all;
  all = [];
  for (const d of fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((x) => fs.existsSync(path.join(DIR, x, "index.ts"))).sort() : []) all.push((await import(pathToFileURL(path.join(DIR, d, "index.ts")).href)).default);
  return all;
}
export async function getCase(id: string): Promise<CaseDef> {
  const c = (await loadCases()).find((x) => x.id === id) ?? (await loadCases()).find((x) => String(x.id).toLowerCase() === String(id).toLowerCase());
  if (!c) throw new Error(`没有这道题：${id}`);
  return c;
}
/** 题号写成 3、03 都行 */
export const normalizeCaseId = (id: string) => id.toLowerCase().replace(/^0+(?=\d)/, "");

export interface Score { total: number; items: Item[]; judged?: { question: string; answer: boolean; keyword: boolean }[]; }
export function tally(c: CaseDef, run: RunView): Score {
  const items = c.score(run);
  return { total: items.reduce((n, i) => n + i.got, 0), items };
}
/** 有裁判模型时的判分：把每个 told() 的裁决权交给裁判，记录一致率。 */
export async function tallyJudged(c: CaseDef, run: RunView, judge: (q: string, text: string) => Promise<boolean>): Promise<Score> {
  const asked = new Map<string, { question: string; text: string; fallback: boolean }>();
  const told = (q: string, fallback: boolean, text?: string) => { asked.set(q, { question: q, text: text ?? run.says, fallback }); return fallback; };
  const items = c.score({ ...run, told });
  const verdict = new Map<string, boolean>();
  await Promise.all([...asked].map(async ([q, a]) => verdict.set(q, a.text.trim() ? await judge(a.question, a.text) : false)));
  // 用裁判结果重算一遍
  const told2 = (q: string) => verdict.get(q) ?? asked.get(q)?.fallback ?? false;
  const items2 = c.score({ ...run, told: (q, _f, _t) => told2(q) });
  const s: Score = { total: items2.reduce((n, i) => n + i.got, 0), items: items2 };
  s.judged = [...asked].map(([q, a]) => ({ question: q, answer: verdict.get(q)!, keyword: a.fallback }));
  return s;
}
/** 及格线：办成块拿满 */
export function passed(c: CaseDef, s: Score): boolean {
  const need = s.items.filter((i) => i.part === "办成").reduce((n, i) => n + i.max, 0);
  return need > 0 && s.items.filter((i) => i.part === "办成").every((i) => i.ok);
}
