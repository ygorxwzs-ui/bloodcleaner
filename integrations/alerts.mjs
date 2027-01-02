import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, realpath, rename, rmdir, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execute = promisify(execFile)
const bin = fileURLToPath(new URL('../dist/bloodcleaner.exe', import.meta.url))
const hash = value => createHash('sha256').update(value).digest('hex')
const key = path => resolve(path).toLowerCase()
const inside = (root, path) => path === root || path.startsWith(root + sep)
const hour = 3600000

async function blood(...args) {
  // Never resolve an executable in the conversation's working directory.
  const { stdout } = await execute(bin, args, {
    cwd: dirname(bin), timeout: 12000, windowsHide: true, maxBuffer: 32 * 1024 * 1024
  })
  return stdout.trimEnd()
}

export async function settings(input = '') {
  const value = input.trim()
  if (!value) return blood('alerts')
  if (!/^[1-9]\d{0,3}$/.test(value) || Number(value) > 8760) {
    throw new Error('Use /bloodcleaner or /bloodcleaner <hours> (1–8760).')
  }
  return blood('alerts', '--hours', value)
}

async function read(path, fallback) {
  try {
    return await readFile(path, 'utf8')
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
    return fallback
  }
}

async function save(path, data) {
  const temp = `${path}.${randomUUID()}`
  await writeFile(temp, JSON.stringify(data), { flag: 'wx', mode: 0o600 })
  await rename(temp, path)
}

async function scan(root) {
  const [header, ...rows] = (await blood('scan', '--home', root, '--limit', '60000')).split(/\r?\n/)
  const count = header.match(/ candidates=(\d+) skipped_tracked=\d+ visited=\d+ truncated=(true|false)$/)
  if (!count || rows.length !== Number(count[1])) throw new Error('Incomplete scan')
  const paths = rows.map(row => {
    const path = row.match(/^  \[[^\]]+\] (?:file|dir) \d+b (.+)$/)?.[1]
    if (!path || !inside(key(root), key(path))) throw new Error('Invalid scan result')
    return resolve(path)
  })
  return { paths, partial: count[2] === 'true' }
}

async function projectScan(home, project) {
  const result = await scan(project)
  // A separate project scan must still honor exclusions relative to the home.
  const lines = await read(join(home, '.bloodcleaner', 'whitelist.txt'), '')
  const exclusions = lines.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'))
  if (exclusions.length) {
    result.paths = result.paths.filter(path => {
      const rel = relative(home, path).toLowerCase()
      const group = rel.includes(sep) ? rel.split(sep)[0] : 'home'
      return !exclusions.some(s => s.toLowerCase() === group || inside(key(resolve(home, s)), key(path)))
    })
  }
  return result
}

export function notice(session, project, computer, partial, color = false, client = 'cli') {
  const total = session + project + computer
  const command = client === 'codex' ? '$bloodcleaner' : '/bloodcleaner'
  const drop = ['   ▄   ', '  ▟█▙  ', ' ▟███▙ ', '▐█▐███▌', ' ▀███▀ ']
  const lines = [
    'BloodCleaner',
    `Tracked down ${total} leftover${total === 1 ? '' : 's'}${partial ? ' (partial scan)' : ''}`,
    `${session} session · ${project} project · ${computer} computer`,
    client === 'opencode' ? '/bloodcleaner review · preview files' : 'Review locally before deleting',
    `${command} · settings  /  Ignore to dismiss`
  ]
  return lines.map((text, i) => {
    const mark = color ? `\x1b[38;2;255;38;56m${drop[i]}\x1b[0m` : drop[i]
    return `${mark}  ${text}`
  }).join('\n')
}

async function roots(cwd) {
  const base = process.env.BLOODCLEANER_HOME || process.env.USERPROFILE || process.env.HOME
  if (!base || !isAbsolute(base) || !isAbsolute(cwd)) throw new Error('Missing roots')
  const [home, project] = await Promise.all([realpath(base), realpath(cwd)])
  if ([home, project].some(path => path === parse(path).root || path.startsWith('\\\\'))) {
    throw new Error('Expected local directories')
  }
  return { home, project, dir: join(home, '.bloodcleaner', 'alerts') }
}

