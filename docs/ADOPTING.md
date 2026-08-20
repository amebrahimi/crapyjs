# Adding crapyjs to an existing project

A 15-minute path from "installed" to "fails CI when someone ships untested complexity".

## What it tells you

crapyjs does not run your tests. It reads the coverage report your test runner already
produces, combines it with each function's cyclomatic complexity, and scores every
function:

```
CRAP = CC^2 * (1 - coverage)^3 + CC
```

The point is to find the functions where *both* things are true: branchy and untested.
A 20-branch function at 100% coverage scores 20. The same function at 0% scores 8020.
A trivial getter nobody tests scores 1. So it answers a question plain coverage cannot:
not "what is untested" but "what is untested and will hurt".

## 1. Install

```bash
npm i -D crapyjs
```

## 2. Make your test runner emit an istanbul JSON report

This is the only real setup step. crapyjs reads `coverage/coverage-final.json`, the
istanbul format that jest, vitest, c8 and nyc all speak - it just has to be turned on.

**jest** - already writes it under `--coverage`, but only for files a test touched. Add
`collectCoverageFrom` so untested files appear at 0% instead of vanishing:

```js
// jest.config.js
export default {
  collectCoverage: true,
  coverageReporters: ['text', 'json'],          // 'json' is the one crapyjs needs
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!**/*.d.ts']
}
```

**vitest**:

```ts
// vitest.config.ts
export default defineConfig({
  test: {
    coverage: { reporter: ['text', 'json'], reportsDirectory: 'coverage', all: true }
  }
})
```

**neither** - if you run plain `node --test` or similar, skip config entirely and let
crapyjs drive c8 itself. That is its default behaviour.

Verify before going further:

```bash
npm test -- --coverage && ls coverage/coverage-final.json
```

If that file is missing, nothing below will work and every function will read `N/A`.

## 3. See where you stand

Run it with the gate effectively off, worst first:

```bash
npx crapyjs --no-coverage --threshold 9999
```

`--no-coverage` means "use the report already on disk" - the fast path, and the one you
want locally. Without it, crapyjs deletes `coverage/` and regenerates it first.

Read the top 20 rows. That is your actual risk list.

## 4. Pick a threshold you can pass today

Do not start at the default of 8 - an existing codebase will have dozens of violations
and the gate becomes noise you learn to ignore. Instead set it just above your current
worst score and ratchet down as you fix things.

```bash
npx crapyjs --no-coverage --threshold 45     # today's worst is 43? start here
```

Useful reference points, all assuming zero coverage: `CC 3 -> 30`, `CC 5 -> 130`,
`CC 8 -> 520`. And at 100% coverage `CRAP == CC`, so a threshold below 9 also caps how
complex any function may be, however well tested. A threshold of 30 is a realistic
medium-term target for most codebases.

## 5. Wire it into package.json

```json
{
  "scripts": {
    "crap": "crapyjs --no-coverage --threshold 45",
    "crap:changed": "crapyjs --no-coverage --changed --threshold 45"
  }
}
```

`--changed` limits the report to files git sees as modified - the right variant for a
pre-commit hook, since it says nothing about code you did not touch.

## 6. Gate CI

Exit codes: `0` clean, `1` bad usage, `2` threshold exceeded. So it gates with no glue:

```yaml
- run: npm test -- --coverage
- run: npx crapyjs --no-coverage --threshold 45
```

Keep coverage generation as its own step. A test failure then reads as a test failure,
instead of surfacing as a confusing crapyjs error.

## Framework notes

**NestJS** works untouched: sources in `src/`, and `npm run test:cov` already writes
`coverage/coverage-final.json`. For a Nest monorepo, name the projects - a directory
argument means that directory's `src/` tree:

```bash
npx crapyjs --no-coverage apps/api libs/shared
```

**Next.js** depends on layout. With the `src/` layout it works untouched. With `app/` at
the repo root there is no `src/`, so name the files:

```bash
npx crapyjs --no-coverage $(find app lib components -type f \
  \( -name '*.ts' -o -name '*.tsx' \) ! -name '*.d.ts')
```

Do not expect much from component files - JSX has almost no branches. The signal lives in
`lib/`, hooks, server actions and route handlers. Also note that Playwright and other
browser E2E runs produce no istanbul coverage unless you instrument the build, so feed
crapyjs your unit and integration coverage.

**Monorepos** are grouped by nearest `package.json`, and coverage is read per package. In
a Turborepo, run it as a per-package task rather than once at the root.

## Reading the output

```
Function                       File                                CC    Cov%     CRAP
priceFor                       src/lib/pricing.ts                   7   66.7%      8.8
Page                           src/app/dashboard/page.tsx           3     N/A      N/A
```

- **`N/A`** means no coverage entry matched that function - untested, or excluded from
  `collectCoverageFrom`, or the runner named it differently. It is deliberately not
  scored as 0%, so it never fails the build on a guess. Widespread `N/A` means step 2 is
  misconfigured, not that your code is untested.
- **High CC, high coverage** - tested, but hard to change safely. Refactor when you next
  touch it.
- **Low CC, low coverage** - usually fine to leave alone. This is the trade crapyjs makes
  that a coverage percentage will not.
- Only `if`, `?:`, loops, `catch`, `case` with a test, and `&&`/`||`/`??` count as
  branches. `?.` and a bare `default:` do not.

Anonymous callbacks are not listed on their own - their branches roll up into the
enclosing named function. So a function whose CC looks surprisingly high is usually
carrying a dense `.map()` or `.filter()` chain.

## Programmatic use

Fully typed, if you would rather build your own report or fail on your own rule:

```ts
import { analyzeProject } from 'crapyjs'

const { metrics, maxCrap, thresholdExceeded } = await analyzeProject({
  threshold: 45,
  runCoverage: false
})

const worst = metrics.filter((m) => (m.crapScore ?? 0) > 30)
```

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| Every function `N/A` | No `coverage-final.json`, or it covers different paths than analyzed |
| `No source files to analyze` | No `src/` directory - pass paths explicitly |
| Scores worse than expected | Coverage report is stale; drop `--no-coverage` for one run |
| A file is missing from the report | `.d.ts`, or under `node_modules`, `dist`, `coverage` or a dot-directory |
