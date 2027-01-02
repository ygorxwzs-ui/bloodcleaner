import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const client = process.argv[2]
const dir = dirname(fileURLToPath(import.meta.url)).replaceAll('\\', '/')
const node = process.execPath.replaceAll('\\', '/')
if (client === 'opencode') {
  console.log(JSON.stringify({ plugins: [dir] }, null, 2))
} else if (['claude', 'gemini', 'codex'].includes(client)) {
  // Hook hosts execute strings in a shell. Don't interpolate shell metacharacters.
  if (!/^[\p{L}\p{N} _.:/()\-]+$/u.test(dir + node)) {
    throw new Error('Use a simple local checkout and Node path for shell hooks.')
  }
  const hook = phase => [{
    hooks: [{
      type: 'command',
      command: `"${node}" "${dir}/alerts.mjs" ${phase} ${client}`,
    }]
  }]
  console.log(JSON.stringify({ hooks: {
    SessionStart: hook('start'),
    [client === 'gemini' ? 'AfterAgent' : 'Stop']: hook('finish')
  } }, null, 2))
} else {
  console.error('Usage: node integrations/config.mjs opencode|claude|codex|gemini')
  process.exitCode = 1
}
