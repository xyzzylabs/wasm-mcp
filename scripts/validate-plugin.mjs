#!/usr/bin/env node
// Lightweight marketplace-plugin checks for this single-plugin repo.
// Mirrors the shape checks in cursor/plugin-template's validate-template.

import { promises as fs } from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const errors = [];
const warnings = [];
const namePattern = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/;

function fail(msg) {
  errors.push(msg);
}
function warn(msg) {
  warnings.push(msg);
}

async function readJson(rel, label) {
  const abs = path.join(root, rel);
  let raw;
  try {
    raw = await fs.readFile(abs, "utf8");
  } catch {
    fail(`${label} missing: ${rel}`);
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    fail(`${label} invalid JSON (${rel}): ${err.message}`);
    return null;
  }
}

async function exists(rel) {
  try {
    await fs.access(path.join(root, rel));
    return true;
  } catch {
    return false;
  }
}

function parseFrontmatter(content) {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return null;
  const end = normalized.indexOf("\n---\n", 4);
  if (end === -1) return null;
  const fields = {};
  for (const line of normalized.slice(4, end).split("\n")) {
    const m = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!m) continue;
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    fields[m[1]] = value;
  }
  return fields;
}

async function main() {
  const plugin = await readJson(".cursor-plugin/plugin.json", "plugin manifest");
  if (plugin) {
    if (typeof plugin.name !== "string" || !namePattern.test(plugin.name)) {
      fail('plugin.json "name" must be lowercase kebab-case');
    }
    if (typeof plugin.version !== "string" || !/^\d+\.\d+\.\d+/.test(plugin.version)) {
      fail('plugin.json "version" must be semver-like');
    }
    if (plugin.logo) {
      if (!(await exists(plugin.logo))) fail(`logo missing: ${plugin.logo}`);
    } else {
      warn("plugin.json has no logo");
    }
    if (plugin.mcpServers && typeof plugin.mcpServers === "string") {
      if (!(await exists(plugin.mcpServers))) {
        fail(`mcpServers path missing: ${plugin.mcpServers}`);
      }
    }
  }

  const mcp = await readJson("mcp.json", "mcp.json");
  if (mcp) {
    if (!mcp.mcpServers || typeof mcp.mcpServers !== "object") {
      fail('mcp.json must contain an "mcpServers" object');
    } else {
      const remote = mcp.mcpServers.wasm;
      const local = mcp.mcpServers["wasm-local"];
      if (!remote?.url) fail('mcp.json "wasm" server needs a url');
      if (!local?.command || !Array.isArray(local.args)) {
        fail('mcp.json "wasm-local" server needs command + args');
      }
    }
  }

  const pkg = await readJson("package.json", "package.json");
  if (plugin?.version && pkg?.version && plugin.version !== pkg.version) {
    fail(
      `plugin.json version ${plugin.version} != package.json version ${pkg.version}`,
    );
  }
  if (mcp?.mcpServers?.["wasm-local"]?.args && pkg?.version) {
    const pin = mcp.mcpServers["wasm-local"].args.find((a) =>
      String(a).startsWith("wasm-mcp@"),
    );
    if (pin && pin !== `wasm-mcp@${pkg.version}`) {
      fail(`mcp.json local pin ${pin} != package.json version ${pkg.version}`);
    }
  }

  const skillPath = "skills/wasm-spec/SKILL.md";
  if (!(await exists(skillPath))) {
    fail(`missing skill: ${skillPath}`);
  } else {
    const raw = await fs.readFile(path.join(root, skillPath), "utf8");
    const fm = parseFrontmatter(raw);
    if (!fm) fail(`${skillPath} missing YAML frontmatter`);
    else {
      if (!fm.name) fail(`${skillPath} frontmatter missing name`);
      if (!fm.description) fail(`${skillPath} frontmatter missing description`);
    }
  }

  if (!(await exists("docs/privacy.md"))) fail("docs/privacy.md missing");

  for (const w of warnings) console.warn(`warning: ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`error: ${e}`);
    process.exit(1);
  }
  console.log("plugin validation OK");
}

main();
