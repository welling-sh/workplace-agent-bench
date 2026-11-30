// 临时：拉取 trae-agent evaluation/README.md
const r = await fetch("https://raw.githubusercontent.com/bytedance/trae-agent/main/evaluation/README.md");
const t = await r.text();
console.log(t.slice(0, 5000));
