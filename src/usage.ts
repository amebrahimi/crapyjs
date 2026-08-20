/** The help text, also printed when the command line cannot be parsed. */
export function usage (): string {
  return [
    'Usage:',
    '  crapyjs                      Analyze all source files under src/',
    '  crapyjs --changed            Analyze changed source files under src/',
    '  crapyjs <path...>            Analyze files, or for directory args <dir>/src/**',
    '  crapyjs --help               Print this help message',
    '',
    'Options:',
    '  --threshold <score>          Fail above this CRAP score (default 8)',
    '  --no-coverage                Reuse the existing coverage report',
    '  --coverage-command <cmd>     Command that regenerates coverage',
    '  --coverage-file <path>       Coverage report, relative to each package root',
    '                               (default coverage/coverage-final.json)',
    '',
    'Exit codes:',
    '  0  success, threshold respected',
    '  1  invalid usage',
    '  2  CRAP threshold exceeded',
    ''
  ].join('\n')
}
