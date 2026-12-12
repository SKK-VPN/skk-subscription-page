import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createSubscriptionQrSvg } from '../src/skk/qr-generator.js'

const svg = createSubscriptionQrSvg('https://info.netroute.cc/synthetic-link-123')
const decoder = fileURLToPath(new URL('./decode-qr.py', import.meta.url))
const result = spawnSync('uv', [
  'run', '--no-project',
  '--with', 'zxing-cpp==3.2.2',
  '--with', 'pillow==13.0.0',
  'python', decoder,
], { input: svg, encoding: 'utf8', maxBuffer: 1024 * 1024 })

if (result.error) throw result.error
if (result.stdout) process.stdout.write(result.stdout)
if (result.stderr) process.stderr.write(result.stderr)
if (result.status !== 0) process.exit(result.status ?? 1)
