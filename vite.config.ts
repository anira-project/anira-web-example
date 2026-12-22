import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import license from 'rollup-plugin-license'
import { licenseConfig } from './licenses'
import { fetchModels } from './fetch-models'

// The module's memory is a shared WebAssembly.Memory, which needs cross-origin isolation: every
// response of `vite` and `vite preview` carries COOP and COEP (GitHub Pages cannot send headers,
// coi-serviceworker stands in there).
const CORS_HEADERS = {
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Opener-Policy': 'same-origin',
}

// coi-serviceworker answers every request of the pages in its scope with a copy of the response
// that adds those headers. The copy published here differs from the package's in two places, and
// the build fails if either no longer reads as this expects:
// - The pass-through. coi-serviceworker streams each body through the service worker, and
//   Firefox ends a service worker after about 30 s, which cuts off every response it is still
//   streaming then: the RAVE model's 126 MB on a slower connection (the download aborts, the
//   Worker starts without its engine). Only a navigation and a worker's script need the headers;
//   a same-origin subresource is allowed under require-corp without them. So every other
//   same-origin request is left to the browser.
// - require-corp for every browser. coi-serviceworker 0.1.7 sends COEP `credentialless` to every
//   browser that is neither Chrome nor Firefox (its `coepCredentialless` default), and Safari
//   does not support `credentialless`: its pages were never isolated, so anira's first hand-off
//   of its shared memory to a Worker threw DataCloneError and the page never finished loading.
//   Chrome and Firefox already got require-corp; every page loads same-origin files only.
const COI_FETCH_START =
  'const r=e.request;if("only-if-cached"===r.cache&&"same-origin"!==r.mode)return;'
const COI_PASS_THROUGH =
  'if(!["document","iframe","worker","sharedworker"].includes(r.destination)' +
  '&&new URL(r.url).origin===self.location.origin)return;'
const COI_CREDENTIALLESS_DEFAULT =
  'coepCredentialless:()=>!(window.chrome||window.netscape)'
const COI_REQUIRE_CORP = 'coepCredentialless:()=>!1'
const coiPatch = (contents: string) => {
  if (!contents.includes(COI_FETCH_START)) {
    throw new Error(
      "coi-serviceworker's fetch handler changed; update its pass-through in vite.config.ts"
    )
  }
  if (!contents.includes(COI_CREDENTIALLESS_DEFAULT)) {
    throw new Error(
      "coi-serviceworker's coepCredentialless default changed; update vite.config.ts"
    )
  }
  return contents
    .replace(COI_FETCH_START, COI_FETCH_START + COI_PASS_THROUGH)
    .replace(COI_CREDENTIALLESS_DEFAULT, COI_REQUIRE_CORP)
}

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    // The model files too large for git (the RAVE demo's), into public/ before anything starts.
    fetchModels(),
    viteStaticCopy({
      targets: [
        {
          // Cross-origin isolation on GitHub Pages, which cannot send headers (coiPatch).
          src: 'node_modules/coi-serviceworker/coi-serviceworker.min.js',
          dest: '.',
          transform: coiPatch,
        },
      ],
    }),
  ],
  // The packages as they are: the dev server must not pre-bundle them (anira's module glue loads
  // itself into the inference Workers and the audio worklet; onnxruntime-web, which the
  // Steerable-NAFX check runs as its oracle, loads its own wasm by URL).
  optimizeDeps: { exclude: ['@anira-project/anira', 'onnxruntime-web'] },
  build: {
    target: 'esnext',
    assetsInlineLimit: 0, // Never inline WASM files
    rollupOptions: {
      input: {
        main: './index.html',
        'simple-gain-stereo': './simple-gain-stereo.html',
        'onnx-runtime-web-backend': './onnx-runtime-web-backend.html',
        'pre-post-processors': './pre-post-processors.html',
        'steerable-nafx': './steerable-nafx.html',
        'streaming-gain-stereo': './streaming-gain-stereo.html',
        'js-callback': './js-callback.html',
        'js-copying': './js-copying.html',
        'guitar-lstm': './guitar-lstm.html',
        rave: './rave.html',
        licenses: './licenses.html',
      },
      output: { format: 'es' },
      plugins: [license(licenseConfig)],
    },
  },
  // A worker module (`import url from './engine.ts?worker&url'`) or a worklet module is bundled
  // into one self-contained ES module: a worklet scope cannot import a chunk.
  worker: {
    format: 'es',
    rolldownOptions: { output: { codeSplitting: false } },
  },
  server: { headers: CORS_HEADERS },
  preview: { headers: CORS_HEADERS },
})
