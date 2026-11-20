#!/usr/bin/env node
/**
 * Post-release EEAT note for GTA6 guide pages.
 *
 * GTA 6 launched on 2026-11-19. This script maintains an honest, SEO-friendly
 * note on every GTA6 guide page: the game is OUT, and the guide's concrete
 * numbers (payouts / mechanics / locations) are pre-release data being
 * verified against the final game.
 *
 * Two modes:
 *   - Normal (default, used in CI build): replaces any legacy pre-release
 *     block, and injects the new note after the H1 of pages that have no note.
 *   - MIGRATE_ONLY=1: only replaces legacy blocks; does NOT inject into pages
 *     that never had a note (used for the one-time 2026-11-20 migration).
 *
 * Idempotent: skips any file already carrying the new MARKER.
 * Excludes README.md (hub/index pages).
 */
const fs = require('fs');
const path = require('path');

const DOCS = path.resolve(__dirname, '..', 'docs');
const OLD_MARKER = 'GTA6_PRERELEASE_NOTE';
const MARKER = 'GTA6_POSTRELEASE_NOTE';
const MIGRATE_ONLY = process.env.MIGRATE_ONLY === '1';

const ZH = `::: tip ℹ️ 发售后内容说明
<!-- ${MARKER} -->
GTA6 已于 2026 年 11 月 19 日正式发售（PS5 / Xbox Series X|S）。本攻略基于 Rockstar 官方公开资料与发售前信息整理，文中收益、机制、地点等具体数据为发售前口径，正结合正式版逐一核验更新，最终以游戏内实际为准。
:::`;

const EN = `::: tip ℹ️ Post-release content note
<!-- ${MARKER} -->
GTA 6 launched on November 19, 2026 (PS5 / Xbox Series X|S). This guide is based on official Rockstar materials and pre-launch information; exact payouts, mechanics, and locations reflect pre-release data and are being verified against the final game. The in-game version is authoritative.
:::`;

const ES = `::: tip ℹ️ Nota de contenido post-lanzamiento
<!-- ${MARKER} -->
GTA 6 se lanzó el 19 de noviembre de 2026 (PS5 / Xbox Series X|S). Esta guía se basa en material oficial de Rockstar y información previa al lanzamiento; las cifras, mecánicas y ubicaciones reflejan datos de preventa y se están verificando con el juego final. La versión en el juego es la definitiva.
:::`;

const BLOCKS = { '': ZH, en: EN, es: ES };

/** Locate the ::: container that wraps the legacy marker line. */
function findBlockBounds(lines, markerIdx) {
  let start = -1;
  for (let i = markerIdx; i >= 0; i--) {
    if (/^:::/.test(lines[i])) { start = i; break; }
  }
  let end = -1;
  for (let i = markerIdx; i < lines.length; i++) {
    if (/^:::/.test(lines[i])) { end = i; break; }
  }
  return { start, end };
}

function processFile(absPath, block) {
  const txt = fs.readFileSync(absPath, 'utf8');
  if (txt.includes(MARKER)) return null; // already migrated / injected

  const lines = txt.split('\n');
  const blockLines = block.split('\n');
  const oldIdx = lines.findIndex((l) => l.includes(OLD_MARKER));

  if (oldIdx !== -1) {
    const { start, end } = findBlockBounds(lines, oldIdx);
    if (start === -1 || end === -1 || start >= end) {
      throw new Error(`Legacy block bounds not found in ${absPath}`);
    }
    const next = [...lines.slice(0, start), ...blockLines, ...lines.slice(end + 1)];
    fs.writeFileSync(absPath, next.join('\n'));
    return 'replaced';
  }

  if (MIGRATE_ONLY) return null; // do not add notes to pages that never had one

  const h1 = lines.findIndex((l) => /^#\s/.test(l));
  if (h1 === -1) return null; // no H1, skip to be safe
  const next = [...lines.slice(0, h1 + 1), '', ...blockLines, '', ...lines.slice(h1 + 1)];
  fs.writeFileSync(absPath, next.join('\n'));
  return 'injected';
}

let replaced = 0;
let injected = 0;
const errors = [];
for (const lang of ['', 'en', 'es']) {
  const dir = path.join(DOCS, lang, 'gta6');
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.md') || f === 'README.md') continue;
    const abs = path.join(dir, f);
    try {
      const result = processFile(abs, BLOCKS[lang]);
      if (result === 'replaced') replaced++;
      else if (result === 'injected') injected++;
    } catch (e) {
      errors.push(`${path.relative(DOCS, abs)}: ${e.message}`);
    }
  }
}
console.log(`[gta6-note] mode=${MIGRATE_ONLY ? 'MIGRATE_ONLY' : 'FULL'} replaced=${replaced} injected=${injected} errors=${errors.length}`);
errors.forEach((e) => console.error('  ! ' + e));
if (errors.length) process.exitCode = 1;
