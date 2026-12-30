// Builds the demo page: the app's own pages and components, with sign-in, routing and the
// Convex client swapped for the small stand-ins in this folder, and the backend in a worker.
//   node demo/app/build.mjs <output folder>
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const out = resolve(process.argv[2] ?? "site");
mkdirSync(out, { recursive: true });

const common = {
  bundle: true,
  format: "esm",
  minify: true,
  sourcemap: false,
  absWorkingDir: root,
  loader: { ".woff2": "file" },
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_CONVEX_URL": '""' },
  tsconfigRaw: { compilerOptions: { jsx: "react-jsx", paths: { "@/*": [`${root}/*`] } } },
  logLevel: "warning",
};

await build({
  ...common,
  entryPoints: { app: join(here, "main.tsx") },
  outdir: out,
  target: "es2022",
  alias: {
    "@clerk/nextjs": join(here, "clerk.tsx"),
    "convex/react": join(here, "convex-react.tsx"),
    "next/link": join(here, "link.tsx"),
  },
});
await build({
  ...common,
  entryPoints: { worker: join(here, "worker.ts") },
  outdir: out,
  // Lowers async/await to promises, which async-context.ts relies on.
  target: "es2016",
  supported: { "class-private-field": true, "class-private-method": true, "class-field": true, "async-await": false },
  define: { ...common.define, global: "globalThis" },
  alias: { "node:async_hooks": join(here, "async-context.ts") },
});
await build({ ...common, entryPoints: { app: join(here, "app.css") }, outdir: out, target: "es2022" });
cpSync(join(here, "index.html"), join(out, "index.html"));
