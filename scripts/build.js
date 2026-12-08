#!/usr/bin/env node
'use strict';

// Package a Vetro Shard folder into a .vplugin file.
// Usage: node scripts/build.js <project-folder>

var fs = require('fs');
var path = require('path');

var project = process.argv[2];
if (!project) {
  console.error('Usage: node scripts/build.js <project-folder>');
  process.exit(1);
}

var root = path.resolve(__dirname, '..');
var dir = path.resolve(root, project);
var manifestPath = path.join(dir, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
  console.error('No manifest.json found in ' + project);
  process.exit(1);
}

var manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
var files = {};
['README.md', 'index.js'].forEach(function (name) {
  var file = path.join(dir, name);
  if (fs.existsSync(file)) files[name] = fs.readFileSync(file, 'utf8');
});

var outDir = path.join(root, 'dist');
fs.mkdirSync(outDir, { recursive: true });
var name = path.basename(dir) + '-' + manifest.version + '.vplugin';
var out = path.join(outDir, name);
fs.writeFileSync(out, JSON.stringify({ format: 'vetro-plugin', version: 1, manifest: manifest, files: files }));
console.log('Wrote ' + path.relative(root, out));
