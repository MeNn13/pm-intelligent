import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const solution = 'src/PMIntelligent.slnx';
const spec = 'contract/openapi.json';
const generatedDtos = 'src/PMIntelligent.API/Contracts/ApiContracts.g.cs';
const generated = [
  spec,
  generatedDtos,
  'src/PMIntelligent.WebApp/src/shared/api/generated',
];
const executableCs = [
  ':(glob)src/**/*.cs',
  `:(exclude,literal)${generatedDtos}`,
];

function command(program, args, { capture = false, accept = [0], input, cwd } = {}) {
  const result = spawnSync(program, args, {
    cwd,
    encoding: 'utf8',
    input,
    maxBuffer: 32 * 1024 * 1024,
    stdio: [input === undefined ? 'inherit' : 'pipe', capture ? 'pipe' : 'inherit', 'inherit'],
  });
  if (result.error) {
    throw result.error;
  }
  if (!accept.includes(result.status)) {
    throw new Error(`${program} ${args.join(' ')} failed (${result.signal ?? result.status})`);
  }
  return result.stdout;
}

function git(args, options = {}) {
  return command('git', args, { ...options, capture: true });
}

function baseCommit() {
  const requested = process.env.QUALITY_BASE_REF;
  if (requested && /^0+$/.test(requested)) {
    return git(['hash-object', '-t', 'tree', '--stdin'], { input: '' }).trim();
  }
  if (requested) {
    return git(['rev-parse', '--verify', '--end-of-options', `${requested}^{commit}`]).trim();
  }
  return git(['merge-base', 'HEAD', 'origin/master']).trim();
}

function installBrowser() {
  const args = ['node_modules/playwright/cli.js', 'install', 'chromium'];
  if (process.env.QUALITY_BROWSER_SYSTEM_DEPS === '1') {
    args.push('--with-deps');
  }
  command(process.execPath, args);
}

function checkCommits() {
  const head = process.env.QUALITY_HEAD_REF || 'HEAD';
  const args = ['--run', 'commitlint', '--'];
  const range = /^0+$/.test(process.env.QUALITY_BASE_REF ?? '') ? head : `${baseCommit()}..${head}`;
  // Read parent hashes as well as messages so only real merges get the GitHub exception.
  const history = git(['log', '-z', '--format=%P%n%B', '--end-of-options', range, '--']);
  for (const record of history.split('\0').filter(Boolean)) {
    const separator = record.indexOf('\n');
    const parents = record.slice(0, separator).split(' ');
    const message = record.slice(separator + 1);
    if (parents.length === 2 && /^Merge pull request #[1-9]\d* from \S+\/\S+(?:\r?\n|$)/.test(message)) {
      continue;
    }
    command(process.execPath, args, { input: message });
  }
  if (process.env.GITHUB_EVENT_NAME === 'pull_request') {
    command(process.execPath, args, { input: process.env.QUALITY_PR_TITLE + '\n' });
  }
}

function checkGenerated() {
  // Keep the staging directory below the repository so the generators can resolve the installed npm dependencies.
  mkdirSync('artifacts', { recursive: true });
  const temporary = mkdtempSync(join('artifacts', 'generate-'));
  try {
    cpSync('contract', join(temporary, 'contract'), {
      recursive: true,
      filter: (source) => resolve(source) !== resolve(spec),
    });
    for (const path of ['package.json', 'global.json', '.config/dotnet-tools.json']) {
      const target = join(temporary, path);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(path, target);
    }
    command(process.execPath, ['--run', 'generate'], { cwd: temporary });
    const regenerated = generated.filter((path) => {
      const output = join(temporary, path);
      if (!existsSync(output)) {
        throw new Error(`The generator did not recreate ${path}`);
      }
      if (!existsSync(path)) {
        return true;
      }
      return Boolean(git(['diff', '--no-index', '--name-only', '--', output, path], { accept: [0, 1] }));
    });
    const changed = git(['diff', '--name-status', '--', ...generated]);
    const untracked = git(['ls-files', '--others', '--', ...generated]);
    if (regenerated.length || changed || untracked) {
      for (const path of regenerated) {
        console.error(`Regeneration differs from ${path}`);
      }
      process.stderr.write(changed + untracked);
      throw new Error('Generated files have drifted. Run mise run generate, then stage the outputs.');
    }
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

function checkBreakingChanges() {
  const base = baseCommit();
  const basePaths = git(['ls-tree', '--name-only', base, '--', spec]);
  if (!basePaths) {
    console.log(`No OpenAPI contract at ${base}. Skipping compatibility comparison for the initial contract.`);
    return;
  }
  command('oasdiff', ['breaking', `${base}:${spec}`, spec, '--fail-on', 'WARN', '--allow-external-refs=false']);
}

function checkCoverage() {
  const results = 'artifacts/coverage';
  rmSync(results, { recursive: true, force: true });
  mkdirSync(results, { recursive: true });
  command('dotnet', [
    'test', solution, '-c', 'Release', '--no-build', '--no-restore', '--collect', 'XPlat Code Coverage',
    '--results-directory', results,
  ]);
  const reports = readdirSync(results, { recursive: true })
    .filter((name) => name.endsWith('coverage.cobertura.xml'))
    .map((name) => join(results, name));
  if (reports.length === 0) {
    throw new Error('dotnet test did not produce a Cobertura coverage report');
  }

  const base = baseCommit();
  const diffArgs = ['-c', 'core.quotePath=false', 'diff', '--no-ext-diff', '--no-color'];
  let diff = git([...diffArgs, base, '--', ...executableCs]);
  const untracked = git(['ls-files', '-z', '--others', '--exclude-standard', '--', ...executableCs]);
  for (const file of untracked.split('\0').filter(Boolean)) {
    diff += git([...diffArgs, '--no-index', '--', '/dev/null', file], { accept: [0, 1] });
  }

  const temporary = mkdtempSync(join(tmpdir(), 'pm-diff-cover-'));
  try {
    const diffFile = join(temporary, 'changes.diff');
    writeFileSync(diffFile, diff, 'utf8');
    command('diff-cover', [...reports, '--compare-branch', base, '--diff-file', diffFile, '--fail-under', '80']);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

const checks = {
  commits: checkCommits,
  browser: installBrowser,
  generated: checkGenerated,
  breaking: checkBreakingChanges,
  coverage: checkCoverage,
};

try {
  const check = checks[process.argv[2]];
  if (typeof check !== 'function' || !Object.hasOwn(checks, process.argv[2])) {
    throw new Error('Expected browser, commits, generated, breaking, or coverage');
  }
  check();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
