// Records the rose for devices without WebGL, one still picture at a time, so a slow computer still gets a smooth film.
// Needs Playwright and ffmpeg. Usage: serve the folder, then: node tools/record-film.js http://localhost:8000 <work folder>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFile } = require('child_process');
const [url, work] = process.argv.slice(2), only = process.argv[4], limit = +process.argv[5] || 1e9;
const FPS = 30, STILL = 31, LOOP = 10, FRAMES = (STILL + LOOP) * FPS, WORKERS = 2;   // 10 s is 8 heartbeats, so the loop joins up
const shapes = { wide: [1280, 720, 1.25], tall: [390, 844, 2] };

async function record(name, worker) {
  const [width, height, deviceScaleFactor] = shapes[name], dir = path.join(work, name); fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(path.join(dir, FRAMES - 1 + '.jpg').replace(/(\d+)\.jpg$/, m => m.padStart(9, '0')))) return;   // already recorded: only encode again
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor })).newPage();
  page.on('pageerror', e => console.log(name, e.message));
  await page.route(u => u.pathname === '/', async r => {
    const res = await r.fetch(), body = (await res.text()).replace('az += dt * (.13 - .07 * hush)', 'az += dt * .13 * SPIN')
      .replace('let az = .6', 'let az = 2');           // so the turn ends with a leaf on each side
    if (!body.includes('* SPIN') || !body.includes('let az = 2')) throw Error('A line about turning in index.html changed. Update this script.');
    r.fulfill({ response: res, body });
  });
  await page.addInitScript(() => {
    let seed = 7; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    let now = 0, next = null; window.SPIN = 1;
    performance.now = () => now; window.requestAnimationFrame = f => { next = f; return 1; };
    const G = WebGLRenderingContext.prototype, draw = G.drawElements; let on = true;
    G.drawElements = function (...a) { if (on) draw.apply(this, a); };
    window.ready = () => !!next;
    window.step = (ms, show) => { now += ms; on = show; const f = next; next = null; f(now); };
    window.shot = () => {      // the canvas plus the soft glow the page lays over it
      const c = document.getElementById('c'), o = document.createElement('canvas'), k = devicePixelRatio, g = document.getElementById('glow');
      o.width = c.width; o.height = c.height; const p = o.getContext('2d'); p.drawImage(c, 0, 0);
      const m = new DOMMatrix(getComputedStyle(g).transform), r = .75 * Math.min(innerWidth, innerHeight) * m.a * k, x = m.e * k, y = m.f * k;
      const s = p.createRadialGradient(x, y, 0, x, y, r);
      [[0, '226,30,62,.34'], [.24, '198,22,52,.2'], [.48, '170,14,44,.09'], [.72, '150,12,40,.03'], [1, '150,12,40,0']].forEach(([a, b]) => s.addColorStop(a, `rgba(${b})`));
      p.globalAlpha = +g.style.opacity || 0; p.fillStyle = s; p.fillRect(0, 0, o.width, o.height);
      return o.toDataURL('image/jpeg', .96).split(',')[1];
    };
  });
  await page.goto(url); await page.waitForFunction(() => window.ready());
  await page.focus('#c'); await page.keyboard.press('Enter');      // not the mouse: words move away from it
  for (let i = 0; i < Math.min(FRAMES, limit); i++) {
    const mine = i % WORKERS === worker, x = Math.max(0, Math.min(1, (i / FPS - 26) / (STILL - 26)));
    const jpg = await page.evaluate(([ms, mine, spin]) => { SPIN = spin; step(ms, mine); return mine ? shot() : null; }, [1000 / FPS, mine, 1 - x * x * (3 - 2 * x)]);
    if (jpg) fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), Buffer.from(jpg, 'base64'));
  }
  await browser.close();
}

// The last second fades into the second before the loop point, so nobody sees the jump back.
function encode(name) {
  const src = path.join(work, name), out = path.join(__dirname, '..', 'film'); fs.mkdirSync(out, { recursive: true });
  const run = a => new Promise((ok, no) => execFile('ffmpeg', ['-v', 'error', '-y', ...a], e => e ? no(e) : ok()));
  const end = FRAMES - FPS, back = (STILL - 1) * FPS, pics = path.join(src, '%05d.jpg');
  return Promise.all([
    run(['-framerate', FPS, '-i', pics, '-framerate', FPS, '-start_number', back, '-i', pics, '-filter_complex',
      `[0]split[p][q];[p]trim=end_frame=${end},setpts=PTS-STARTPTS[a];[q]trim=start_frame=${end}:end_frame=${FRAMES},setpts=PTS-STARTPTS[t];` +
      `[1]trim=end_frame=${FPS},setpts=PTS-STARTPTS[h];[t][h]blend=all_expr='A*(1-(N+1)/${FPS})+B*((N+1)/${FPS})'[m];[a][m]concat=n=2,scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p[v]`,
      '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-aq-mode', '3', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-force_key_frames', STILL, '-movflags', '+faststart', '-an', path.join(out, name + '.mp4')].map(String)),
    run(['-i', path.join(src, String((STILL + 2) * FPS).padStart(5, '0') + '.jpg'), '-q:v', '4', path.join(out, name + '.jpg')])
  ]);
}
const names = only ? [only] : Object.keys(shapes);
Promise.all(names.flatMap(n => Array.from({ length: WORKERS }, (_, w) => record(n, w)))).then(() => limit < FRAMES || Promise.all(names.map(encode))).then(() => console.log('film done'), e => { console.log(e); process.exit(1); });
