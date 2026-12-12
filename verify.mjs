// Independent verification for dsh-subagent-card-model.
// Reads the saved bundle from disk, executes its factory, and checks structure
// plus rendered output with React hook stubs. No reliance on build-time output.
import fs from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'))
const clientSrc = fs.readFileSync(path.join(here, 'lib', 'client', 'index.js'), 'utf8')
const hostSrc = fs.readFileSync(path.join(here, 'lib', 'index.js'), 'utf8')
const pkg = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8'))

let pass = 0, fail = 0
function check(cond, label) {
  if (cond) { pass++; console.log('PASS', label) }
  else { fail++; console.log('FAIL', label) }
}

// ---------- Static checks ----------
check(clientSrc.includes('id: "dsh-subagent-card-model"'), 'client module id correct')
check(pkg.name === 'dsh-subagent-card-model', 'package name matches')
check(pkg.dsh?.client?.platform === 'web', 'client platform is web')
// The client half requires only react from the browser module table (supplied
// by the immediately-loaded dsh-client-ui-react row), so the manifest needs no
// module-order inject list; slot timing is deferred by ctx.slots.inject.
check(pkg.dsh?.client?.inject === undefined, 'no dsh.client.inject list (react arrives via immediately row, slots defer via ctx.slots.inject)')
// The host half imports nothing and the client half resolves via module table,
// so peerDependencies would only produce install-time warnings.
check(pkg.peerDependencies === undefined && pkg.peerDependenciesMeta === undefined, 'no peerDependencies (nothing is imported from node_modules)')

// exports are REQUIRED by DSH's loader. A missing ./client export makes DSH fail to start.
check(typeof pkg.exports === 'object' && pkg.exports !== null, 'package has exports field')
check(pkg.exports?.['.'] === './lib/index.js', 'exports "." points to host entry')
check(pkg.exports?.['./client'] === './lib/client/index.js', 'exports "./client" points to client entry')
for (const key of ['.', './client']) {
  const rel = pkg.exports?.[key]
  const abs = rel ? path.join(here, rel) : ''
  check(rel && fs.existsSync(abs), `exports "${key}" target exists on disk (${rel})`)
}
// files list must include both entry files so they land in the tarball.
check((pkg.files || []).includes('lib/index.js') && (pkg.files || []).includes('lib/client/index.js'),
  'files list includes both host and client entries')

