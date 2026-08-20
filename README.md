# crapyjs

CRAP metric analyzer for JavaScript and TypeScript projects - a TypeScript port of
[crap4java](../../java/crap4java), which is itself a port of CRAP4J.

CRAP (Change Risk Anti-Patterns) scores every function by combining how branchy it is
with how well it is tested:

```
CRAP = CC^2 * (1 - coverage)^3 + CC
```

A complex function that is well covered scores close to its complexity; a complex
function nobody tests explodes. With 100% coverage `CRAP == CC`, so a function with
`CC >= 9` fails the default threshold of `8` no matter how well it is tested.

## Install

```bash
npm install --save-dev crapyjs
```

Requires Node 18.17 or newer.

## Usage

```bash
npx crapyjs                          # every source file under src/
npx crapyjs --changed                # only files git reports as changed, under src/
npx crapyjs src/a.ts src/b.tsx       # named files
npx crapyjs packages/api             # a directory means <dir>/src/**
npx crapyjs --help
```

By default crapyjs regenerates coverage itself before scoring: for each package it
deletes `coverage/` and `.nyc_output/`, then runs

```bash
npx --yes c8 --reporter=json --reports-dir=coverage npm test
```

and reads the istanbul report at `coverage/coverage-final.json`. Any tool that writes
that format works - c8, nyc, jest (`--coverage --coverageReporters=json`) or vitest.

### Options

| Option | Meaning |
| --- | --- |
| `--threshold <score>` | Fail above this CRAP score (default `8`) |
| `--no-coverage` | Reuse the coverage report already on disk |
| `--coverage-command <cmd>` | Command that regenerates coverage |
| `--coverage-file <path>` | Report path, relative to each package root |

Both `--flag value` and `--flag=value` are accepted. Unknown flags are ignored so a
future flag is never mistaken for a file argument.

### Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Success, threshold respected |
| `1` | Invalid usage |
| `2` | CRAP threshold exceeded |

That makes it a CI gate:

```bash
npx crapyjs --threshold 12 || exit 1
```

### Report

```
CRAP Report
===========
Function                       File                                       CC    Cov%     CRAP
---------------------------------------------------------------------------------------------
childrenOf                     src/ast.ts                                  7  100.0%      7.0
keyName                        src/ast.ts                                  6   72.2%      6.8
```

Worst score first; functions whose coverage cannot be determined are printed as `N/A`
and sorted last rather than being silently scored as covered.

## Programmatic use

```ts
import { analyzeProject, formatReport, type MethodMetric } from 'crapyjs'

const { metrics, maxCrap, thresholdExceeded } = await analyzeProject({
  projectRoot: process.cwd(),
  threshold: 12,
  runCoverage: false,          // reuse the report already on disk
  onWarning: (warning) => console.warn(warning)
})

console.log(formatReport(metrics))
const worst: MethodMetric | undefined = metrics[0]
```

Every layer is exported and injectable, so nothing has to spawn a process to be tested:
`parseMethods` (source -> functions with complexity), `parseCoverage` (istanbul report ->
per-function counters), `analyzeFiles` (both, combined), `CoverageRunner` (takes a
`CommandExecutor`), `CliApplication` (takes `out`/`err` writers) and `run` (argv -> exit
code). See `src/index.ts` for the full surface; all of it ships with type declarations.

## What counts

**Complexity** is 1 plus one for each `if`, ternary, `for`/`for..in`/`for..of`, `while`,
`do..while`, `catch`, `case` with a test, and each `&&`, `||` or `??`. Optional chaining
(`?.`) and a bare `default:` are not branches.

**Reported functions** are the ones that can be named: function declarations, class
methods, getters, setters, private members (`Class.#secret`), class fields holding
functions, functions bound to variables, object members (`obj.method`), assignment
targets (`exports.handler`) and an anonymous default export (`default`). Constructors and
bodiless TypeScript declarations (`declare`, `abstract`, overload signatures) are not
reported.

Anonymous callbacks are not reported either - their branches count towards the function
that contains them, so every branch in a file belongs to exactly one reported function
and nothing is counted twice.

**Files** analyzed are `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts` and `.tsx`.
`.d.ts` declarations, `node_modules`, `dist`, `coverage`, `.nyc_output` and dot-directories
are skipped. Parsing is syntax only (Babel), so a file is readable on its own without
type checking or module resolution.

**Coverage** for a function is the statement coverage inside its body, as recorded by
istanbul. Coverage tools name functions their own way, so entries are matched by exact
`file#name:line`, then by short name on the same line, then by any function on that line,
then by the nearest same-named entry inside the function's line span. A function nothing
matches is `N/A`, never `0%`.

**Packages** are grouped by the nearest `package.json` at or above each file, so a
monorepo gets coverage regenerated and read per package.

## Development

```bash
npm run build      # tsc -> dist/
npm test           # builds, then runs the suite with node:test
npm run coverage   # c8 -> coverage/coverage-final.json
npm run crap       # crapyjs analyzing itself
```

crapyjs is gated on its own metric: `npm run crap` must exit `0`.

## Differences from crap4java

The metric, report layout, sorting, threshold and exit codes are identical. What changes
is everything language specific, plus three deliberate improvements:

| | crap4java | crapyjs |
| --- | --- | --- |
| Sources | `.java` via the javac tree API | `.js`/`.ts`/`.jsx`/`.tsx` via Babel |
| Coverage | JaCoCo XML, `INSTRUCTION` counters | istanbul `coverage-final.json`, statements |
| Coverage command | `mvn ... jacoco:report` | `c8 ... npm test` |
| Grouping | Maven module (`pom.xml`) | nearest `package.json` |
| Threshold | fixed at 8 | `--threshold` |
| Coverage source | fixed | `--coverage-command`, `--coverage-file`, `--no-coverage` |
| `switch` | every `case` including `default` | only a `case` with a test |

## License

MIT
