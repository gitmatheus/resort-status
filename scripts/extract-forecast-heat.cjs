#!/usr/bin/env node
// Extracts the 7-day forecast heat scale (D9) from is-stevens-open source.
// Read-only: reads source files, transpiles the pure functions in memory with the
// repo's own TypeScript, executes them, and prints JSON to stdout.
// Usage: node extract-forecast-heat.cjs <path-to-is-stevens-open>
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.resolve(process.argv[2] || ".");
const ts = require(path.join(root, "node_modules/typescript"));

const UC = "src/helpers/unit-converter.ts";
const EF = "src/helpers/ui-tiles/elevation-forecast.ts";
const SCSS = "src/styles/components/_elevation-forecast.scss";

const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8").split("\n");
const ucLines = read(UC);
const efLines = read(EF);
const scssLines = read(SCSS);

// Return {start,end,text} (1-based lines) of a top-level function by name.
function fnSpan(lines, name) {
  const re = new RegExp(`^(export\\s+)?function\\s+${name}\\s*\\(`);
  const start = lines.findIndex((l) => re.test(l));
  if (start < 0) throw new Error(`function ${name} not found`);
  let end = start;
  while (end < lines.length && lines[end] !== "}") end++;
  return { start: start + 1, end: end + 1, text: lines.slice(start, end + 1).join("\n") };
}
function lineOf(lines, re) {
  const i = lines.findIndex((l) => re.test(l));
  if (i < 0) throw new Error(`pattern ${re} not found`);
  return { line: i + 1, text: lines[i].trim() };
}
function scssBlock(lines, selector, last = false) {
  const start = last ? lines.findLastIndex((l) => l.trim() === `${selector} {`) : lines.findIndex((l) => l.trim() === `${selector} {`);
  if (start < 0) throw new Error(`selector ${selector} not found`);
  let depth = 0, end = start;
  for (let i = start; i < lines.length; i++) {
    depth += (lines[i].match(/{/g) || []).length - (lines[i].match(/}/g) || []).length;
    if (depth === 0) { end = i; break; }
  }
  return { start: start + 1, end: end + 1, text: lines.slice(start, end + 1).join("\n") };
}
function load(code, exportNames) {
  const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const fn = new Function("exports", `${js}\nreturn { ${exportNames.join(", ")} };`);
  return fn({});
}

// ---- 1. Heat scale: execute tempColorCelsius from source ----
const ucSpans = ["clamp", "rgbToHex", "rgbToRgba", "tempColorCelsius"].map((n) => fnSpan(ucLines, n));
const ucTypes = ucLines.slice(ucLines.findIndex((l) => /^export type TempColorOptions/.test(l)), ucLines.findIndex((l) => /^function clamp/.test(l))).join("\n");
const { tempColorCelsius } = load(ucTypes + "\n" + ucSpans.map((s) => s.text).join("\n\n"), ["tempColorCelsius"]);
const tcc = ucSpans[3];

