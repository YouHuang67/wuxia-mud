import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Strictly scan implementation & content directories only (PM-R1-05):
// excludes scripts/, docs/, refs/, workspace/ so blacklist definitions and research notes never self-match.
const SCAN_ROOTS = ['packages', 'apps', 'content'];
const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  'dist-pwa',
  'dist-cap',
  'build',
  'coverage',
  '.saves',
  '.generated',
  '.git',
]);

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.yaml',
  '.yml',
  '.html',
  '.css',
  '.md',
]);

// Reference/code-leak terms + Red-light IP & Unresolved Yellow-light terms (02 §5.2-5.3, D-R2-04, PT-D1-03).
const FORBIDDEN_TERMS = [
  // Reference repository & original engine asset leaks
  'refs/RMXP-Hero',
  'RMXP-Hero',
  'GmudEnemy',
  'GmudCore',
  'GmudKungfu',
  'New_Data.rb',
  'NetworkSupport.dll',
  'Scripts.rxdata',
  'MapInfos.rxdata',
  // Red-light third-party IP (Jin Yong / Gulong / SNK / Anime / Western / original unique bosses)
  '平一指',
  '梯云纵',
  '商宝震',
  '商剑鸣',
  '王维扬',
  '马行空',
  '阎基',
  '平阿四',
  '白瑞德',
  '史婆婆',
  '阿绣',
  '北海鳄神',
  '屠龙刀',
  '龙象般若功',
  '东方求败',
  '清虚道长',
  '青龙会',
  '红鞋子',
  '未知火舞',
  '不知火舞',
  '不知火流',
  '藤王丸',
  '枳右京',
  '和仲阳',
  '花讽院',
  '娜可露',
  '十兵卫',
  '孙悟菜',
  '天津虾',
  '龟仙人',
  '野比',
  '人猿泰山',
  '巴巴雷恩',
  '商家堡',
  '冰火岛',
  '尹贺谷',
  '尹贺',
  '封万剑',
  '何铁手',
  '袁程志',
  '茅十七',
  '韦小宝',
  '西门广',
  '潘小莲',
  '葛朗台',
  // Unresolved yellow-light names replaced by locked clean-room naming table (content/core/naming.yaml)
  '平安镇',
  '兽王派',
  '菜花宝典',
  '黄金英雄坛说',
  '白金英雄坛说',
  '花佗',
  '玉女峰',
  '大雪山寨',
  '雪山剑派',
  '红莲教',
  '花间派',
  // M1-D1-01 expanded v1.0.0 clean-room blacklist (third-party IP martial skills / items / sects / names)
  '软猬甲',
  '神倒鬼跌',
  '三环套月',
  '梅雪六出',
  '化掌为刀',
  '兰花点穴手',
  '燕孤城',
  '玄铁堡',
  '青龙寨',
  '寒潭蛇胆',
];

function collectFiles(dirPath, acc) {
  if (!fs.existsSync(dirPath)) return;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      collectFiles(path.join(dirPath, entry.name), acc);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (TEXT_EXTENSIONS.has(ext)) {
        acc.push(path.join(dirPath, entry.name));
      }
    }
  }
}

const files = [];
for (const root of SCAN_ROOTS) {
  collectFiles(path.join(ROOT_DIR, root), files);
}

const violations = [];

for (const filePath of files) {
  const relPath = path.relative(ROOT_DIR, filePath).split(path.sep).join('/');
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const term of FORBIDDEN_TERMS) {
      if (line.includes(term)) {
        violations.push(`${relPath}:${i + 1} matched forbidden term "${term}"`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`[CLEANROOM-FAIL] Found ${violations.length} clean-room violation(s):`);
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`[CLEANROOM-OK] Scanned ${files.length} file(s) under [${SCAN_ROOTS.join(', ')}], 0 violations.`);
