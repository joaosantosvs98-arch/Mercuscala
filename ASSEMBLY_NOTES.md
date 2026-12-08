# ScalaMeat — assembly notes

Put together from the raw Base44 editor captures in `/workspace/work/scalameat/*.md` (Oct 21, 2026). The raw captures were not touched.
`npm install` and `npm run build` both work. `npm run build` exits 0 and writes `dist/` (about 1.0 MB JS, 32 KB CSS).

## Running it
The app still uses the Base44 SDK (`@base44/sdk`) for data and auth. Set these before `npm run dev` or `npm run build` (see `.env.example`):
- `VITE_BASE44_APP_ID=69c2f9f5a29921f5806890fb`
- `VITE_BASE44_APP_BASE_URL` (the app's Base44 URL, e.g. https://scale-meat-match.base44.app), optional `VITE_BASE44_FUNCTIONS_VERSION`

## What changed beyond plain stitching
1. **Capture artifacts were fixed.** The capture tool dropped spaces between words. This only changes text and spacing, never logic:
   - `newMap()`, `newURLSearchParams`, `returnnull`, `exportconst` (app-params.js)
   - `thrownewError`, `exportconst` (AuthContext)
   - `newBlob`, `importGraficoOcupacaofrom`, `exportdefaultfunction…` (ResultadoFinal)
   - UI labels "EscalaSemanal", "Datainício", "PorPessoa", "PorPeça", "ComAtribuição", "SemAtribuição", "ImportarEscala", "ImprimirRelatório" and "Page NotFound" now have their spaces back.
2. **Formatting was redone.** The captures lost most indentation, so the escala components, Home.jsx, app-params.js, PageNotFound.jsx, index.css and the root configs were run through Prettier (single quotes, width 120). The code is the same, but the layout and line numbers won't match the Base44 editor.
3. **package.json:** `@radix-ui/react-menubar` was `^2.1.6`, a version that doesn't exist on npm, so install failed. It's now `^1.1.6`, the latest 1.x line. This is probably a capture error. Nothing else changed.
4. **src/components/ui/\*** isn't from the app. It's standard shadcn/ui (new-york style) from the official registry, turned into JSX, and covers only what the code imports: button, input, label, sonner, tabs, textarea, toast, toaster, use-toast. `use-toast` sits in `components/ui/` (Base44's layout), and toaster imports it from there.

## Reconstructed parts (not in the captures; check them against the Base44 editor)
- **AtribuirCarnes.jsx, head (about original lines 1–40):** imports, `TURNOS`, `DIAS_BLOQUEIO = 20`, the signature, 10 `useState`s, the history-loading `useEffect`, the merged `pessoas` line, and the `executarToggle` signature. Rebuilt from the assembly manifest and from what the body uses. The 1–68 head capture was never saved.
- **AtribuirCarnes.jsx, seam at original lines 233–236:** one closing `</div>` was added for the "Limpar atribuições" `flex justify-end` wrapper. The JSX nesting needs it, but no capture shows it.
- **AtribuirCarnes.jsx, last line:** the capture's line 371 reads `export default AtribuirCarnes;`. The reconstructed head already uses `export default function`, so that line was dropped (two default exports is a syntax error).
- **AuthContext.jsx, head (lines 1 to the `catch (appError)`):** rebuilt from the standard Base44 AuthContext template. The middle (semantic transcription) and the tail (verbatim) are from captures.
- **pages/Home.jsx, lines 1–40:** rebuilt. Home.jsx isn't routed in App.jsx, so it isn't in the build.

## Missing
- **pages/OAuthConsent.jsx:** lines 1–153 were never captured. Lines 154–239 are kept in `src/pages/OAuthConsent.partial.txt`, which isn't compiled. It isn't routed in App.jsx.
- Root files the captures skipped: `.gitignore`, `eslint.config.js`, `README.md`, and `public/manifest.json` (index.html links to it). Without an eslint config, `npm run lint` won't run.

## Known gaps in the original code (left alone)
- `components/ProtectedRoute.jsx` reads `authChecked` and `checkUserAuth` from `useAuth()`, but the captured AuthContext provider doesn't expose either one. ProtectedRoute isn't used in App.jsx, so this does nothing at runtime.

---

## Supabase port (Oct 21, 2026)
This copy (`scalameat-supabase/`) runs on Supabase instead of the Base44 SDK. See README.md (pt-BR) for setup.
- `src/api/base44Client.js` and `src/lib/app-params.js` were removed. `src/api/supabaseClient.js` exports `base44`/`db`
  with the same `entities.X.list/filter/get/create/bulkCreate/update/delete` and `auth.me/logout` shape; components only
  changed their import line.
- `src/lib/AuthContext.jsx` rewritten on Supabase Auth (same context keys, plus `authChecked`/`checkUserAuth`, which
  fixes the ProtectedRoute gap noted above). `src/pages/LoginPage.jsx` added; App.jsx renders it when there's no session.
- `@base44/sdk` and `@base44/vite-plugin` removed; vite.config.js now declares the `@` alias itself.
- index.html: title "ScalaMeat", lang pt-BR, Base44 favicon removed. `public/manifest.json` added (was missing).
- `supabase/schema.sql`, `supabase/import_from_base44.sql`, `vercel.json`, `.env.example` added.