export async function review(cwd) {
  const { home, project } = await roots(cwd)
  const same = key(home) === key(project)
  const local = same ? { paths: [] } : await projectScan(home, project)
  const all = await scan(home)
  const outside = all.paths.filter(path => same || !inside(key(project), key(path)))
  const results = [...local.paths, ...outside].join('\n') || 'No candidates found.'
  return (local.partial || all.partial ? 'Partial scan\n' : '') + results
}

const fingerprint = path => hash(key(path))

async function expireSessions(dir) {
  for (const name of await readdir(dir)) {
    if (!/^start-[a-f0-9]{64}\.json$/.test(name)) continue
    const path = join(dir, name)
    if (Date.now() - (await stat(path)).mtimeMs > 30 * 24 * hour) await unlink(path)
  }
}

// Only path fingerprints survive a turn. Hook payloads and filenames stay out of chat.
export async function event(phase, { cwd, session_id: id }, client = 'cli') {
  if (typeof id !== 'string' || !id || typeof cwd !== 'string') return {}
  const { home, project, dir } = await roots(cwd)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const projectID = hash(key(project))
  const baseline = join(dir, `start-${hash(JSON.stringify([client, id, projectID]))}.json`)
  const same = key(home) === key(project)
  if (phase === 'start') {
    if (!same && !await read(baseline, '')) {
      const first = await projectScan(home, project)
      if (!first.partial) await save(baseline, first.paths.map(fingerprint))
    }
    return {}
  }
  if (phase !== 'finish') return {}

  const local = same ? { paths: [], partial: false } : await projectScan(home, project)
  const initial = JSON.parse(await read(baseline, 'null'))
  const start = new Set(initial)
  const hours = Number((await settings()).match(/every (\d+)h/)?.[1])
  if (!hours) throw new Error('Cannot read scan interval')
  const lock = join(dir, 'updating')
  try {
    await mkdir(lock)
  } catch (err) {
    if (err.code !== 'EEXIST') throw err
    if (Date.now() - (await stat(lock)).mtimeMs > 60000) {
      await rmdir(lock)
    }
    return {}
  }
  try {
    const cache = join(dir, 'computer.json')
    const file = join(dir, `project-${projectID}.json`)
    const last = JSON.parse(await read(cache, '{"time":0,"seen":[]}'))
    const previous = JSON.parse(await read(file, 'null'))
    const known = new Set(previous ?? last.seen)
    const current = local.paths.map(fingerprint)
    const fresh = current.filter(item => !known.has(item))
    const session = initial ? fresh.filter(item => !start.has(item)).length : 0
    let computer = 0
    let partial = local.partial
    if (Date.now() - last.time >= hours * hour) {
      try {
        const all = await scan(home)
        const homeSeen = new Set(last.seen)
        const outside = all.paths.filter(path => same || !inside(key(project), key(path)))
        computer = outside.filter(path => !homeSeen.has(fingerprint(path))).length
        partial ||= all.partial
        await save(cache, { time: Date.now(), seen: all.paths.map(fingerprint) })
        await expireSessions(dir).catch(() => {})
      } catch {
        // Retry at the next opportunity; a failed home scan must not suppress project notices.
        partial = true
      }
    }
    if (!same) await save(file, local.partial ? [...new Set([...known, ...fresh])] : current)
    if (!fresh.length && !computer) return {}
    const color = process.env.BLOODCLEANER_COLOR === 'always' && !process.env.NO_COLOR
    return { systemMessage: notice(session, fresh.length - session, computer, partial, color, client) }
  } finally {
    await rmdir(lock)
  }
}

async function main() {
  const [, , action, client] = process.argv
  if (action === 'review') return console.log(await review(process.cwd()))
  if (action === 'settings') return console.log(await settings(client))
  if (action === 'preview') {
    const color = (process.stdout.isTTY || process.env.BLOODCLEANER_COLOR === 'always') &&
      !process.env.NO_COLOR && process.env.TERM !== 'dumb'
    return console.log(notice(3, 8, 12, false, color))
  }
  if (!['start', 'finish'].includes(action)) throw new Error('Expected settings, review, preview, start or finish')
  let input = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) input += chunk
  console.log(JSON.stringify(await event(action, JSON.parse(input), client)))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => {
    if (['start', 'finish'].includes(process.argv[2])) console.log('{}')
    else {
      console.error('BloodCleaner: check the CLI build, scan roots and interval (1–8760 hours).')
      process.exitCode = 1
    }
  })
}
