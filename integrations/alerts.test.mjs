import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../dist/bloodcleaner.exe', import.meta.url))
const hook = fileURLToPath(new URL('alerts.mjs', import.meta.url))

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'bc alerts '))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const cwd = join(home, 'my project')
  mkdirSync(cwd)
  const env = { ...process.env, BLOODCLEANER_HOME: home, BLOODCLEANER_COLOR: '' }
  const options = { env, cwd, encoding: 'utf8' }
  const invoke = (phase, id = 'one') => JSON.parse(execFileSync(process.execPath, [hook, phase], {
    ...options, input: JSON.stringify({ cwd, session_id: id, prompt: 'private text' })
  }))
  return { home, cwd, options, invoke }
}

test('startup and flags without a command never trigger cleanup', t => {
  const { home, options } = fixture(t)
  const file = join(home, 'keep.tmp')
  writeFileSync(file, 'safe')
  const help = execFileSync(cli, ['help'], options)
  assert.match(help, /bloodcleaner scan/)
  assert.equal(execFileSync(cli, [], options), help)
  for (const args of [['--home', home], ['--quiet'], ['-p', '0'], ['--purge', '10']]) {
    const result = spawnSync(cli, args, options)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /command/i)
  }
  assert.match(execFileSync(cli, ['scan', '--home', home], options), /keep\.tmp/)
  assert.equal(readFileSync(file, 'utf8'), 'safe')
  assert.deepEqual(readdirSync(home).sort(), ['keep.tmp', 'my project'])
})

test('alert settings are isolated from cleanup and scheduling', t => {
  const { home, options } = fixture(t)
  const settings = (...args) => spawnSync(cli, ['alerts', ...args], options)
  writeFileSync(join(home, 'keep.tmp'), 'safe')
  assert.match(settings().stdout, /every 24h/)
  assert.equal(settings('--hours', '12').status, 0)
  for (const n of ['0', '-1', 'abc', '1.5', '8761']) {
    assert.notEqual(settings('--hours', n).status, 0)
  }
  assert.match(settings().stdout, /every 12h/)
  assert.equal(readFileSync(join(home, 'keep.tmp'), 'utf8'), 'safe')
})

function mcp(options, ...args) {
  const messages = [
    { id: 1, method: 'initialize', params: {
      protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'alerts-test', version: '1' }
    } },
    { method: 'notifications/initialized' },
    ...args.map((values, i) => ({ id: i + 2, method: 'tools/call', params: { name: 'alerts', arguments: values } }))
  ]
  const input = messages.map(message => JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n').join('')
  return execFileSync(join(cli, '..', 'bloodcleaner-mcp.exe'), [], { ...options, input, timeout: 5000 })
    .trim().split('\n').slice(1).map(line => JSON.parse(line).result)
}

test('MCP and CLI share an interval and a due date across sessions', t => {
  const { options, home, invoke } = fixture(t)
  assert.deepEqual(invoke('finish'), {})
  const state = join(home, '.bloodcleaner', 'alerts', 'computer.json')
  const cache = JSON.parse(readFileSync(state))
  cache.time -= 13 * 3600000
  writeFileSync(state, JSON.stringify(cache))
  writeFileSync(join(home, 'private.tmp'), 'keep')
  assert.deepEqual(invoke('finish', 'second'), {})
  assert.equal(JSON.parse(readFileSync(state)).time, cache.time)
  const [before, after, invalid, unknown, check] = mcp(options, {}, { hours: 12 }, { hours: 0 }, { purge: 1 }, {})
  assert.match(before.content[0].text, /every 24h/)
  assert.match(after.content[0].text, /every 12h/)
  assert.equal(invalid.isError, true)
  assert.equal(unknown.isError, true)
  assert.match(check.content[0].text, /every 12h/)
  assert.match(invoke('finish', 'third').systemMessage, /1 computer/)
  assert.ok(JSON.parse(readFileSync(state)).time > cache.time)
  assert.deepEqual(invoke('finish', 'fourth'), {})
})

test('whitelist applies across scopes; hook payload and paths are never persisted', t => {
  const { cwd, home, options, invoke } = fixture(t)
  mkdirSync(join(home, '.bloodcleaner'))
  writeFileSync(join(home, '.bloodcleaner', 'whitelist.txt'), 'my project/private.tmp\n')
  invoke('start')
  writeFileSync(join(cwd, 'private.tmp'), 'keep')
  assert.deepEqual(invoke('finish'), {})
  writeFileSync(join(cwd, 'other.tmp'), 'keep')
  options.env.BLOODCLEANER_COLOR = 'always'
  delete options.env.NO_COLOR
  assert.match(invoke('finish').systemMessage, /\x1b\[38;2;255;38;56m/)
  options.env.NO_COLOR = '1'
  writeFileSync(join(cwd, 'third.tmp'), 'keep')
  assert.doesNotMatch(invoke('finish').systemMessage, /\x1b/)
  const dir = join(home, '.bloodcleaner', 'alerts')
  for (const name of readdirSync(dir)) {
    assert.doesNotMatch(name + readFileSync(join(dir, name), 'utf8'), /private|\.tmp|my project|prompt|third/)
  }
})

test('client configs use the correct completion event and a local absolute path', () => {
  const generator = fileURLToPath(new URL('config.mjs', import.meta.url))
  for (const client of ['opencode', 'claude', 'codex', 'gemini']) {
    const config = JSON.parse(execFileSync(process.execPath, [generator, client]))
    if (client === 'opencode') {
      assert.equal(config.plugins[0], join(hook, '..').replaceAll('\\', '/'))
      continue
    }
    const finish = client === 'gemini' ? 'AfterAgent' : 'Stop'
    assert.ok(config.hooks.SessionStart[0].hooks[0].command.endsWith(` start ${client}`))
    assert.ok(config.hooks[finish][0].hooks[0].command.endsWith(` finish ${client}`))
  }
})

test('scan once per scope, de-duplicate, respect Git and suppress repeats', t => {
  const { home, cwd, options, invoke } = fixture(t)
  execFileSync('git', ['init', '-q'], options)
  writeFileSync(join(cwd, 'tracked.tmp'), 'keep')
  execFileSync('git', ['add', '-f', 'tracked.tmp'], options)
  writeFileSync(join(cwd, 'old.tmp'), 'keep')
  writeFileSync(join(home, 'private.tmp'), 'keep')
  assert.deepEqual(invoke('start'), {})
  writeFileSync(join(cwd, 'codex-debug.log'), 'keep')
  const notice = invoke('finish').systemMessage
  assert.match(notice, /3 leftovers/)
  assert.match(notice, /1 session .* 1 project .* 1 computer/)
  assert.doesNotMatch(notice, /private|\.tmp|my project|\.log|\x1b/)
  assert.deepEqual(invoke('finish'), {})
  writeFileSync(join(home, 'later.tmp'), 'keep')
  assert.deepEqual(invoke('start', 'two'), {})
  assert.deepEqual(invoke('finish', 'two'), {})
  writeFileSync(join(cwd, 'new.tmp'), 'keep')
  assert.match(invoke('finish', 'two').systemMessage, /1 session .* 0 project/)
  for (const f of ['old.tmp', 'tracked.tmp', 'new.tmp', 'codex-debug.log']) {
    assert.equal(readFileSync(join(cwd, f), 'utf8'), 'keep')
  }
})
