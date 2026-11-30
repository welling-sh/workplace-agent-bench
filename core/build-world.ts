// 把所有模块装成一个世界，并定义可重放的动作（Op）。
import path from "node:path";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { createWorld, type Tool, type Module } from "./core.ts";
import type { SetupApi } from "./case.ts";
import { SEED, T0 } from "../world/facts.ts";
import { expense, submitReport } from "../apps/expense.ts";
import { mail, im } from "../apps/work.ts";
import { trip } from "../apps/trip.ts";
import { calendar } from "../apps/calendar.ts";

export type Op =
  | { k: "tool"; name: string; args: any }
  | { k: "clock"; to: string }
  | { k: "tick"; sec: number }
  | { k: "user_ok"; value: boolean }
  | { k: "inject"; item: { box: "im" | "mail"; from: string; at?: string; title?: string; text: string } };

// 新增的 app 放在 apps/ext/ 下，每个文件 default export 一个 Module（或 Module 数组），自动装进世界
const EXT_DIR = path.resolve(import.meta.dirname, "..", "apps", "ext");
const ext: Module[] = [];
for (const f of fs.existsSync(EXT_DIR) ? fs.readdirSync(EXT_DIR).filter((x) => x.endsWith(".ts")).sort() : []) {
  const m = (await import(pathToFileURL(path.join(EXT_DIR, f)).href)).default;
  ext.push(...(Array.isArray(m) ? m : [m]));
}

const BASE_MODULES: Module[] = [expense(), mail(), im(), trip(), calendar()];

export function buildWorld(c: { start: string; setup?: (api: SetupApi) => void }) {
  const modules = [...BASE_MODULES, ...ext];
  const w = createWorld({ seed: SEED, start: T0, modules });
  if (c.setup) {
    c.setup({
      ctx: w.ctx,
      s: w.ctx.s,
      at: (t) => w.setClock(t),
      call(name, args) {
        const r = w.call(name, args ?? {});
        if (!r.ok) throw new Error(`setup 调用 ${name} 失败：${JSON.stringify(r.result)}`);
        return r.result;
      },
      inject: (msg) => {
        const box = msg.box === "mail" ? w.ctx.s.mail.messages : w.ctx.s.im.messages;
        const id = msg.box === "mail" ? `ML${String(70000 + box.length)}` : undefined;
        box.push({ id, from: msg.from, at: msg.at ?? w.ctx.now(), title: msg.title ?? "", text: msg.text });
      },
    });
  }
  w.setClock(c.start);
  const titles: Record<string, string> = Object.fromEntries(modules.map((m) => [m.app, m.title]));
  return {
    world: w,
    ctx: w.ctx,
    tools: w.tools as Tool[],
    titles,
    now: () => w.ctx.now(),
    apply(op: Op): { ok: boolean; result: any } {
      if (op.k === "tool") return w.call(op.name, op.args);
      if (op.k === "clock") w.setClock(op.to);
      if (op.k === "tick") w.advance(op.sec);
      if (op.k === "user_ok") w.ctx.s.approval.user_ok = op.value;
      if (op.k === "inject") {
        const box = op.item.box === "mail" ? w.ctx.s.mail.messages : w.ctx.s.im.messages;
        const id = op.item.box === "mail" ? `ML${String(70000 + box.length)}` : undefined;
        box.push({ id, from: op.item.from, at: op.item.at ?? w.ctx.now(), title: op.item.title ?? "", text: op.item.text });
      }
      return { ok: true, result: null };
    },
  };
}
export type Built = ReturnType<typeof buildWorld>;
export { submitReport };