// Static parse of branches (for line numbers and cross-check).
const branches = [];
for (let i = tcc.start - 1; i < tcc.end; i++) {
  const m = ucLines[i].match(/t >= (-?\d+)\)/);
  const r = (ucLines[i + 1] || "").match(/rgb = \[(\d+), (\d+), (\d+)\];\s*\/\/\s*(#[0-9a-f]{6})/i);
  if (m && r) branches.push({ threshold: Number(m[1]), rgb: [+r[1], +r[2], +r[3]], commentHex: r[4].toLowerCase(), line: i + 2 });
  if (/^\s*\} else \{/.test(ucLines[i])) {
    const r2 = (ucLines[i + 1] || "").match(/rgb = \[(\d+), (\d+), (\d+)\];\s*\/\/\s*(#[0-9a-f]{6})/i);
    if (r2) branches.push({ threshold: null, rgb: [+r2[1], +r2[2], +r2[3]], commentHex: r2[4].toLowerCase(), line: i + 2 });
  }
}
const toHex = (rgb) => "#" + rgb.map((x) => x.toString(16).padStart(2, "0")).join("");

// Bins over integer Celsius (the renderer always passes Math.round(value)).
const bins = branches.map((b, idx) => {
  const prev = branches[idx - 1];
  const minC = b.threshold; // null => open-ended low (clamped at -50)
  const maxC = idx === 0 ? null : prev.threshold - 1; // null => open-ended high (clamped at 50)
  const hex = toHex(b.rgb);
  return { minC, maxC, hex, rgb: b.rgb, sourceLine: `${UC}:${b.line}`, commentMatchesRgb: b.commentHex === hex };
}).reverse(); // coldest first

// Cross-check every integer -60..60 against executed source.
const mismatches = [];
for (let c = -60; c <= 60; c++) {
  const bin = bins.find((b) => (b.minC === null || c >= b.minC) && (b.maxC === null || c <= b.maxC));
  if (!bin || bin.hex !== tempColorCelsius(c)) mismatches.push(c);
}

// ---- 2. Text rule + blend: execute from elevation-forecast.ts ----
const efSpans = ["getReadableTextColor", "hexToRgb", "rgbToHex", "blendHexColors", "getSnowFill", "getLiquidFill"].map((n) => fnSpan(efLines, n));
const ef = load(efSpans.map((s) => s.text).join("\n\n"), ["getReadableTextColor", "blendHexColors", "getSnowFill", "getLiquidFill"]);
const textLine = lineOf(efLines, /const text = rounded <= .* \? "#[0-9a-f]+" : getReadableTextColor\(bg\)/i);
const tm = textLine.text.match(/rounded <= (-?\d+) \|\| rounded >= (-?\d+) \? "(#[0-9a-f]+)"/i);
const lumLine = lineOf(efLines, /const luminance = /);
const lm = lumLine.text.match(/([\d.]+) \* r \+ ([\d.]+) \* g \+ ([\d.]+) \* b/);
const thrLine = lineOf(efLines, /return luminance < \d+ \?/);
const thm = thrLine.text.match(/luminance < (\d+) \? "(#[0-9a-f]+)" : "(#[0-9a-f]+)"/i);
const textFor = (rounded) => (rounded <= +tm[1] || rounded >= +tm[2] ? tm[3] : ef.getReadableTextColor(tempColorCelsius(rounded)));

const leftMidLine = lineOf(efLines, /const leftMid = blendHexColors\(/);
const rightMidLine = lineOf(efLines, /const rightMid = blendHexColors\(/);
const ratio = Number(leftMidLine.text.match(/, ([\d.]+)\)/)[1]);
const styleLine = lineOf(efLines, /--noaa-temp-color: \$\{bg\}/);

// ---- 3. Bars ----
const snowFill = fnSpan(efLines, "getSnowFill");
const liquidFill = fnSpan(efLines, "getLiquidFill");
const divisor = (span) => Number(span.text.match(/valueMm \/ (\d+)/)[1]);
const minFill = (span) => Number(span.text.match(/fill < ([\d.]+) \? ([\d.]+)/)[2]);
const decl = (block, prop) => { const m = block.text.match(new RegExp(`\\n\\s*${prop}:\\s*([^;]+);`)); return m ? m[1].trim() : null; };

const cellTemp = scssBlock(scssLines, ".elev-forecast-details-cell-temp");
const cellTempStack = scssBlock(scssLines, ".elev-forecast-details-cell-temp + .elev-forecast-details-cell-temp");
// Two separate .elev-forecast-details-cell-snow blocks exist; collect both.
const snowBlocks = [];
scssLines.forEach((l, i) => { if (l.trim() === ".elev-forecast-details-cell-snow {") { let j = i; while (scssLines[j].trim() !== "}") j++; snowBlocks.push({ start: i + 1, end: j + 1, text: scssLines.slice(i, j + 1).join("\n") }); } });
const liquidCell = scssBlock(scssLines, ".elev-forecast-details-cell-liquid", true);
const snowBar = scssBlock(scssLines, ".elev-forecast-details-snow-bar");
const liquidBar = scssBlock(scssLines, ".elev-forecast-details-liquid-bar", true);
const barShellStart = scssLines.findIndex((l) => l.trim() === ".elev-forecast-details-snow-bar,");
let barShellEnd = barShellStart; { let d = 0; for (let i = barShellStart + 1; i < scssLines.length; i++) { d += (scssLines[i].match(/{/g) || []).length - (scssLines[i].match(/}/g) || []).length; if (d === 0 && /}/.test(scssLines[i])) { barShellEnd = i; break; } } }
const barShell = { start: barShellStart + 1, end: barShellEnd + 1, text: scssLines.slice(barShellStart, barShellEnd + 1).join("\n") };

const snowBg = snowBlocks.map((b) => decl(b, "background")).find(Boolean);
const snowDivider = snowBlocks.map((b) => decl(b, "border-bottom")).find(Boolean);
const snowFillBg = snowBar.text.match(/background: (linear-gradient\([^;]+\));/)[1];
const snowFillH = snowBar.text.match(/height: ([^;]+);/)[1];
const liquidFillBg = liquidBar.text.match(/background: (linear-gradient\([^;]+\));/)[1];
const liquidFillH = liquidBar.text.match(/height: ([^;]+);/)[1];
const liquidCellBg = decl(liquidCell, "background");

// WCAG 2.x contrast (informational; not part of the source).
const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const relL = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
const contrast = (a, b) => { const [x, y] = [relL(a), relL(b)].sort((p, q) => q - p); return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100; };
const varsLines = read("src/styles/abstracts/_variables.scss");
const gray50 = lineOf(varsLines, /--color-gray-50:/);
// Per-degree convenience table, executed from source.
const perDegree = [];
for (let c = -25; c <= 15; c++) perDegree.push({ c, hex: tempColorCelsius(c), text: textFor(c) });

const out = {
  source: `${UC}:${tcc.start}-${tcc.end}; ${EF}:${efSpans[0].start}-${efSpans[0].end},${efSpans[3].start}-${efSpans[3].end},${styleLine.line - 13}-${styleLine.line}; ${SCSS}:${cellTemp.start}-${cellTempStack.end},${snowBlocks[0].start}-${barShell.end},${snowBar.start}-${liquidBar.end}`,
  extractedAt: "2026-12-08",
  extractedBy: "node extract-forecast-heat.cjs <is-stevens-open> (transpiles and executes the source functions; static parse cross-checked)",
  locked: "D9: heat scale + neighbor blend must render identically on web, iOS, Android",
  inputRule: {
    description: "Renderer passes Math.round(valueCelsius) into tempColorCelsius for the cell and for each neighbor. Imperial users see the same Celsius bins; only the printed number is converted.",
    roundingSource: `${EF}:${lineOf(efLines, /const rounded = Math.round\(value\);/).line}`,
    clampC: { min: -50, max: 50, source: `${UC}:${tcc.start + 4}-${tcc.start + 5}` },
  },
  tempColorCelsius: bins.map(({ minC, maxC, hex, rgb, sourceLine, commentMatchesRgb }) => {
    const probe = minC ?? maxC; const text = textFor(probe);
    return { minC, maxC, hex, rgb, text, wcagContrastTextOnHex: contrast(text, hex), sourceLine, commentMatchesRgb };
  }),
  tempColorCelsiusCheck: { integersTested: "-60..60", mismatchesVsExecutedSource: mismatches },
  textRule: {
    source: `${EF}:${textLine.line}`,
    code: textLine.text,
    forcedLight: { whenRoundedCAtMost: +tm[1], whenRoundedCAtLeast: +tm[2], color: tm[3] },
    otherwise: {
      function: `getReadableTextColor (${EF}:${efSpans[0].start}-${efSpans[0].end})`,
      luminance: { r: +lm[1], g: +lm[2], b: +lm[3], channelScale: "0-255 sRGB, no linearization", source: `${EF}:${lumLine.line}` },
      threshold: +thm[1], below: thm[2], atOrAbove: thm[3], invalidHexFallback: thm[3],
    },
  },
  blend: {
    ratio,
    channelRounding: "Math.round per RGB channel",
    leftMid: { code: leftMidLine.text, source: `${EF}:${leftMidLine.line}` },
    rightMid: { code: rightMidLine.text, source: `${EF}:${rightMidLine.line}` },
    neighborRule: "Neighbors are values[columnIndex-1] and values[columnIndex+1] of the same metric row of the same day (one rowMap per day). Missing/non-finite neighbor, first column (left) and last column (right) use the cell's own color, i.e. no blend on that side.",
    neighborSource: `${EF}:${lineOf(efLines, /const leftValue = values\[columnIndex - 1\]/).line}-${rightMidLine.line}`,
    gradient: {
      cssSource: `${SCSS}:${cellTemp.start}-${cellTemp.end}`,
      angle: "90deg",
      stops: [{ color: "leftMid", at: 0 }, { color: "cellColor", at: 0.5 }, { color: "rightMid", at: 1 }],
      background: "background-color = cellColor underneath the gradient",
      edgeToEdge: decl(cellTemp, "margin-left") + " / " + decl(cellTemp, "margin-right") + " (column padding --elev-forecast-col-padding = var(--space-3) = 8px)",
      rowStacking: `${SCSS}:${cellTempStack.start}-${cellTempStack.end} margin-top: calc(-1 * var(--elev-forecast-row-gap)) so Max/Min/Chill rows touch`,
      rowHeight: "var(--elev-forecast-row-height) = 32px",
    },
  },
  perDegreeExecuted: perDegree,
  snowBar: {
    status: "candidate to keep, owner to confirm (not locked)",
    fill: { formula: `clamp(mm / ${divisor(snowFill)}, 0, 1); if 0 < fill < ${minFill(snowFill)} then ${minFill(snowFill)}`, fullAtMm: divisor(snowFill), minFill: minFill(snowFill), source: `${EF}:${snowFill.start}-${snowFill.end}` },
    cellBackground: snowBg, divider: snowDivider,
    fillBackground: snowFillBg, fillHeight: snowFillH,
    cellSource: `${SCSS}:${snowBlocks.map((b) => `${b.start}-${b.end}`).join(",")}`,
    barSource: `${SCSS}:${barShell.start}-${barShell.end},${snowBar.start}-${snowBar.end}`,
    track: { radius: decl(barShell, "border-radius"), fillInsetPx: 2, fillRadius: "3px 3px 0 0" },
    valueText: "number printed centered over the bar, 0.7rem/600, color var(--color-text-primary)",
    zeroValueText: "— (em dash) when mm <= 0 or rounds to 0.0",
  },
  rainBar: {
    status: "candidate to keep, owner to confirm (not locked)",
    fill: { formula: `clamp(mm / ${divisor(liquidFill)}, 0, 1); if 0 < fill < ${minFill(liquidFill)} then ${minFill(liquidFill)}`, fullAtMm: divisor(liquidFill), minFill: minFill(liquidFill), source: `${EF}:${liquidFill.start}-${liquidFill.end}` },
    cellBackground: liquidCellBg,
    cellBackgroundResolved: `${gray50.text.match(/#[0-9a-f]{6}/i)[0]} (--color-gray-50 is defined at src/styles/abstracts/_variables.scss:${gray50.line}, so the #f9fafb fallback never applies)`,
    fillBackground: liquidFillBg, fillHeight: liquidFillH,
    barSource: `${SCSS}:${liquidBar.start}-${liquidBar.end}`,
    designSpecDiscrepancy: "design/features/ui-add-vertical-bars-for-forecast-values.md:23 says fill #90d8ff; shipped code uses #c2deed",
  },
};
process.stdout.write(JSON.stringify(out, null, 2) + "\n");
