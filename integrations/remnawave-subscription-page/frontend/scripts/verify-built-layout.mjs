import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

// Check the CSS emitted by Vite, since PostCSS can change how dimensions work.
const assetDir = 'dist/assets';
const cssPath = process.argv[2] ?? join(assetDir, readdirSync(assetDir).find((name) => name.endsWith('.css')));
const css = readFileSync(cssPath, 'utf8');
const withoutScale = css.replace(/--mantine-scale\s*:\s*1\s*;?/g, '');
if (withoutScale === css) throw new Error('The built CSS does not define the required scale');

const chrome = process.env.CHROME_BIN ?? (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : 'google-chrome');
const temp = mkdtempSync(join(tmpdir(), 'skk-layout-'));

function check(styles, name) {
  const file = join(temp, `${name}.html`);
  writeFileSync(file, `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${styles}</style>
    <div id="root"><header><div class="brand"><span></span></div></header><div class="status">Active</div></div>
    <script>
      const logo = document.querySelector('.brand span').getBoundingClientRect();
      const padding = parseFloat(getComputedStyle(document.querySelector('.status')).paddingTop);
      document.documentElement.dataset.layout = Math.abs(logo.width - 32) < 1 && padding >= 20 ? 'ok' : 'broken';
    </script>`);
  const result = spawnSync(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox',
    '--disable-background-networking', `--user-data-dir=${join(temp, `profile-${name}`)}`,
    '--window-size=390,844', '--dump-dom', `file://${file}`], { encoding: 'utf8', timeout: 30000 });
  if (result.error || result.status !== 0) throw new Error(`Chrome failed during ${name} layout check`);
  return result.stdout.includes('data-layout="ok"');
}

try {
  if (!check(css, 'actual')) throw new Error('Built mobile layout has incorrect dimensions');
  if (check(withoutScale, 'negative')) throw new Error('Layout check did not detect a missing scale');
  console.log('Built mobile layout and missing-scale regression check passed');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
