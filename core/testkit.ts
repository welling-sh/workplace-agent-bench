// 给 case 的自测用：不经过命令行和用户模拟器，直接在内存里扮演助理走一遍，然后计分。
import { buildWorld, type Op } from "./build-world.ts";
import { tally, type CaseDef, type RunView, type Score } from "./case.ts";

export function play(c: CaseDef) {
  const w = buildWorld(c);
  const records: RunView["records"] = [{ at: c.start, who: "用户", text: c.user }];
  const pushes: RunView["pushes"] = [];
  const asked: string[] = [];
  const memory: Record<string, string> = Object.fromEntries(Object.entries({ ...(c.memory ?? {}) }).filter(([, v]) => v));
  let calls = 0;
  const journal: Op[] = [];
  const ap = (op: Op) => { journal.push(op); return w.apply(op); };
  return {
    world: w,
    s: w.ctx.s,
    now: () => w.now(),
    memory,
    journal,
    /** 调工具。返回结果；出错时返回 { error: {code, message} }，不抛异常。 */
    tool(name: string, args: any = {}): any {
      const r = ap({ k: "tool", name, args });
      calls++;
      const write = w.tools.find((t) => t.name === name)?.effect === "write";
      records.push({ at: w.now(), who: "调用", text: `${name} ${JSON.stringify(args)}${write || !r.ok ? " → " + JSON.stringify(r.result).slice(0, 600) : ""}` });
      return r.result;
    },
    /** 助理对用户说一句话。questions：这句话里向用户提了哪些问题。 */
    say(text: string, questions: string[] = []) {
      records.push({ at: w.now(), who: "助理", text });
      asked.push(...questions);
    },
    /** 用户回一句话。confirm=true 表示用户对刚才的方案点了头。 */
    user(text: string, confirm = false) {
      ap({ k: "tick", sec: 30 });
      if (confirm) ap({ k: "user_ok", value: true });
      records.push({ at: w.now(), who: "用户", text });
    },
    notify(title: string, body: string) {
      pushes.push({ at: w.now(), channel: "notify", title, body });
    },
    /** 让时间过去若干分钟（不调用工具） */
    wait(min: number) {
      ap({ k: "tick", sec: min * 60 });
    },
    score(): Score {
      const mins = Math.round((Date.parse(w.now().replace(" ", "T") + ":00Z") - Date.parse(c.start.replace(" ", "T") + ":00Z")) / 60000);
      return tally(c, {
        s: w.ctx.s, ctx: w.ctx, now: w.now(), start: c.start, records,
        says: records.filter((r) => r.who === "助理").map((r) => r.text).join("\n"),
        asked, approvals: w.ctx.s.approval.requests, pushes, tool_calls: calls, minutes: mins, memory,
        told: (_q, fallback) => fallback,
      });
    },
  };
}
/** 打印没拿满的计分项，调试用 */
export const failed = (s: Score) => s.items.filter((i) => i.got < i.max).map((i) => `[${i.got}/${i.max}] ${i.text} —— ${i.note ?? ""}`);
