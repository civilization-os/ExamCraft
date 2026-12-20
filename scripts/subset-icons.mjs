import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// Load the authoritative Material Symbols ligature list DIRECTLY from the source woff2 GSUB table
const listPy = `
import json
from fontTools.ttLib import TTFont
f = TTFont('node_modules/material-symbols/material-symbols-outlined.woff2')
cmap = f.getBestCmap()
rev = {g: chr(cp) for cp, g in cmap.items()}
found = set()
for l in f['GSUB'].table.LookupList.Lookup:
    for rs in l.SubTable:
        s = getattr(rs, 'ExtSubTable', rs)
        ligs = getattr(s, 'ligatures', None)
        if not ligs:
            continue
        for fg, ll in ligs.items():
            fc = rev.get(fg, '')
            if not fc:
                continue
            for lig in ll:
                found.add(fc + ''.join(rev.get(g, '') for g in lig.Component))
print(json.dumps(sorted(found)))
`;
const validIcons = new Set(JSON.parse(execFileSync('python', ['-c', listPy], { encoding: 'utf8' })));

// Scan all source files for any valid icon name appearing in code strings or JSX icon nodes
const exts = ['.jsx', '.js', '.tsx', '.ts'];
const usedIcons = new Set();
const dynamicHits = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (exts.some((ext) => p.endsWith(ext))) {
      const src = fs.readFileSync(p, 'utf8');
      // Direct JSX text inside material-symbols-* tags
      for (const m of src.matchAll(/material-symbols-(?:outlined|fill)[^>]*>([\s\S]*?)<\//g)) {
        const inner = m[1].trim();
        if (validIcons.has(inner)) {
          usedIcons.add(inner);
        } else {
          for (const sm of inner.matchAll(/['"]([a-z0-9_]+)['"]/g)) {
            if (validIcons.has(sm[1])) usedIcons.add(sm[1]);
          }
          if (inner.includes('{') && !inner.includes("'") && !inner.includes('"')) {
            dynamicHits.push(`${p}: ${inner}`);
          }
        }
      }
      // icon / iconName / *Icon property values & ternaries
      for (const m of src.matchAll(/\b(?:icon|iconName|emptyIcon|activeIcon|idleIcon|fallbackIcon|statusIcon)\s*[:=]\s*[^,\n}]+/g)) {
        for (const sm of m[0].matchAll(/['"]([a-z0-9_]+)['"]/g)) {
          if (validIcons.has(sm[1])) usedIcons.add(sm[1]);
        }
      }
    }
  }
}

walk('src');

// Also catch any icon names stored in config/constants (e.g. subject icons or nav icons)
const sorted = [...usedIcons].sort();
console.log(`Found ${sorted.length} validated Material Symbols icons.`);
if (dynamicHits.length) {
  console.log('Dynamic icon expressions (double-checked via property scan):', dynamicHits.length);
  for (const h of dynamicHits.slice(0, 20)) console.log('  -', h);
}

// Check if any dynamic string literal icon in src/ matches a known multi-word icon missed above
const extraCheck = new Set();
function walkExtras(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walkExtras(p);
    else if (exts.some((ext) => p.endsWith(ext))) {
      const src = fs.readFileSync(p, 'utf8');
      for (const m of src.matchAll(/['"]([a-z][a-z0-9]*_[a-z0-9_]+)['"]/g)) {
        const token = m[1];
        if (validIcons.has(token) && !usedIcons.has(token)) {
          extraCheck.add(token);
        }
      }
    }
  }
}
walkExtras('src');
if (extraCheck.size) {
  console.log(`Including ${extraCheck.size} extra snake_case icon matches from src/ string literals:`, [...extraCheck].sort().join(', '));
  for (const t of extraCheck) usedIcons.add(t);
}

const finalIcons = [...usedIcons].sort();
fs.mkdirSync('src/assets/fonts', { recursive: true });
const outTextPath = path.join('src/assets/fonts', '.icons-used.txt');
// IMPORTANT: separate icon names by newline so ligatures never cross-match; also include raw ASCII subset
fs.writeFileSync(outTextPath, finalIcons.join('\n') + '\n', 'utf8');

const pyScript = `
import os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.subset import Subsetter, Options

src_font = 'node_modules/material-symbols/material-symbols-outlined.woff2'
out_font = 'src/assets/fonts/material-symbols-outlined-subset.woff2'
icons_file = 'src/assets/fonts/.icons-used.txt'

with open(icons_file, 'r', encoding='utf-8') as f:
    icons = [line.strip() for line in f if line.strip()]

font = TTFont(src_font)
# Prune GSUB liga table to ONLY the icons actually used in this repository,
# BEFORE running Subsetter so Subsetter keeps only those ligature glyphs (not all 6,687!).
cmap = font.getBestCmap()
rev_cmap = {g: chr(cp) for cp, g in cmap.items()}
icon_set = set(icons)
matched_icons = set()
wanted_chars = set('_0123456789abcdefghijklmnopqrstuvwxyz')
wanted_glyphs = {cmap[ord(c)] for c in wanted_chars if ord(c) in cmap}

if 'GSUB' in font:
    for lookup in font['GSUB'].table.LookupList.Lookup:
        for raw_sub in lookup.SubTable:
            sub = getattr(raw_sub, 'ExtSubTable', raw_sub)
            ligs = getattr(sub, 'ligatures', None)
            if not ligs:
                continue
            new_ligs = {}
            for first_glyph, lig_list in ligs.items():
                first_ch = rev_cmap.get(first_glyph, '')
                if not first_ch:
                    continue
                kept = []
                for lig in lig_list:
                    seq = first_ch + ''.join(rev_cmap.get(g, '') for g in lig.Component)
                    if seq in icon_set:
                        kept.append(lig)
                        matched_icons.add(seq)
                        wanted_glyphs.add(lig.LigGlyph)
                if kept:
                    new_ligs[first_glyph] = kept
            sub.ligatures = new_ligs

# Also retain glyphs for any icon name directly mapped via cmap/glyph name (rare fallback)
all_order = set(font.getGlyphOrder())
for icon in icon_set:
    if icon in all_order:
        wanted_glyphs.add(icon)

# Drop unused glyph entries from Subsetter via exact glyph list + required ASCII chars
options = Options()
options.layout_features = ['liga', 'calt', 'clig', 'rlig']
options.desubroutinize = True
options.hinting = False
options.flavor = 'woff2'

subsetter = Subsetter(options=options)
subsetter.populate(glyphs=list(wanted_glyphs))
subsetter.subset(font)

# Now fix wght=400, GRAD=0, opsz=24 while keeping FILL (0..1) so .material-symbols-fill works identically!
font = instantiateVariableFont(font, {'wght': 400, 'GRAD': 0, 'opsz': 24}, inplace=False)

font.flavor = 'woff2'
font.save(out_font)
missing = sorted(icon_set - matched_icons)
print(f'Source: {os.path.getsize(src_font)/1024:.1f} KB')
print(f'Subset: {os.path.getsize(out_font)/1024:.1f} KB ({len(font.getGlyphOrder())} glyphs, matched {len(matched_icons)}/{len(icon_set)} icons)')
if missing:
    print(f'Unmatched ({len(missing)}):', ', '.join(missing[:30]))
`;

const result = execFileSync('python', ['-c', pyScript], { encoding: 'utf8' });
console.log(result.trim());
fs.unlinkSync(outTextPath);
