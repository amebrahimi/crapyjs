/** Raised when the command line cannot be understood. Maps to exit code 1. */
export class UsageError extends Error {
  constructor (message: string) {
    super(message)
    this.name = 'UsageError'
  }
}
