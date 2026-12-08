import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { freemem } from 'node:os';
import { resolve } from 'node:path';

/**
 * 전체 E2E를 CI와 같은 4묶음으로 순서대로 돌린다(PC 메모리를 한 번에 많이 쓰지 않도록 동시 실행하지 않는다).
 * 한 묶음이 실패해도 나머지를 계속 돌리고, 마지막에 묶음별 결과를 모아 보여 준 뒤 실패가 있으면 실패로 끝난다.
 * 중단됐으면 `pnpm run test:e2e:all --from=3`처럼 시작 묶음을 골라 이어 돌린다. 일부만 돌린 결과는 전체 통과가 아니다.
 * 미리보기가 `dist`를 쓰므로 먼저 빌드한다. 묶음 정의는 `.github/workflows/checks.yml`과 같아야 한다.
 */
const GROUPS = [
  { name: 'chromium 1/3', args: ['--project=desktop', '--project=mobile', '--shard=1/3'] },
  { name: 'chromium 2/3', args: ['--project=desktop', '--project=mobile', '--shard=2/3'] },
  { name: 'chromium 3/3', args: ['--project=desktop', '--project=mobile', '--shard=3/3'] },
  { name: 'webkit', args: ['--project=webkit-iphone'] },
];

const first = firstGroup(process.argv.slice(2));
const selected = GROUPS.slice(first - 1);
const skipped = GROUPS.slice(0, first - 1);

const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const build = spawnSync(pnpm, ['run', 'build'], { stdio: 'inherit', shell: process.platform === 'win32' });
if (build.status !== 0) {
  console.error('빌드가 실패해 E2E를 시작하지 않습니다.');
  process.exit(build.status ?? 1);
}

const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: resolve('.cache/ms-playwright') };
const results = [];
for (const [index, group] of selected.entries()) {
  const freeAtStart = freeMegabytes();
  console.log(`\n===== [${first + index}/${GROUPS.length}] ${group.name} · 시작 여유 메모리 ${freeAtStart}MB =====`);
  // 묶음이 중간에 끝나면 이전 실행의 수가 남아 보이지 않도록 지운다.
  rmSync(groupReport(group.name), { force: true });
  const started = Date.now();
  const run = spawnSync(
    process.execPath,
    [resolve('node_modules/@playwright/test/cli.js'), 'test', '--reporter=list,json', ...group.args],
    { stdio: ['inherit', 'inherit', 'inherit'], env: { ...env, PLAYWRIGHT_JSON_OUTPUT_NAME: groupReport(group.name) } },
  );
  results.push({
    name: group.name,
    status: run.status ?? 1,
    seconds: Math.round((Date.now() - started) / 1000),
    memory: `여유 메모리 ${freeAtStart}→${freeMegabytes()}MB`,
  });
}

console.log(skipped.length === 0 ? '\n===== 전체 E2E 결과 =====' : '\n===== 일부 E2E 결과 =====');
for (const group of skipped) {
  console.log(`${group.name}: 안 돌림`);
}
for (const result of results) {
  const counts = readCounts(groupReport(result.name));
  const verdict = result.status === 0 ? '통과' : '실패';
  console.log(`${result.name}: ${verdict} · ${counts} · ${result.seconds}초 · ${result.memory}`);
}
const failed = results.filter((result) => result.status !== 0);
if (failed.length > 0) {
  console.error(`실패한 묶음: ${failed.map((result) => result.name).join(', ')}`);
  process.exit(1);
}
if (skipped.length > 0) {
  console.log(`돌린 묶음 ${selected.length}개는 통과, 안 돌린 묶음 ${skipped.length}개. 전체 E2E 통과가 아닙니다.`);
} else {
  console.log(`묶음 ${GROUPS.length}개를 모두 돌려 통과했습니다.`);
}

function firstGroup(args) {
  // pnpm이 구분 기호 `--`를 그대로 넘길 수 있다.
  const options = args.filter((arg) => arg !== '--');
  if (options.length === 0) {
    return 1;
  }
  const match = options.length === 1 ? /^--from=(\d+)$/.exec(options[0]) : null;
  const number = match ? Number(match[1]) : 0;
  if (number < 1 || number > GROUPS.length) {
    console.error(`사용법: pnpm run test:e2e:all [--from=1~${GROUPS.length}]`);
    process.exit(1);
  }
  return number;
}

function freeMegabytes() {
  return Math.round(freemem() / 1024 / 1024);
}

function groupReport(name) {
  return resolve('.cache', `e2e-all-${name.replace(/\W+/g, '-')}.json`);
}

function readCounts(path) {
  try {
    const stats = JSON.parse(readFileSync(path, 'utf8')).stats;
    return `통과 ${stats.expected} · 실패 ${stats.unexpected} · 불안정 ${stats.flaky} · 건너뜀 ${stats.skipped}`;
  } catch {
    return '수를 읽지 못함(묶음이 중간에 끝났을 수 있음)';
  }
}