const requires = [...clientSrc.matchAll(/require\("([^"]+)"\)/g)].map(m => m[1]).sort()
const allowed = ['react', 'react/jsx-runtime']
check(requires.every(r => allowed.includes(r)), `require set safe: ${JSON.stringify(requires)}`)

// No model switching / network / resume side effects anywhere in the plugin.
const stripped = clientSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
const forbidden = ['fetch(', 'selectModel', 'agent.model.select', '.select(', 'resolveAgent', 'resume(', 'XMLHttpRequest']
const found = forbidden.filter(f => stripped.includes(f))
check(found.length === 0, `no switching/network/resume calls${found.length ? ' — found ' + found.join(', ') : ''}`)
check(!hostSrc.includes('webServer') && hostSrc.includes('apply'), 'host half is pure (no HTTP routes)')

// Both official details slots are registered, keyed correctly.
check(clientSrc.includes('"conversation.session.panel.activity.item.details"'), 'uses official details slot')
check(/key:\s*"subagents"/.test(clientSrc), 'registers subagents key')
check(/key:\s*"shared-tasks"/.test(clientSrc), 'registers shared-tasks key')
// Appended as body: no shadow/priority tricks, official lines stay untouched.
check(!/priority\s*:/.test(clientSrc), 'no priority override (append-only, not shadow)')

// ---------- Execute factory & capture slot registrations ----------
let loaded = null
// Expand function components so text assertions can walk the tree (real React does this).
const jsx = (type, props) => {
  if (typeof type === 'function') return type(props || {})
  const p = props || {}
  // Attach a fake DOM element to refs so layout effects can measure.
  if (p.ref && typeof p.ref === 'object') {
    p.ref.current = {
      clientWidth: boxWidth,
      getBoundingClientRect: () => ({ width: measure7(typeof p.children === 'string' ? p.children : '') }),
    }
  }
  return { type, props: p }
}
const fetchCalls = []
// Fake text measurement for layout tests: every character is 7px wide.
let boxWidth = 320
const measure7 = (s) => s.length * 7
const sb = {
  window: { __ModuleLoader__: { load: (e) => { loaded = e; } } },
  fetch: async (...a) => { fetchCalls.push(a); throw new Error('unexpected fetch') },
  document: {
    createElement: () => ({
      style: { cssText: '' },
      textContent: '',
      getBoundingClientRect() { return { width: measure7(this.textContent) } },
    }),
    body: {
      appendChild: () => {},
      removeChild: () => {},
    },
  },
  getComputedStyle: () => ({
    font: '12px test', fontSize: '12px', fontFamily: 'test', fontWeight: '400',
    fontStyle: 'normal', letterSpacing: 'normal', columnGap: '6px', gap: '6px',
  }),
}
vm.createContext(sb)
vm.runInContext(clientSrc, sb, { filename: 'client.js' })
check(loaded && typeof loaded.factory === 'function', 'factory loaded')

const req = (n) => {
  if (n === 'react') return react
  if (n === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'F' }
  throw new Error('unexpected require ' + n)
}

let react
const setters = [] // (value) => void, per hook index, for the current render
const layoutEffects = []
let hookIdx = 0
let hookStore = []
react = {
  useState: (init) => {
    const i = hookIdx++
    if (!(i in hookStore)) hookStore[i] = typeof init === 'function' ? init() : init
    const set = (v) => { hookStore[i] = typeof v === 'function' ? v(hookStore[i]) : v }
    setters[i] = set
    return [hookStore[i], set]
  },
  useRef: (init) => {
    const i = hookIdx++
    if (!(i in hookStore)) hookStore[i] = { current: init }
    return hookStore[i]
  },
  useLayoutEffect: (fn, deps) => {
    const i = hookIdx++
    const prev = hookStore[i]
    const changed = !prev || !deps || deps.some((d, j) => d !== prev.deps[j])
    hookStore[i] = { deps }
    if (changed) layoutEffects.push(fn)
  },
  createElement: jsx,
  Fragment: 'F',
}

const registrations = []
const mod = loaded.factory(req)
// cordis refuses ctx.slots unless the plugin itself declares inject (the manifest's
// dsh.client.inject only orders module arrival, it is not a service declaration).
check(Array.isArray(mod.inject) && mod.inject.includes('slots'), 'client declares inject: ["slots"] (cordis service gate)')
mod.apply({
  slots: {
    inject: (name, fn) => fn(),
    register: (opts, comp) => { registrations.push({ opts, comp }); return () => {} },
  },
})
check(registrations.length === 2, `two slot registrations (got ${registrations.length})`)
const subReg = registrations.find(r => r.opts.key === 'subagents')
const teamReg = registrations.find(r => r.opts.key === 'shared-tasks')
check(!!subReg && typeof subReg.comp === 'function', 'subagents component registered')
check(!!teamReg && typeof teamReg.comp === 'function', 'shared-tasks component registered')
check(fetchCalls.length === 0, 'apply performs no fetch')

// ---------- Render helpers ----------
function flatten(n, acc = []) {
  if (n == null) return acc
  if (Array.isArray(n)) { n.forEach(x => flatten(x, acc)); return acc }
  if (typeof n !== 'object') return acc
  acc.push(n)
  const ch = n.props?.children
  if (ch !== undefined) flatten(ch, acc)
  return acc
}
function textsOf(node) {
  return flatten(node).map(n => n.props?.children).filter(c => typeof c === 'string')
}
function renderWith(comp, props) {
  hookStore = []; hookIdx = 0; setters.length = 0; layoutEffects.length = 0
  let out = comp(props)
  // Flush layout effects and re-render while state keeps changing (React-like).
  for (let pass = 0; pass < 5 && layoutEffects.length > 0; pass++) {
    const effects = layoutEffects.splice(0)
    for (const fn of effects) fn()
    hookIdx = 0
    out = comp(props)
  }
  return out
}

const ROUTE_A = { lastUsed: { provider: 'magpie', model: 'beam-contributor', reasoningEffort: 'high' } }
const sessionState = {
  byId: {
    child1: { projectionValues: { modelSelection: ROUTE_A } },
    parent1: { projectionValues: { modelSelection: { lastUsed: { provider: 'openai', model: 'gpt-x' } } } },
  },
}
const useSessions = (sel) => sel(sessionState)

// ---------- Subagent card ----------
let out = renderWith(subReg.comp, { itemId: 'child1', useSessions })
let txt = textsOf(out)
check(out !== null, 'subagent: renders a line when model exists')
check(txt.some(t => t.includes('模型：')), 'subagent: has the short model label')
check(!txt.some(t => t.includes('最近一次')), 'subagent: no redundant last-used wording')
check(txt.some(t => t.includes('magpie/beam-contributor')), 'subagent: shows provider/model')
check(txt.some(t => t.includes('high')), 'subagent: shows reasoning effort with no spaces around dot')
check(txt.some(t => t.includes('magpie/beam-contributor·high')), 'subagent: compact dot format (model·effort)')

out = renderWith(subReg.comp, { itemId: 'unknown', useSessions })
check(out === null, 'subagent: renders nothing when session has no model')

// no-effort model still renders the base route
const noEffortState = { byId: { child1: { projectionValues: { modelSelection: { lastUsed: { provider: 'openai', model: 'gpt-x' } } } } } }
out = renderWith(subReg.comp, { itemId: 'child1', useSessions: (s) => s(noEffortState) })
txt = textsOf(out)
check(txt.some(t => t.includes('openai/gpt-x')), 'subagent: shows model without effort')
check(!txt.some(t => t.endsWith('·')), 'subagent: no trailing dot when effort absent')

// ---------- Shared-task card ----------
const team = {
  enabled: true,
  tasks: [
    { id: 'task-1', status: 'in_progress', ownerId: 'child1', ownerName: 'lead' },
    { id: 'task-2', status: 'completed', ownerId: 'parent1' },
    { id: 'task-3', status: 'pending' }, // unowned
    { id: 'task-4', status: 'deleted', ownerId: 'child1' },
  ],
}
const useProjection = (name) => name === 'agentTeam' ? team : undefined

out = renderWith(teamReg.comp, { itemId: 'task-1', useProjection, useSessions })
txt = textsOf(out)
check(out !== null, 'shared-task: renders when task owner has a model')
check(txt.some(t => t.includes('magpie/beam-contributor')), 'shared-task: uses owner session model (child)')

out = renderWith(teamReg.comp, { itemId: 'task-2', useProjection, useSessions })
txt = textsOf(out)
check(txt.some(t => t.includes('openai/gpt-x')), 'shared-task: works when owner is the parent session')

out = renderWith(teamReg.comp, { itemId: 'task-3', useProjection, useSessions })
check(out === null, 'shared-task: renders nothing for unowned task')

out = renderWith(teamReg.comp, { itemId: 'task-4', useProjection, useSessions })
check(out === null, 'shared-task: ignores deleted task')

out = renderWith(teamReg.comp, { itemId: 'missing', useProjection, useSessions })
check(out === null, 'shared-task: renders nothing for unknown task id')

out = renderWith(teamReg.comp, { itemId: 'task-1', useProjection: () => undefined, useSessions })
check(out === null, 'shared-task: renders nothing when team projection absent')

// Card line is the body: style keeps it compact and single-line with ellipsis.
const styledOut = renderWith(subReg.comp, { itemId: 'child1', useSessions })
const line = flatten(styledOut).find(n => n.props?.['data-subagent-card-model'] !== undefined)
check(!!line, 'model row carries data marker for styling')
check(line && typeof line.props.title === 'string' && line.props.title.includes('magpie/beam-contributor·high'), 'model row title shows the full route')
check(flatten(styledOut).some(n => n.props?.style?.textOverflow === 'ellipsis'), 'value span keeps ellipsis fallback')
// Visual alignment with the official .line description row (PanelDetails.module.css).
check(line && line.props.style.lineHeight === '16px' && line.props.style.fontSize === '12px', 'row type matches official .line (12px/16px)')
check(line && line.props.style.color === 'var(--dsw-alias-label-secondary)', 'row ink matches official secondary label')
check(line && line.props.style.marginTop === undefined, 'row spacing follows the official 8px card gap (no extra margin)')
check(flatten(styledOut).some(n => n.props?.style?.flex === 'none' && n.props?.style?.opacity === undefined), 'label uses uniform secondary ink (no opacity mute)')

// ---------- Long-route layout: chooseLines ----------
const LONG = 'magpie-responses/xingchi/gpt-6.1-sol·high'
check(mod.chooseLines(LONG, 400, measure7) === null, 'layout: fits on one line when wide enough')
check(mod.chooseLines('magpie-responses/gpt-6.1-sol·high', 100, measure7) === null, 'layout: no slash to wrap at keeps single line')
check(mod.chooseLines('magpie-responses/averyveryverylongmodelname·high', 100, measure7) === null, 'layout: tail too long keeps single-line ellipsis')
const two = mod.chooseLines(LONG, 200, measure7)
check(two && two.first === 'magpie-responses/xingchi' && two.second === 'gpt-6.1-sol·high', 'layout: wraps after last slash, tail whole')
const moved = mod.chooseLines('very-long-provider-name/xingchi/gpt-6.1-sol·high', 200, measure7)
check(moved && moved.first === 'very-long-provider-name' && moved.second === 'xingchi/gpt-6.1-sol·high', 'layout: moves one segment down when first line would clip and longer tail fits')
const kept = mod.chooseLines('very-long-provider-name/xingchi/gpt-6.1-sol·high', 140, measure7)
check(kept && kept.first === 'very-long-provider-name/xingchi' && kept.second === 'gpt-6.1-sol·high', 'layout: keeps last-slash split when longer tail would clip')

// ---------- Long-route layout: rendered two-line card ----------
const longState = { byId: { child1: { projectionValues: { modelSelection: { lastUsed: { provider: 'magpie-responses/xingchi', model: 'gpt-6.1-sol', reasoningEffort: 'high' } } } } } }
boxWidth = 200
const longOut = renderWith(subReg.comp, { itemId: 'child1', useSessions: (s) => s(longState) })
const longTexts = textsOf(longOut)
check(longTexts.includes('magpie-responses/xingchi') && longTexts.includes('gpt-6.1-sol·high'), 'render: long route splits into prefix line + whole model tail line')
boxWidth = 320
const wideOut = renderWith(subReg.comp, { itemId: 'child1', useSessions: (s) => s(longState) })
check(textsOf(wideOut).includes(LONG), 'render: wide card keeps the route on one line')

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
