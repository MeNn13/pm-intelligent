import { execFileSync } from 'node:child_process';

const output = execFileSync('docker', [
  'ps', '--quiet', '--no-trunc', '--filter', 'label=io.pm-intelligent.project=pm-intelligent',
], { encoding: 'utf8' }).trim();

if (output) {
  execFileSync('docker', ['stop', ...output.split(/\s+/)], { stdio: 'inherit' });
} else {
  console.log('PM Intelligent: нет запущенных контейнеров.');
}
