import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'espree';

const ROOT = path.resolve(import.meta.dirname, '..');
const FOLDERS = ['app', 'components', 'packages', 'lib', 'scripts'];
const MAX_LINE = 120;

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit);
    return;
  }
  visit(node);
  for (const value of Object.values(node)) walk(value, visit);
}

function checkJsxTags(file, source, problems) {
  const ast = parse(source, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  });
  walk(ast, (node) => {
    const isTag = node.type === 'JSXOpeningElement' || node.type === 'JSXSelfClosingElement';
    if (!isTag) return;
    const startLine = source.slice(0, node.start).split('\n').length;
    const endLine = source.slice(0, node.end).split('\n').length;
    if (startLine !== endLine) {
      problems.push(`${file}:${startLine} keep each JSX tag on one line`);
    }
  });
}

function collectFiles(folder, collected = []) {
  const fullPath = path.join(ROOT, folder);
  if (!fs.existsSync(fullPath)) return collected;
  for (const entry of fs.readdirSync(fullPath, { withFileTypes: true })) {
    const target = path.join(fullPath, entry.name);
    if (entry.isDirectory()) collectFiles(path.relative(ROOT, target), collected);
    else if (/\.(jsx|js|mjs)$/.test(entry.name)) collected.push(target);
  }
  return collected;
}

function stripStrings(line) {
  return line
    .replace(/'[^']*'/g, "''")
    .replace(/"[^"]*"/g, '""')
    .replace(/`[^`]*`/g, '``');
}

function stripRegexes(line) {
  return line.replace(/(^|[=(:,![&|?{;]\s*)\/[^/\n]+\/[gimsuy]*/g, '$1');
}

function isMarkup(line) {
  return /<[A-Za-z]/.test(line);
}

function isFunctionStart(line) {
  return /^(export\s+)?(default\s+)?(async\s+)?function\s+[A-Za-z_$]/.test(line);
}

function isComment(line) {
  const trimmed = line.trim();
  return trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
}

function hasComment(line) {
  let index = 0;
  let previousSignificant = '';
  while (index < line.length) {
    const character = line[index];
    const nextCharacter = line[index + 1];
    if (character === '/' && nextCharacter === '/') return true;
    if (character === '/' && nextCharacter === '*') return true;
    if (character === '"' || character === "'" || character === '`') {
      const quoteCharacter = character;
      index += 1;
      while (index < line.length) {
        if (line[index] === '\\') {
          index += 2;
          continue;
        }
        if (line[index] === quoteCharacter) {
          index += 1;
          break;
        }
        index += 1;
      }
      previousSignificant = quoteCharacter;
      continue;
    }
    if (character === '/') {
      const regexStart = previousSignificant === '' || '=([{,:;!?&|>+-*/%'.includes(previousSignificant);
      const canBeRegex = previousSignificant !== '<' && regexStart;
      const plausible = !/\s/.test(nextCharacter || '') && nextCharacter !== '>' && nextCharacter !== '/';
      if (canBeRegex && plausible) {
        index += 1;
        let inCharacterClass = false;
        while (index < line.length) {
          const currentCharacter = line[index];
          if (currentCharacter === '\\') {
            index += 2;
            continue;
          }
          if (currentCharacter === '[') inCharacterClass = true;
          else if (currentCharacter === ']') inCharacterClass = false;
          index += 1;
          if (currentCharacter === '/' && !inCharacterClass) break;
        }
        previousSignificant = '/';
        continue;
      }
    }
    if (!/\s/.test(character)) previousSignificant = character;
    index += 1;
  }
  return false;
}

function checkComments(file, lines, problems) {
  let inTemplate = false;
  lines.forEach((line, index) => {
    const ticks = countBackticks(line);
    if (inTemplate) {
      if (ticks % 2 === 1) inTemplate = false;
      return;
    }
    if (ticks % 2 === 1) {
      inTemplate = true;
      return;
    }
    if (hasComment(line)) {
      problems.push(`${file}:${index + 1} comment in a source file (comments belong in CSS)`);
    }
  });
}

function withoutComment(line) {
  const codeOnly = stripStrings(line);
  const commentAt = codeOnly.indexOf('//');
  return commentAt === -1 ? line : line.slice(0, commentAt);
}

