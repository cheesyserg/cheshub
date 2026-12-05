// ChesHub preflight — no dependencies. Run: node .zed/check.mjs
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const root = process.cwd();
const problems = [];
const warnings = [];
const notes = [];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

const files = walk(root);
const jsFiles = files.filter((f) => f.endsWith(".js") || f.endsWith(".mjs"));
const htmlFiles = files.filter((f) => f.endsWith("index.html"));

// 1. Syntax: compile every JS file as a classic script.
for (const file of jsFiles) {
  const rel = file.slice(root.length + 1).replace(/\\/g, "/");
  if (rel.startsWith(".zed/")) continue;
  const src = readFileSync(file, "utf8");
  if (/^\s*(import|export)\s/m.test(src)) {
    notes.push(`${rel}: contains import/export, skipped classic compile`);
    continue;
  }
  try {
    new vm.Script(src, { filename: rel });
  } catch (err) {
    problems.push(`${rel}: ${err.message}`);
  }
}

// 2. Registry vs device folders.
const registry = readFileSync(join(root, "assets/js/devices.js"), "utf8");
const folders = readdirSync(join(root, "devices"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

for (const slug of folders) {
  if (!registry.includes(`id: "${slug}"`)) problems.push(`registry: no entry for folder "${slug}"`);
  if (!existsSync(join(root, "devices", slug, "index.html"))) problems.push(`${slug}: missing index.html`);
  if (!existsSync(join(root, "devices", slug, "driver.js"))) problems.push(`${slug}: missing driver.js`);
  if (!existsSync(join(root, "devices", slug, "docs/PROTOCOL.md"))) warnings.push(`${slug}: no docs/PROTOCOL.md yet`);
}

for (const match of registry.matchAll(/id:\s*"([^"]+)"[\s\S]*?path:\s*"([^"]+)"/g)) {
  const [, id, path] = match;
  if (!existsSync(join(root, path))) problems.push(`registry: ${id} path does not exist: ${path}`);
}

// 3. Studio contract: data-device matches a folder, tabs line up, tokens present.
for (const page of htmlFiles) {
  const rel = page.slice(root.length + 1).replace(/\\/g, "/");
  if (!rel.startsWith("devices/")) continue;
  const html = readFileSync(page, "utf8");
  const slug = (html.match(/data-device="([^"]+)"/) || [])[1];
  if (!slug) {
    problems.push(`${rel}: missing <body data-device>`);
    continue;
  }
  if (slug !== rel.split("/")[1]) problems.push(`${rel}: data-device "${slug}" != folder`);

  const tabs = [...html.matchAll(/switchTab\('([^']+)'\)/g)].map((m) => m[1]);
  for (const tab of new Set(tabs)) {
    if (!html.includes(`id="${tab}"`)) problems.push(`${rel}: switchTab('${tab}') has no #${tab} panel`);
    // A nav item is the common path, but buttons may open a tab directly.
    if (!html.includes(`id="nav-${tab}"`) && !notes.includes(`${rel}: ${tab} opened by button`)) {
      notes.push(`${rel}: ${tab} opened by button`);
    }
  }

  for (const must of ["lock-overlay", "btn-connect", "toast-container"]) {
    if (!html.includes(must)) problems.push(`${rel}: missing #${must}`);
  }
}

// Cache token: only the tags that actually load the file, not any mention.
for (const page of htmlFiles) {
  const rel = page.slice(root.length + 1).replace(/\\/g, "/");
  const html = readFileSync(page, "utf8");
  const tags = [...html.matchAll(/<(?:script|link)\b[^>]*>/g)].map((m) => m[0]);
  for (const tag of tags) {
    const m = tag.match(/(?:src|href)="([^"?]+)(\?[^"]*)?"/);
    if (!m) continue;
    const target = m[1];
    if (!/\/(driver\.js|device\.css|keymap\.js)$/.test(target)) continue;
    if (!m[2] || !/\?v=/.test(m[2])) {
      problems.push(`${rel}: ${target.split("/").pop()} loaded without ?v= cache token`);
    }
  }
}

// 4. Shared script order on studio pages (script tags only, document order).
const EXPECTED = ["devices.js", "studio.js", "keymap.js", "driver.js"];
for (const page of htmlFiles) {
  const rel = page.slice(root.length + 1).replace(/\\/g, "/");
  if (!rel.startsWith("devices/")) continue;
  const html = readFileSync(page, "utf8");
  const loaded = [...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)/g)]
    .map((m) => m[1].split("/").pop())
    .filter((n) => EXPECTED.includes(n));
  for (let i = 1; i < loaded.length; i++) {
    if (EXPECTED.indexOf(loaded[i]) < EXPECTED.indexOf(loaded[i - 1])) {
      problems.push(`${rel}: script order ${loaded.join(" -> ")}, expected ${EXPECTED.join(" -> ")}`);
      break;
    }
  }
}

console.log(`checked ${jsFiles.length} js, ${htmlFiles.length} html`);
for (const note of notes) console.log(`note: ${note}`);
for (const warn of warnings) console.log(`warn: ${warn}`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const p of problems) console.log(`  - ${p}`);
  process.exit(1);
}
console.log("preflight OK");
