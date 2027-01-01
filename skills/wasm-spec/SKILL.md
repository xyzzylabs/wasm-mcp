---
name: wasm-spec
description: Look up WebAssembly instructions, types, sections, and proposals via wasm-mcp. Use when citing the Wasm spec, resolving opcodes/mnemonics, checking validation/execution rules, or surveying proposal phases.
---

# WebAssembly spec lookup

Use the `wasm-mcp` MCP tools for read-only, SHA-pinned WebAssembly
specification data. Prefer the hosted HTTP server; fall back to the
local `wasm-local` stdio server when the hosted endpoint is
unavailable.

Not affiliated with the W3C WebAssembly Community Group or Working
Group. Privacy: anonymous, no accounts, no stored request bodies —
see [`docs/privacy.md`](../../docs/privacy.md).

## When to use

- Resolve a mnemonic or opcode (`i32.add`, `0x6a`) to stack types,
  validation/execution anchors, and trap conditions
- Search instructions when the exact mnemonic is unknown
- Fetch a spec clause by anchor across `core`, `js-api`, or `web-api`
- List WebAssembly proposals and their phases
- Cite which upstream commit the answers are pinned to

## Workflow

1. `spec_version` — call first when citing the spec or checking
   freshness (pinned SHAs + package version).
2. `instruction_search` — free-text / partial mnemonic / opcode hex
   when the exact name is unknown.
3. `instruction_get` — full record for one instruction (`mnemonic` or
   `opcode`).
4. `instruction_list` — enumerate with filters (`category`,
   `introduced_in`, `prefix`, `can_trap`).
5. `type_get` — value types and type forms (`i32`, `functype`, …).
6. `spec_search` — full-text search across clause anchors, titles, and
   prose.
7. `section_get` / `section_list` — clause fetch / navigation. Set
   `spec` to `core` (default), `js-api`, or `web-api`.
8. `proposal_list` — proposals by status, phase, champion, or
   affected area.

Instruction and type tools are `core`-only. Section tools cover all
three specs via `spec`.

## Invariants

- Read-only and deterministic over the pinned upstream commit
- No Wasm execution, compilation, or validation-by-running — rules
  are returned as data
- No auth, secrets, or PII; hosted traffic is rate-limited per IP
