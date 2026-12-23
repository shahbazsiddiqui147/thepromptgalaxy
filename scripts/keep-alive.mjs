// Preloaded into every Payload CLI command (see package.json).
//
// The CLI loads the TypeScript config through tsx's loader thread, and on the server that load
// sometimes never finishes. Without this timer Node then exits with code 0 having done nothing: no
// migration run, and no error. With it, the command waits and then fails loudly.
//
// This does not stop the load from hanging; it only makes a hang visible. The CLI calls
// process.exit() itself when it finishes.
import { isMainThread } from 'node:worker_threads'

const minutes = 10

if (isMainThread) {
  setTimeout(() => {
    console.error(`Payload CLI did not finish within ${minutes} minutes`)
    process.exit(1)
  }, minutes * 60_000)
}
