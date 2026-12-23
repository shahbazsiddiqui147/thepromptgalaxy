// Preloaded into every Payload CLI command (see package.json).
//
// The CLI loads the TypeScript config through tsx's loader thread. While that import is pending,
// nothing else may be holding the event loop open, and Node then exits with code 0 having done
// nothing: no types generated, or no migration run, and no error.
//
// This timer holds the loop open. The CLI calls process.exit() itself when it finishes.
import { isMainThread } from 'node:worker_threads'

const minutes = 10

if (isMainThread) {
  setTimeout(() => {
    console.error(`Payload CLI did not finish within ${minutes} minutes`)
    process.exit(1)
  }, minutes * 60_000)
}
