import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../src/pages/docs/self-hosting/${path}`, import.meta.url), 'utf8');
const colima = read('colima.mdx');
const requirements = read('requirements.mdx');
const nav = readFileSync(new URL('../src/lib/navigation.ts', import.meta.url), 'utf8');

test('Colima page is in the self-hosting navigation after Requirements', () => {
  const req = nav.indexOf("href: '/docs/self-hosting/requirements'");
  const col = nav.indexOf("{ title: 'Colima on macOS', href: '/docs/self-hosting/colima' }");
  assert.ok(req > -1 && col > req);
});

test('Colima page sizes the VM for the Standalone default and Distributed', () => {
  assert.match(colima, /\| Standalone \(the default install\) \| 2 \| 4 GiB \(3 GiB minimum\) \|/);
  assert.match(colima, /\| Distributed \(`\.\/bin\/install --distributed`\) \| 4 \| 12 GiB \(6 GiB minimum\) \|/);
  assert.match(colima, /colima start --cpu 4 --memory 8 --disk 64\n/);
});

test('Colima page does not describe the amd64-only backend as current', () => {
  // Every image of the default install is arm64-native since Standalone became the default.
  assert.doesNotMatch(requirements, /--vz-rosetta/);
  assert.equal(colima.split('--vz-rosetta').length - 1, 1);
  assert.doesNotMatch(colima, /Five of the six|amd64 only and backs|13 service|Temporal worker each/);
  assert.match(colima, /Rosetta \(`--vz-rosetta`\) is not needed/);
});

test('Colima page keeps the default in-VM Docker socket for docker-proxy', () => {
  // Bind-mount sources resolve inside the VM; the Mac-side socket path is wrong there.
  assert.doesNotMatch(colima + requirements, /DOCKER_SOCKET=\$HOME\/\.colima/);
  assert.match(colima, /`DOCKER_SOCKET` \(default `\/var\/run\/docker\.sock`\)\. Leave it at the default\./);
});

test('Colima page documents the installer path check, not a silent failure only', () => {
  assert.match(colima, /Docker cannot see <path>, so the stack's bind mounts would be empty/);
  assert.match(colima, /--mount "\$HOME:w" --mount \/opt\/future-agi:w/);
});
