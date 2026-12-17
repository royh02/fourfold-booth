export const STATIC_ASSETS = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/share.js', ['share.js', 'text/javascript; charset=utf-8']],
  ['/share.html', ['share.html', 'text/html; charset=utf-8']],
  ['/admin.html', ['admin.html', 'text/html; charset=utf-8']],
  ['/admin.js', ['admin.js', 'text/javascript; charset=utf-8']],
  ['/dive.html', ['dive.html', 'text/html; charset=utf-8']],
  ['/dive.js', ['dive.js', 'text/javascript; charset=utf-8']],
  ['/pose.task', ['pose.task', 'application/octet-stream']],
]);

const vision = 'node_modules/@mediapipe/tasks-vision';
STATIC_ASSETS.set('/vision_bundle.mjs', [vision + '/vision_bundle.mjs', 'text/javascript']);
for (const stem of ['vision_wasm_internal', 'vision_wasm_nosimd_internal']) {
  for (const ext of ['js', 'wasm']) {
    const file = stem + '.' + ext;
    STATIC_ASSETS.set('/' + file, [vision + '/wasm/' + file, ext === 'js' ? 'text/javascript' : 'application/wasm']);
  }
}

export const STATIC_FILES = [...new Set([...STATIC_ASSETS.values()].map(([filename]) => filename.split("/").pop()))];