function codeLength(line) {
  return stripStrings(stripRegexes(withoutComment(line))).trimEnd().length;
}

function checkLineLength(file, lines, problems) {
  lines.forEach((line, index) => {
    if (line.length > MAX_LINE && !isMarkup(line) && codeLength(line) > MAX_LINE) {
      problems.push(`${file}:${index + 1} line is ${line.length} characters (max ${MAX_LINE})`);
    }
  });
}

function checkFunctionSpacing(file, lines, problems) {
  lines.forEach((line, index) => {
    if (!isFunctionStart(line) || index === 0) return;
    let previousIndex = index - 1;
    while (previousIndex >= 0 && isComment(lines[previousIndex])) previousIndex -= 1;
    if (previousIndex >= 0 && lines[previousIndex].trim() !== '') {
      problems.push(`${file}:${index + 1} needs a blank line before this function`);
    }
  });
}

function maskCode(line) {
  let maskedLine = line.replace(/\s*\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
  const characters = maskedLine.split('');
  let index = 0;
  while (index < maskedLine.length) {
    const character = maskedLine[index];
    const previousCharacter = maskedLine.slice(0, index).trimEnd().slice(-1);
    const canStartString = index === 0 || '=([{,:;!?&|<>+-*/%'.includes(previousCharacter);
    if ((character === '"' || character === "'" || character === '`') && canStartString) {
      let end = index + 1;
      while (end < maskedLine.length) {
        if (maskedLine[end] === '\\') {
          end += 2;
          continue;
        }
        if (maskedLine[end] === character) {
          end += 1;
          break;
        }
        end += 1;
      }
      for (let maskIndex = index; maskIndex < Math.min(end, maskedLine.length); maskIndex += 1) {
        characters[maskIndex] = ' ';
      }
      index = end;
      continue;
    }
    index += 1;
  }
  maskedLine = characters.join('').replace(stripRegexesPattern, '$1');
  return maskedLine;
}

const stripRegexesPattern = /(^|[=(:,![&|?{;]\s*)\/[^/\n]+\/[gimsuy]*/g;

function countBackticks(line) {
  let backtickCount = 0;
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '\\') {
      index += 1;
      continue;
    }
    if (line[index] === '`') backtickCount += 1;
  }
  return backtickCount;
}

function hasDenseStatements(line) {
  const maskedLine = maskCode(line);
  let braceDepth = 0;
  let parenDepth = 0;
  let hasOpenedBlock = false;
  for (let index = 0; index < maskedLine.length; index += 1) {
    const character = maskedLine[index];
    if (character === '(') parenDepth += 1;
    else if (character === ')') parenDepth -= 1;
    else if (character === '{') {
      braceDepth += 1;
      hasOpenedBlock = true;
    } else if (character === '}') braceDepth -= 1;
    else if (character === ';') {
      if (braceDepth === 0 && parenDepth === 0) {
        if (maskedLine.slice(index + 1).trim()) return true;
      } else if (hasOpenedBlock && braceDepth > 0) {
        return true;
      }
    }
  }
  return false;
}

function checkDenseStatements(file, lines, problems) {
  let inTemplate = false;
  lines.forEach((line, index) => {
    const ticks = countBackticks(line);
    if (inTemplate) {
      if (ticks % 2 === 1) inTemplate = false;
      return;
    }
    if (ticks % 2 === 1) {
      inTemplate = true;
      return;
    }
    if (isMarkup(line) || isComment(line)) return;
    if (hasDenseStatements(line)) {
      problems.push(`${file}:${index + 1} put one statement per line`);
    }
  });
}

const problems = [];

for (const file of FOLDERS.flatMap((folder) => collectFiles(folder))) {
  const relative = path.relative(ROOT, file);
  const source = fs.readFileSync(file, 'utf8');
  const lines = source.split(/\r?\n/);
  checkComments(relative, lines, problems);
  checkLineLength(relative, lines, problems);
  checkFunctionSpacing(relative, lines, problems);
  checkDenseStatements(relative, lines, problems);
  if (file.endsWith('.jsx')) checkJsxTags(relative, source, problems);
}

if (problems.length) {
  console.error(`${problems.length} style problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}

console.log('Style check passed.');
