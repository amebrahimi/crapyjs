import { spawn } from 'node:child_process'

/** Runs one command and resolves with its exit code. */
export interface CommandExecutor {
  run (command: readonly string[], cwd: string): Promise<number>
}

/**
 * Runs commands as child processes, inheriting this process's stdio so that
 * test and coverage output reaches the user unchanged.
 */
export const processCommandExecutor: CommandExecutor = {
  run (command: readonly string[], cwd: string): Promise<number> {
    const [executable, ...args] = command
    if (executable === undefined) {
      return Promise.reject(new Error('No command to run'))
    }
    return new Promise((resolve, reject) => {
      const child = spawn(executable, args, { cwd, stdio: 'inherit', shell: false })
      child.on('error', (error: Error) => reject(new Error(`Unable to run ${command.join(' ')}: ${error.message}`)))
      child.on('close', (code, signal) => {
        if (code === null) {
          reject(new Error(`${command.join(' ')} was terminated by signal ${signal}`))
          return
        }
        resolve(code)
      })
    })
  }
}
