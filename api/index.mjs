// Vercel Function: every /api/* request (see vercel.json rewrites) is handled by the Seismo Express app,
// pre-bundled by `pnpm --filter @workspace/api-server run build` into artifacts/api-server/dist/vercel.mjs.
export { default } from "../artifacts/api-server/dist/vercel.mjs";
