#!/usr/bin/env node
/**
 * Extract one Keep-a-Changelog section from CHANGELOG.md.
 *
 * Usage: node scripts/extract-changelog-section.mjs <version> [outfile]
 * Example: node scripts/extract-changelog-section.mjs 1.1.0 release-notes.md
 */
import fs from 'fs';

const version = String(process.argv[2] || '').trim();
const outfile = String(process.argv[3] || 'release-notes.md').trim();

if (!version) {
  console.error('Usage: extract-changelog-section.mjs <version> [outfile]');
  process.exit(1);
}

const changelogPath = 'CHANGELOG.md';
if (!fs.existsSync(changelogPath)) {
  console.error(`Missing ${changelogPath}`);
  process.exit(1);
}

const changelog = fs.readFileSync(changelogPath, 'utf8');
const escaped = version.replace(/\./g, '\\.');
const header = new RegExp(`^## \\[${escaped}\\][^\\n]*\\n`, 'm');
const match = header.exec(changelog);
if (!match) {
  console.error(`No CHANGELOG section for [${version}]`);
  process.exit(1);
}

const start = match.index;
const afterHeader = changelog.slice(start + match[0].length);
const nextHeader = afterHeader.search(/^## \[/m);
const section =
  nextHeader === -1
    ? changelog.slice(start).trim()
    : changelog.slice(start, start + match[0].length + nextHeader).trim();

if (!section) {
  console.error(`Empty CHANGELOG section for [${version}]`);
  process.exit(1);
}

fs.writeFileSync(outfile, `${section}\n`);
console.log(`Wrote ${outfile} (${section.length} chars) for ${version}`);
