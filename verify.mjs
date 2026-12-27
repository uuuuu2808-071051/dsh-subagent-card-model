// Independent verification for dsh-subagent-card-model v0.3.0.
// Reads the saved bundle from disk, executes its factory, and checks structure
// plus rendered output with React hook stubs. No reliance on build-time output.
// v0.2.3 focus: pinning stays without hints, the non-current
// hover is dimmed, the card carries a status band (已完成 · 可继续 · N分钟前 from
// subagentTiming.lastTurnEndedAt), three svg icons, and the model label is split
// from its value. CardStatus ticks with setInterval/clearInterval, so the
// harness below runs side-effect-free simulated timers.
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
check(pkg.version === '0.3.6', 'version is 0.3.6')
// pnpm rejects a two-part version ("0.36") with ERR_PNPM_BAD_PACKAGE_JSON,
// which blocks every later install of this plugin. The release number is
// 0.3.6 (the 0.3.x line), and the strict semver shape below keeps it that
// way: MAJOR.MINOR.PATCH with numeric parts and optional prerelease.
check(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(pkg.version ?? ''), `version "${pkg.version}" is strict semver (pnpm-parseable)`)
check(pkg.engines?.dsh === '^0.4.0-rc.1', 'engines.dsh accepts DSH 0.4.0-rc.1')
check(pkg.files?.includes('verify.mjs'), 'packed files include auditable verification source')
check(pkg.dsh?.client?.platform === 'web', 'client platform is web')
check(pkg.dsh?.client?.inject === undefined, 'no dsh.client.inject list')
check(pkg.peerDependencies === undefined && pkg.peerDependenciesMeta === undefined, 'no peerDependencies')
check(typeof pkg.exports === 'object' && pkg.exports !== null, 'package has exports field')
check(pkg.exports?.['.'] === './lib/index.js', 'exports "." points to host entry')
check(pkg.exports?.['./client'] === './lib/client/index.js', 'exports "./client" points to client entry')
for (const key of ['.', './client']) {
  const rel = pkg.exports?.[key]
  const abs = rel ? path.join(here, rel) : ''
  check(rel && fs.existsSync(abs), `exports "${key}" target exists on disk (${rel})`)
}
check((pkg.files || []).includes('lib/index.js') && (pkg.files || []).includes('lib/client/index.js'), 'files list includes both host and client entries')
const requires = [...clientSrc.matchAll(/require\("([^"]+)"\)/g)].map(m => m[1]).sort()
const allowed = ['react', 'react/jsx-runtime']
check(requires.every(r => allowed.includes(r)), `require set safe: ${JSON.stringify(requires)}`)
const stripped = clientSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
const forbidden = ['fetch(', 'selectModel', 'agent.model.select', '.select(', 'resolveAgent', 'resume(', 'XMLHttpRequest', 'dsh-client-ui-primitives']
const found = forbidden.filter(f => stripped.includes(f))
check(found.length === 0, `no switching/network/primitives calls${found.length ? ' — found ' + found.join(', ') : ''}`)
check(!hostSrc.includes('webServer') && hostSrc.includes('apply'), 'host half is pure (no HTTP routes)')
check(stripped.includes('"subagents"') && stripped.includes('"shared-tasks"'), 'v1 keyed details slots kept')
check(stripped.includes('"conversation.session.panel.section"'), 'v2 registers panel sections')
check(stripped.includes('"dsh-scm-siblings"') && stripped.includes('"dsh-scm-team"'), 'v2 section ids do not shadow official activities')
check(/label:\s*"子智能体"/.test(clientSrc) && /label:\s*"共享任务"/.test(clientSrc), 'sections carry required labels')
check(clientSrc.includes('exports.inject = ["slots"]'), 'exports.inject stays ["slots"] (services scoped via ctx.inject)')
check(clientSrc.includes('ctx.inject(["sessions", "uiWorkspace"]'), 'services acquired via scoped ctx.inject')
check(!/priority\s*:/.test(clientSrc), 'no priority override (append-only, not shadow)')
check(stripped.includes('position-area:inline-start span-block-end') && !stripped.includes('flip-inline') && stripped.includes('--dsh-scm-above,--dsh-scm-held'), 'left first without flipping right')
// Only the hints are removed.
check(!stripped.includes('固定'), 'v0.2.3: no 右键固定 / 已固定 wording in the shipped code')
check(stripped.includes('lastTurnEndedAt'), 'v0.2.3: status band reads subagentTiming.lastTurnEndedAt')
check(stripped.includes('.dsh-scm-provider{color:var(--dsw-alias-label-tertiary)'), 'v0.3.0: provider line styled tertiary')
check(!clientSrc.includes('chooseLines') && !clientSrc.includes('measureFaceOf'), 'no old wrap or body font probe')

// ---------- Execute factory & capture slot registrations ----------
let loaded = null
const fetchCalls = []
// Side-effect-free simulated timers: timeouts/intervals are recorded but never
// fire on their own, so an effect (e.g. the CardStatus relative-time ticker
// built on setInterval/clearInterval) can never mutate state mid-render.
// flush() replays the pending timeouts only.
const timers = new Map()
const intervals = new Map()
const sb = {
  Date: class extends Date { static now() { return 1800000000000 } },
  window: { __ModuleLoader__: { load: (e) => { loaded = e } } },
  fetch: async (...a) => { fetchCalls.push(a); throw new Error('unexpected fetch') },
  document: {
    createElement: () => ({
      style: { cssText: '' }, textContent: '',
      setAttribute() {},
      remove() {},
      getBoundingClientRect() { measurements++; return { width: measure7(this.textContent) } },
    }),
    body: { appendChild: () => {}, removeChild: () => {} },
    addEventListener: () => {}, removeEventListener: () => {},
  },
  setTimeout: (fn, ms) => { timers.set(fn, ms); return fn },
  clearTimeout: (fn) => { timers.delete(fn) },
  setInterval: (fn, ms) => { intervals.set(fn, ms); return fn },
  clearInterval: (fn) => { intervals.delete(fn) },
  requestAnimationFrame: (fn) => { timers.set(fn, 16); return fn },
  cancelAnimationFrame: (fn) => { timers.delete(fn) },
  getComputedStyle: () => ({
    font: '12px test', fontSize: '12px', fontFamily: 'test', fontWeight: '400',
    fontStyle: 'normal', letterSpacing: 'normal', columnGap: '0px', gap: '0px',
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
const setters = []
const layoutEffects = []
const effects = []
let hookIdx = 0
let hookStore = []
let boxWidth = 176, measurements = 0
const measure7 = (s) => s.length * 7

const jsx = (type, props) => {
  // Mounted cards have their own hook slots, independent of subsequent rows.
  if (type?.name === 'CardBody') {
    const saved = [hookStore, hookIdx]
    hookStore = cardHooks; hookIdx = 0
    try { return type(props) } finally { [hookStore, hookIdx] = saved }
  }
  if (typeof type === 'function') return type(props || {})
  const p = props || {}
  if (p.ref && typeof p.ref === 'object') {
    p.ref.current = {
      clientWidth: boxWidth,
      ownerDocument: sb.document, appendChild() {},
      getBoundingClientRect: () => ({ width: measure7(typeof p.children === 'string' ? p.children : '') }),
      contains: () => false,
    }
  }
  return { type, props: p }
}

react = {
  useState: (init) => {
    const i = hookIdx++
    if (!(i in hookStore)) hookStore[i] = typeof init === 'function' ? init() : init
    const store = hookStore
    const set = (v) => { store[i] = typeof v === 'function' ? v(store[i]) : v }
    setters[i] = set
    return [hookStore[i], set]
  },
  useRef: (init) => { const i = hookIdx++; if (!(i in hookStore)) hookStore[i] = { current: init }; return hookStore[i] },
  useLayoutEffect: (fn, deps) => {
    const i = hookIdx++
    const prev = hookStore[i]
    const changed = !prev || !deps || deps.some((d, j) => d !== prev.deps[j])
    hookStore[i] = { deps }
    if (changed) layoutEffects.push(fn)
  },
  useEffect: (fn, deps) => {
    const i = hookIdx++
    const prev = hookStore[i]
    const changed = !prev || !deps || deps.some((d, j) => d !== prev.deps[j])
    hookStore[i] = { deps }
    if (changed) effects.push(fn)
    return fn
  },
  useId: () => `:r${hookIdx++}:`,
  useMemo: (fn, deps) => {
    const i = hookIdx++
    const prev = hookStore[i]
    const changed = !prev || !deps || deps.some((d, j) => d !== prev.deps[j])
    if (changed) hookStore[i] = { deps, value: fn() }
    return hookStore[i].value
  },
  createElement: jsx,
  Fragment: 'F',
}

const mod = loaded.factory(req)
check(Array.isArray(mod.inject) && mod.inject.length === 1 && mod.inject[0] === 'slots', 'client declares inject: ["slots"]')
for (const fn of ['modelValueOf', 'modelListValueOf', 'modelProviderOf', 'providerPrefixOf', 'tokenTotal', 'durationMsOf', 'formatTokensCompact', 'formatDurationCompact', 'entryNameOf', 'flattenCatalog', 'addressOf', 'subagentCardLines', 'taskCardLines', 'createSiblingsSection', 'createTeamSection']) {
  check(typeof mod[fn] === 'function', `exports ${fn} for tests`)
}
check(typeof mod.nextOpenState === 'function', 'exports pin state machine')

const registrations = []
const slotInjects = []
mod.apply({
  slots: {
    inject: (name, fn) => { slotInjects.push(name); fn() },
    register: (opts, comp) => { registrations.push({ opts, comp }); return () => {} },
  },
  inject: (names, fn) => {
    check(Array.isArray(names) && names.includes('sessions') && names.includes('uiWorkspace'), 'scoped ctx.inject requests sessions + uiWorkspace')
    fn({ sessions: {}, uiWorkspace: {} })
  },
})
check(slotInjects.filter(n => n === 'conversation.session.panel.section').length === 2, 'two panel section registrations (siblings + team)')
check(registrations.length === 4, `four slot registrations total (got ${registrations.length})`)
const sibReg = registrations.find(r => r.opts.id === 'dsh-scm-siblings')
const teamReg = registrations.find(r => r.opts.id === 'dsh-scm-team')
check(!!sibReg && typeof sibReg.comp === 'function', 'siblings section registered')
check(!!teamReg && typeof teamReg.comp === 'function', 'team section registered')
check(sibReg.opts.order === 210 && teamReg.opts.order === 260, 'section orders avoid official 200/250')
check(typeof sibReg.opts.label === 'string' && sibReg.opts.label.length > 0, 'siblings label present')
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
// Every string in the subtree, in document order (textsOf only sees strings
// that are direct children of a node, so it misses strings nested in arrays).
function deepTexts(node, acc = []) {
  if (node == null) return acc
  if (Array.isArray(node)) { for (const x of node) deepTexts(x, acc); return acc }
  if (typeof node === 'string') { acc.push(node); return acc }
  if (typeof node !== 'object') return acc
  const ch = node.props?.children
  if (ch !== undefined) deepTexts(ch, acc)
  return acc
}
function svgsOf(node) {
  return flatten(node).filter(n => n && typeof n === 'object' && n.type === 'svg')
}
let cardHooks = []
function renderWith(comp, props) {
  cardHooks = []
  hookStore = []; hookIdx = 0; setters.length = 0; layoutEffects.length = 0; effects.length = 0
  let out = comp(props)
  for (let passLoop = 0; passLoop < 5 && (layoutEffects.length > 0 || effects.length > 0); passLoop++) {
    const fns = [...layoutEffects.splice(0), ...effects.splice(0)]
    for (const fn of fns) fn()
    hookIdx = 0
    out = comp(props)
  }
  return out
}

// ---------- v1: model line ----------
const ROUTE_A = { lastUsed: { provider: 'magpie', model: 'beam-contributor', reasoningEffort: 'high' } }
const sessionState = {
  byId: {
    child1: { projectionValues: { modelSelection: ROUTE_A } },
    parent1: { projectionValues: { modelSelection: { lastUsed: { provider: 'openai', model: 'gpt-x' } } } },
  },
}
const useSessions = (sel) => sel(sessionState)
const useSessionsState = (state) => (sel) => sel(state)

const childCatalogState = {
  byId: {
    me: { origin: 'subagent', parentId: 'parent1', projectionValues: { modelSelection: ROUTE_A } },
    parent1: {
      running: false,
      projectionValues: { subagentCatalog: [
        { id: 'childA', createdAt: 4, mode: 'continuable', label: '审查员', name: 'reviewer' },
        { id: 'childB', createdAt: 2, mode: 'one-shot', label: '一次性' },
        { id: 'childX', createdAt: 1, mode: 'external', label: '外部' },
      ] },
    },
    childA: { running: true, projectionValues: { subagentTiming:{settledMs:0,active:{since:sb.Date.now()-83000,through:sb.Date.now()}}, modelSelection: ROUTE_A, tokenUsage: { uncachedInputTokens: 100, outputTokens: 50, cacheReadTokens: 30, cacheWriteTokens: 20 } } },
    childB: { projectionValues: {} },
    childX: {},
  },
  projectionsBySession: {
    parent1: { state: 'ready', values: { subagentCatalog: [
      { id: 'childA', createdAt: 4, mode: 'continuable', label: '审查员', name: 'reviewer' },
      { id: 'childB', createdAt: 2, mode: 'one-shot', label: '一次性' },
      { id: 'childX', createdAt: 1, mode: 'external', label: '外部' },
    ] } },
  },
}

// siblings section
let out = renderWith(sibReg.comp, {
  sessionId: 'unknown-root', useSessions, useSessionStatus: undefined,
  dismissOverlay: () => {}, useDocumentPortal: () => undefined,
})
check(out === null, 'siblings: renders nothing for a root session')

out = renderWith(sibReg.comp, {
  sessionId: 'me', useSessions: useSessionsState(childCatalogState), useSessionStatus: undefined,
  dismissOverlay: () => {}, useDocumentPortal: () => undefined,
})
check(out !== null, 'siblings: renders rows for a subagent session')
let txt = textsOf(out)
check(!txt.includes('返回父会话'), 'siblings: no back-to-parent row (user declined it)')
check(txt.includes('审查员') && txt.includes('一次性') && txt.includes('外部'), 'siblings: catalog entries listed')
check(txt.includes('外部任务'), 'siblings: external row keeps a status label')
const deep = deepTexts(out)
check(deep.some(t => t.includes('beam-contributor·high')), 'siblings: model·effort rendered on its own line')
check(!deep.some(t => t.includes('magpie')), 'siblings: provider stays out of the list row')
// v0.3.2: the list row keeps the FULL model id (sub-channels included) —
// only hover cards split at the last slash.
const listRouteState = {
  byId: {
    me: { origin: 'subagent', parentId: 'parent1', projectionValues: { modelSelection: ROUTE_A } },
    parent1: { projectionValues: { subagentCatalog: [
      { id: 'childSub', createdAt: 4, mode: 'continuable', label: '子渠道行' },
    ] } },
    childSub: { projectionValues: { modelSelection: { lastUsed: { provider: 'magpie-anthropic', model: 'minimax-code/MiniMax-M3.1-Flash', reasoningEffort: 'high' } } } },
  },
  projectionsBySession: {
    parent1: { values: { subagentCatalog: [
      { id: 'childSub', createdAt: 4, mode: 'continuable', label: '子渠道行' },
    ] } },
  },
}
const listSubOut = renderWith(sibReg.comp, {
  sessionId: 'me', useSessions: useSessionsState(listRouteState), useSessionStatus: undefined,
  dismissOverlay: () => {}, useDocumentPortal: () => undefined,
})
const subDeep = deepTexts(listSubOut)
check(measurements === 0, 'closed rows never measure providers')
check(subDeep.includes('minimax-code/MiniMax-M3.1-Flash·high'), 'siblings: list row keeps the full sub-channeled model id·effort')
check(subDeep.filter(t => t.includes('MiniMax-M3.1-Flash·high') && !t.includes('/')).length === 0, 'siblings: list row never splits at the last slash')
const subLine = flatten(out).find(n => n.props?.className === 'dsh-scm-sub' || n.props?.['data-scm-model'] !== undefined)
check(subLine !== undefined, 'siblings: model sub-line element exists (dsh-scm-sub)')
const cells = flatten(out).find(n => n.props?.className === 'dsh-scm-row').props.children[0].props.children
check(cells[0].props.className === 'dsh-scm-slot' && cells[1].props.className === 'dsh-scm-main' && cells[2] === subLine, 'model shares the icon and title grid')
check(clientSrc.includes('.dsh-scm-section>.dsh-scm-row{display:grid') && clientSrc.includes('.dsh-scm-sub{grid-column:1/-1;'), 'model spans both columns in siblings only')

// current-window marker: render again with sessionId equal to a listed row
const selfOut = renderWith(sibReg.comp, {
  sessionId: 'childA', useSessions: useSessionsState(childCatalogState), useSessionStatus: undefined,
  dismissOverlay: () => {}, useDocumentPortal: () => undefined,
})
check(selfOut !== null, 'siblings: renders when the current window is a listed child')
check(flatten(selfOut).some(n => n.props?.['data-current'] === 'true' && n.props?.['aria-current'] === 'true'), 'siblings: current row marked (tint + aria-current)')
check(!flatten(selfOut).some(n => n.props?.['data-scm-current'] === true), 'siblings: no check glyph (removed; tint + dot suffice)')
check(!textsOf(selfOut).includes('当前'), 'siblings: no "当前" text (replaced by tint + check)')

// Exercise real handlers across renders, not just nextOpenState.
const flush = () => { for (const fn of [...timers.keys()]) if (timers.delete(fn)) fn() }
const live = { ...childCatalogState, projectionsBySession: {...childCatalogState.projectionsBySession} }
const props = {sessionId:'me', useSessions:useSessionsState(live)}
let tree = renderWith(sibReg.comp, props)
const rowsOf = () => flatten(tree).filter(n => n.props?.className === 'dsh-scm-row').map(n => n.props)
const cards = () => {
  hookIdx = 0
  tree = sibReg.comp(props)
  return flatten(tree).filter(n => n.props?.className === 'dsh-scm-card')
}
const [a,b] = rowsOf()
const rowNodes = () => flatten(rowsOf()[0].children[0])
const trail = () => rowNodes().find(n=>n.props.className==='dsh-scm-trail')?.props.children
check(trail()==='1分23秒' && [...intervals.values()].includes(1000), 'elapsed time on running row ticks every second')
check(rowNodes().some(n=>n.props.className==='dsh-scm-spinner'), 'running loader on first row')
const now0 = sb.Date.now
sb.Date.now = () => now0()+1000
cards(); check(trail()==='1分24秒','elapsed advances')
sb.Date.now = now0
a.onPointerEnter(); a.onPointerLeave(); flush()
check(cards().length === 0, 'quick leave cancels delayed hover')
a.onPointerEnter(); flush(); cards()
a.onPointerLeave(); a.onPointerEnter(); flush()
check(cards().length === 1, 'return during grace period keeps hover')
// Keep right-click pinning without a reminder row.
a.onContextMenu()
a.onPointerLeave(); flush()
check(cards().length === 1, 'pinned card survives pointer leave')
a.onContextMenu(); check(cards().length===0, 'second right-click unpins')
a.onPointerEnter(); flush(); cards(); a.onPointerLeave(); b.onPointerEnter(); flush()
check(cards().length === 1 && deepTexts(cards()).some(t => t.includes('一次性')), 'handoff shows only second card')
// v0.2.3: the model label and its value are separate nodes (never one string).
b.onContextMenu(); cards(); a.onPointerEnter(); flush()
check(cards().length === 1 && textsOf(cards()).includes('一次性'), 'pin blocks other hovers')
a.onContextMenu()
const aTreeTexts = deepTexts(cards())
check(aTreeTexts.includes('模型：'), 'model label inside pinned card')
check(aTreeTexts.includes('beam-contributor·high'), 'card value line = model·effort')
check(aTreeTexts.includes('magpie'), 'card provider line follows the value')
check(aTreeTexts.indexOf('beam-contributor·high') < aTreeTexts.indexOf('magpie'), 'provider ordered after the model value')
check(!aTreeTexts.some(t => t.includes('magpie/beam')), 'card never merges provider/model into one string')
const cardProvider = flatten(cards()).find(n => n.props?.className === 'dsh-scm-provider')
check(cardProvider && cardProvider.props.style?.color === 'var(--dsw-alias-label-tertiary)', 'provider line uses tertiary ink via .dsh-scm-provider')
check(clientSrc.includes(':not([data-current="true"]):hover{background:color-mix') && clientSrc.includes('45%,transparent'), 'lighter hover excludes current row')
live.byId = {...live.byId,childA:{...live.byId.childA,projectionValues:{...live.byId.childA.projectionValues,subagentTiming:{lastTurnEndedAt:sb.Date.now()-1500000,lastTurnCompleted:true,settledMs:60000}}}}
props.useSessionStatus = select => select(new Map([['childA',{running:false}]]))
const details = cards()
check(trail()==='25分钟前', 'done time on row, separate from popover')
check(rowNodes().some(n=>n.props['data-scm-icon']==='done') && !rowNodes().some(n=>n.props.className==='dsh-scm-spinner'), 'circle check replaces spinner')
check(textsOf(details).includes('已完成 · 可继续 · 25分钟前'), 'live stopped status overrides stale summary and shows mode and age')
check(svgsOf(details).length===3, 'status, tokens and duration icons')
check(textsOf(details).includes('200 tok') && textsOf(details).includes('1分'), 'separate usage and duration facts')
check(aTreeTexts.filter(t => t === 'magpie').length === 1, 'v0.3.0: provider appears exactly once in the card')
check(!/模型/.test(String(aTreeTexts.find(t => /beam-contributor/.test(t)))), 'v0.2.3: 模型 label and value are not merged into one text')
check(!aTreeTexts.some(t => t.includes('固定')), 'v0.2.3: no 已固定 / 右键固定 hint in the rendered card')
if (typeof a.onContextMenu === 'function') a.onContextMenu()
cards()
check(!/\.dsh-scm-sub\{[^}]*margin-left:24px/.test(clientSrc), 'no duplicate model indentation')
live.projectionsBySession.childA = {values:{subagentCatalog:[{id:'late',label:'延迟加载'}]}}
cards()
check(textsOf(tree).includes('延迟加载'), 'late nested catalog appears without replacing root')
live.byId = {...live.byId, childA:{...live.byId.childA,formatStatus:'migration-required'}}
cards()
check(!textsOf(tree).includes('延迟加载') && textsOf(tree).includes('需迁移'), 'migration invalidates subtree')

// flattenCatalog pure checks
{
  const state = {...childCatalogState, projectionsBySession:{...childCatalogState.projectionsBySession}}
  let calls = 0
  const section = mod.createSiblingsSection({list:{getSnapshot:()=>state}, refreshProjections(id){
    if(id==='childB' && ++calls===1) return Promise.reject(new Error('offline'))
    return Promise.resolve()
  }}, {})
  const input = {sessionId:'me',useSessions:useSessionsState(state)}
  renderWith(section,input)
  await Promise.resolve()
  for(let i=0;i<2;i++) {
    state.projectionsBySession.parent1={values:{subagentCatalog:[...state.projectionsBySession.parent1.values.subagentCatalog]}}
    hookIdx=0; section(input); for(const effect of effects.splice(0)) effect()
  }
  check(calls===2, 'failed top-up retries on catalog update, successful top-up stays deduplicated')
}
const roots = Object.freeze([{id:'old',createdAt:1},{id:'missing'},{id:'new',createdAt:2},{id:'tie',createdAt:2}])
const sorted = mod.flattenCatalog({projectionsBySession:{root:{values:{subagentCatalog:roots}},old:{values:{subagentCatalog:[{id:'a',createdAt:3},{id:'b',createdAt:4}]}}}},'root')
check(sorted.map(r=>r.id).join() === 'new,tie,old,b,a,missing', 'stable newest-first per level, undated last, no global sort')
check(sorted[3].parentId==='old' && roots[0].id==='old', 'parent and immutable source preserved')
const flat = mod.flattenCatalog(childCatalogState, 'parent1')
check(flat.length === 3, 'flattenCatalog lists parent catalog entries')
check(flat[0].parentId === 'parent1' && flat[0].label === '审查员' && flat[0].name === 'reviewer', 'flattenCatalog row shape')
check(flat[2].external === true, 'flattenCatalog marks external')

// nested: childA has its own child
const nestedState = {
  byId: {
    me: { origin: 'subagent', parentId: 'parent1' },
    parent1: { projectionValues: { subagentCatalog: [{ id: 'childA', createdAt: 1, mode: 'continuable', label: '审查员', name: 'reviewer' }] } },
    childA: { projectionValues: { subagentCatalog: [{ id: 'grand', createdAt: 2, mode: 'one-shot', label: '孙代' }] } },
    grand: {},
  },
  projectionsBySession: {
    parent1: { values: { subagentCatalog: [{ id: 'childA', createdAt: 1, mode: 'continuable', label: '审查员', name: 'reviewer' }] } },
    childA: { values: { subagentCatalog: [{ id: 'grand', createdAt: 2, mode: 'one-shot', label: '孙代' }] } },
  },
}
const nestedFlat = mod.flattenCatalog(nestedState, 'parent1')
check(nestedFlat.length === 2, 'flattenCatalog recurses into children')
check(nestedFlat[1].id === 'grand' && nestedFlat[1].parentId === 'childA' && nestedFlat[1].depth === 1, 'flattenCatalog: grandchild keeps its own parent + depth')
check(mod.addressOf(nestedFlat[1]).parentSessionId === 'childA', 'address uses the row own direct parent')

// migration stops recursion
const migrationState = {
  byId: { parent1: {}, mid: { formatStatus: 'migration-required' } },
  projectionsBySession: {
    parent1: { values: { subagentCatalog: [{ id: 'mid', createdAt: 1, mode: 'continuable', label: '旧格式' }] } },
    mid: { values: { subagentCatalog: [{ id: 'below', createdAt: 2, mode: 'one-shot', label: '不可见' }] } },
  },
}
const migrationFlat = mod.flattenCatalog(migrationState, 'parent1')
check(migrationFlat.length === 1 && migrationFlat[0].migration === true, 'flattenCatalog: migration-required row listed but not recursed')
check(mod.addressOf(migrationFlat[0]) === undefined, 'migration rows are not openable')
// DSH 0.4 also exposes the migration state on the child's projection snapshot.
const snapshotMigrationState = {
  byId: { parent1: {}, mid: {} },
  projectionsBySession: {
    parent1: { values: { subagentCatalog: [{ id: 'mid', createdAt: 1, mode: 'continuable', label: '旧格式' }] } },
    mid: { state: 'migration-required', values: { subagentCatalog: [{ id: 'below', createdAt: 2, mode: 'one-shot', label: '不可见' }] } },
  },
}
const snapshotMigrationFlat = mod.flattenCatalog(snapshotMigrationState, 'parent1')
check(snapshotMigrationFlat.length === 1 && snapshotMigrationFlat[0].migration === true, 'flattenCatalog: projection snapshot migration state also stops recursion')
check(mod.addressOf(snapshotMigrationFlat[0]) === undefined, 'projection snapshot migration rows are not openable')

// The cached row list must notice a migration state that appears later:
// the Host reports it on the projection snapshot, while the catalog array
// and the summary row stay byte-identical.
{
  const state = {
    byId: { me: { origin: 'subagent', parentId: 'parent1' }, parent1: {}, childA: {} },
    projectionsBySession: {
      parent1: { state: 'ready', values: { subagentCatalog: [{ id: 'childA', createdAt: 4, mode: 'continuable', label: '审查员', name: 'reviewer' }] } },
      childA: { state: 'ready', values: {} },
    },
  }
  const section = mod.createSiblingsSection({
    list: { getSnapshot: () => state },
    refreshProjections: () => Promise.resolve(),
  }, {})
  const input = {
    sessionId: 'me', useSessions: useSessionsState(state), useSessionStatus: undefined,
    dismissOverlay: () => {}, useDocumentPortal: () => undefined,
  }
  const fresh = renderWith(section, input)
  check(textsOf(fresh).includes('审查员') && !textsOf(fresh).includes('需迁移'), 'migration cache: a fresh child row is navigable')
  // Same catalog array, same summary row, new projection state.
  state.projectionsBySession.childA = { state: 'migration-required', values: {} }
  hookIdx = 0
  const after = section(input)
  check(textsOf(after).includes('需迁移'), 'migration cache: a later migration state invalidates the cached row list')
  check(textsOf(after).includes('审查员'), 'migration cache: the row itself stays listed')
}

check(mod.addressOf({ ...flat[2] }) === undefined, 'external rows are not openable')
check(JSON.stringify(mod.addressOf(flat[0])) === JSON.stringify({ parentSessionId: 'parent1', childSessionId: 'childA', mode: 'continuable' }), 'addressOf builds official address shape')

// ---------- v1 card line (kept) ----------
const styledOut = renderWith(registrations[0].comp, { itemId: 'child1', useSessions })
const styledNode = flatten(styledOut).find(n => n.props?.['data-subagent-card-model'] !== undefined)
check(!!styledNode, 'v1: model row carries data marker')
check(styledNode && styledNode.props.style.lineHeight === '16px' && styledNode.props.style.fontSize === '12px', 'v1: row type matches official .line (12px/16px)')
check(styledNode && styledNode.props.style.color === 'var(--dsw-alias-label-secondary)', 'v1: row ink matches official secondary label')
check(styledNode && styledNode.props.style.gap === undefined, 'v1: no flex gap (value aligns with official colon spacing)')
const v1Texts = textsOf(styledOut)
check(v1Texts.includes('beam-contributor·high'), 'v1: value line = model·effort, provider excluded')
const v1Provider = flatten(styledOut).filter(n => n.props?.className === 'dsh-scm-provider')
check(v1Provider.length === 1 && v1Provider[0].props.children === 'magpie', 'v1: provider alone on a tertiary second line')
check(v1Provider[0].props.style?.gridColumn === '2', 'v1: provider aligned with the value start (grid column 2)')
const noEffort = renderWith(registrations[0].comp, {
  itemId: 'child1',
  useSessions: (s) => s({ byId: { child1: { projectionValues: { modelSelection: { lastUsed: { provider: 'openai', model: 'gpt-x' } } } } } }),
})
const noEffortTexts = textsOf(noEffort)
check(noEffortTexts.includes('gpt-x') && flatten(noEffort).some(n => n.props?.className === 'dsh-scm-provider' && n.props.children === 'openai'), 'v1: model without effort still shows its provider line')
check(!noEffortTexts.some(t => typeof t === 'string' && t.endsWith('·')), 'v1: no trailing dot when effort absent (asserted on the no-effort render)')
const noProviderOut = renderWith(registrations[0].comp, {
  itemId: 'child1',
  useSessions: (s) => s({ byId: { child1: { projectionValues: { modelSelection: { lastUsed: { model: 'gpt-x', reasoningEffort: 'high' } } } } } }),
})
check(textsOf(noProviderOut).includes('gpt-x·high'), 'v1: provider-less route still renders the value line')
check(!flatten(noProviderOut).some(n => n.props?.className === 'dsh-scm-provider'), 'v1: provider-less route renders no provider line')
// v0.3.1: the sub-channeled route renders model-first in both card paths.
const subOut = renderWith(registrations[0].comp, {
  itemId: 'child1',
  useSessions: (s) => s({ byId: { child1: { projectionValues: { modelSelection: { lastUsed: { provider: 'magpie-anthropic', model: 'minimax-code/MiniMax-M3.1-Flash', reasoningEffort: 'high' } } } } } }),
})
check(textsOf(subOut).includes('MiniMax-M3.1-Flash·high'), 'v1: value line shows the last-slash segment·effort')
const subProvider = flatten(subOut).filter(n => n.props?.className === 'dsh-scm-provider')
check(subProvider.length === 1 && (subProvider[0].props.children === 'magpie-anthropic/minimax-code' || subProvider[0].props.children === 'minimax-code'), 'v1: provider line shows the remaining prefix (ladder-shrunk under the sandbox measure)')
check(['magpie-anthropic/minimax-code', 'minimax-code'].includes(subProvider[0].props.children) && measure7(String(subProvider[0].props.children)) <= 176, 'v1: ladder output fits the card value budget (28ch=196px → head dropped)')
boxWidth=240
const wide=renderWith(registrations[0].comp,{itemId:'childSub',useSessions:useSessionsState(listRouteState)})
check(textsOf(wide).includes('magpie-anthropic/minimax-code'), 'wide column uses actual width and keeps full provider')
boxWidth=176
const missing = renderWith(registrations[0].comp, { itemId: 'unknown', useSessions })
check(missing === null, 'v1: renders nothing when session has no model')
const taskOut = renderWith(registrations[1].comp, {
  itemId: 'task-1',
  useProjection: (name) => name === 'agentTeam' ? { enabled: true, tasks: [{ id: 'task-1', status: 'in_progress', ownerId: 'child1', ownerName: 'lead' }] } : undefined,
  useSessions,
})
check(textsOf(taskOut).includes('beam-contributor·high'), 'v1: shared-task card uses owner session model')

// ---------- v2: shared-task section ----------
const teamState = {
  byId: { me: { origin: 'subagent', parentId: 'parent1' } },
  projectionsBySession: {
    parent1: { values: { agentTeam: {
      enabled: true,
      tasks: [
        { id: 'task-1', status: 'in_progress', subject: '写文档', description: '写清楚', ownerId: 'childA', ownerName: 'lead', ready: true },
        { id: 'task-2', status: 'pending', subject: '受阻任务', description: '', ready: false },
        { id: 'task-3', status: 'completed', subject: '已完成任务', description: '', ready: true },
      ],
    } } },
  },
}
const teamOut = renderWith(teamReg.comp, {
  sessionId: 'me', useSessions: useSessionsState(teamState), useDocumentPortal: () => undefined,
})
check(teamOut !== null, 'team: renders rows for a subagent session')
const teamTxt = textsOf(teamOut)
check(teamTxt.includes('写文档') && teamTxt.includes('lead'), 'team: subject + owner visible on rows')
check(teamTxt.includes('进行中') && teamTxt.some(t => t.includes('受阻')), 'team: status text covers pending/blocked')
const failState = {
  byId: { me: { origin: 'subagent', parentId: 'parent1' } },
  projectionsBySession: { parent1: { values: { agentTeam: { enabled: true, tasks: [], failure: '任务板故障' } } } },
}
const failOut = renderWith(teamReg.comp, {
  sessionId: 'me', useSessions: useSessionsState(failState), useDocumentPortal: () => undefined,
})
check(failOut !== null && textsOf(failOut).includes('任务板故障'), 'team: failure line shown instead of blank section')
const emptyTeam = renderWith(teamReg.comp, {
  sessionId: 'me', useSessions: useSessionsState({ byId: {}, projectionsBySession: {} }), useDocumentPortal: () => undefined,
})
check(emptyTeam === null, 'team: null when team projection absent')
// The Team board is rooted at the tree root (the Lead Session), which has no
// parent at all: reading a parent's projection hid the section exactly where
// the board lives.
const leadTeamState = {
  byId: { lead: {} },
  projectionsBySession: {
    lead: { values: { agentTeam: {
      enabled: true,
      tasks: [{ id: 'task-9', status: 'in_progress', subject: '根任务', description: '', ownerId: 'lead', ownerName: 'lead', ready: true }],
    } } },
  },
}
const leadOut = renderWith(teamReg.comp, {
  sessionId: 'lead', useSessions: useSessionsState(leadTeamState), useDocumentPortal: () => undefined,
})
check(leadOut !== null && textsOf(leadOut).includes('根任务'), 'team: the Lead session (no parent) shows its own board')
// A deleted task is not on the board (official TeamBoard filters it).
const deletedTeamState = {
  byId: { lead: {} },
  projectionsBySession: {
    lead: { values: { agentTeam: {
      enabled: true,
      tasks: [
        { id: 'task-a', status: 'in_progress', subject: '保留任务', description: '', ownerId: 'lead', ownerName: 'lead', ready: true },
        { id: 'task-b', status: 'deleted', subject: '已删任务', description: '', ownerId: 'lead', ownerName: 'lead', ready: true },
      ],
    } } },
  },
}
const deletedOut = renderWith(teamReg.comp, {
  sessionId: 'lead', useSessions: useSessionsState(deletedTeamState), useDocumentPortal: () => undefined,
})
check(textsOf(deletedOut).includes('保留任务') && !textsOf(deletedOut).includes('已删任务'), 'team: deleted tasks are not on the board')

// ---------- v0.3.1: value/provider split at the last slash ----------
// The display split is "shortest recognizable model id" — the segment after
// the LAST "/" is the value line, everything before it is the provider line.
// The provider/model storage boundary (magpie bakes sub-channels into the
// model id) is irrelevant to the display split.
check(mod.modelValueOf({ provider: 'magpie-anthropic', model: 'minimax-code/MiniMax-M3.1-Flash', effort: 'high' }) === 'MiniMax-M3.1-Flash·high', 'modelValueOf: last-slash segment of a sub-channeled model id')
check(mod.modelValueOf({ provider: 'magpie', model: 'raccoon/sn-deepseek-v4-1-flash-1017', effort: 'high' }) === 'sn-deepseek-v4-1-flash-1017·high', 'modelValueOf: multi-segment sub-channel also splits at last slash')
check(mod.modelValueOf({ provider: 'magpie', model: 'beam-contributor', effort: 'high' }) === 'beam-contributor·high', 'modelValueOf: model id without slash stays whole')
check(mod.modelProviderOf({ provider: 'magpie-anthropic', model: 'minimax-code/MiniMax-M3.1-Flash', effort: 'high' }) === 'magpie-anthropic/minimax-code', 'modelProviderOf: value-tail prefix carries provider + sub-channel')
check(mod.modelProviderOf({ provider: 'magpie', model: 'raccoon/sn-deepseek-v4-1-flash-1017', effort: 'high' }) === 'magpie/raccoon', 'modelProviderOf: multi-segment prefix keeps its slashes')
check(mod.modelProviderOf({ provider: 'magpie', model: 'beam-contributor', effort: 'high' }) === 'magpie', 'modelProviderOf: slash-free model id leaves the provider alone')
check(mod.modelProviderOf({ model: 'gpt-x', effort: 'high' }) === undefined, 'modelProviderOf: provider-less route yields no provider line')
check(mod.modelListValueOf({ provider: 'magpie-anthropic', model: 'minimax-code/MiniMax-M3.1-Flash', effort: 'high' }) === 'minimax-code/MiniMax-M3.1-Flash·high', 'modelListValueOf: list text keeps the full sub-channeled id·effort')
check(mod.modelListValueOf({ provider: 'magpie', model: 'beam-contributor' }) === 'beam-contributor', 'modelListValueOf: slash-free id unchanged, effort optional')
check(mod.modelListValueOf(undefined) === '', 'modelListValueOf: empty for missing route')

// ---------- v2: pure helpers ----------
check(mod.tokenTotal({ uncachedInputTokens: 100, outputTokens: 50, cacheReadTokens: 30, cacheWriteTokens: 20 }) === 200, 'tokenTotal sums the four fields')
check(mod.tokenTotal(undefined) === undefined, 'tokenTotal undefined-safe')
check(mod.formatTokensCompact(999) === '999', 'tokens: raw below 1k')
check(mod.formatTokensCompact(13800000) === '13.8M', 'tokens: M scale (13.8M matches official 13.8M tok)')
check(mod.formatTokensCompact(13800) === '13.8K', 'tokens: K scale')
check(mod.durationMsOf({ settledMs: 1000 }) === 1000, 'duration: settled only')
check(mod.durationMsOf({ settledMs: 1000, active: { since: 5000, through: 6500 } }) === 2500, 'duration: settled + active window')
check(mod.formatDurationCompact(1533000) === '25分33秒', 'duration: compact zh format')
{
  check(mod.nextOpenState('closed', 'hover-in') === 'hover', 'state machine: hover opens')
  check(mod.nextOpenState('hover', 'hover-out') === 'closed', 'state machine: hover-out closes hover')
  check(mod.nextOpenState('hover', 'dismiss') === 'closed', 'state machine: outside click closes')
  check(mod.nextOpenState('hover', 'pin-toggle') === 'pinned', 'right-click pins')
  check(mod.nextOpenState('pinned', 'pin-toggle') === 'closed', 'right-click unpins')
  check(mod.nextOpenState('pinned', 'hover-out') === 'pinned', 'leave keeps pin')
}
check(mod.entryNameOf({ mode: 'continuable', name: 'r' }) === 'r', 'entryName: continuable uses name')
check(mod.entryNameOf({ mode: 'one-shot' }) === undefined, 'entryName: one-shot falls back to id → undefined without id')
const cardLines = mod.subagentCardLines({ name: 'reviewer', label: '审查员', from: 'parent / me' }, { tokenText: '13.8K', durText: '20分33秒' })
check(cardLines.lines.includes('名称：reviewer') && cardLines.lines.includes('来自：parent / me'), 'cardLines: 名称/来自 present')
check(!cardLines.lines.some(l => l.startsWith('模型：')), 'cardLines: model line stays on the row, not in the card')
check(Array.isArray(cardLines.facts), 'v0.2.3: cardLines.facts is a structured list')
const facts = Array.isArray(cardLines.facts) ? cardLines.facts : []
check(facts.length === 2, `v0.2.3: facts carries both entries (got ${facts.length})`)
check(facts[0]?.kind === 'tokens' && facts[0]?.text === '13.8K tok', 'v0.2.3: facts[0] = {kind:"tokens", text:"13.8K tok"}')
check(facts[1]?.kind === 'duration' && facts[1]?.text === '20分33秒', 'v0.2.3: facts[1] = {kind:"duration", text:"20分33秒"}')
const noFacts = mod.subagentCardLines({ name: 'reviewer' }, {})
check(!noFacts.facts || noFacts.facts.length === 0, 'v0.2.3: no metrics -> no facts')
const taskLines = mod.taskCardLines({ ownerName: 'lead', description: '写清楚' })
check(taskLines.lines[0] === '负责人：lead' && taskLines.lines.includes('写清楚'), 'taskCardLines: owner + description')
check(mod.taskCardLines({}).lines[0] === '负责人：未分配', 'taskCardLines: unassigned fallback')

// ---------- v1 layout: chooseLines retired (v0.3.0) ----------
// The slash wrap is gone; the model value is "model·effort" and the provider
// owns its own tertiary line, so only the ellipsis overflow remains.
const longState = {
  byId: { child1: { projectionValues: { modelSelection: { lastUsed: { provider: 'magpie-responses/xingchi', model: 'gpt-6.1-sol', reasoningEffort: 'high' } } } } },
}
const longOut = renderWith(registrations[0].comp, { itemId: 'child1', useSessions: (s) => s(longState) })
const longTexts = textsOf(longOut)
check(longTexts.includes('gpt-6.1-sol·high'), 'render: multi-segment provider id stays out of the value line')
check(flatten(longOut).some(n => n.props?.className === 'dsh-scm-provider' && n.props.children === 'magpie-responses/xingchi'), 'render: full multi-segment provider id intact on the provider line')
check(!longTexts.some(t => t.includes('magpie-responses/xingchi/')), 'render: provider/model never merged into one string again')
// v0.3.1 ellipsis ladder: too-long prefixes drop head segments instead of
// clipping mid-segment; the final segment never fully disappears.
// measure7 = 7px per char; the fixtures below account for that exactly.
check(mod.providerPrefixOf('magpie-anthropic/minimax-code', 210, measure7) === 'magpie-anthropic/minimax-code', 'provider ladder: fits, keep whole (29ch=203px<=210)')
check(mod.providerPrefixOf('magpie-anthropic/minimax-code', 140, measure7) === 'minimax-code', 'provider ladder: drop head segment to fit (12ch=84px)')
check(mod.providerPrefixOf('magpie/kilo/nvidia/x', 120, measure7) === 'kilo/nvidia/x', 'provider ladder: drop one head segment (13ch=91px<=120)')
check(mod.providerPrefixOf('magpie/kilo/nvidia/x', 40, measure7) === 'x', 'provider ladder: drop head segments until the last one fits (no ellipsis needed)')
check(mod.providerPrefixOf('p/verylongsegmentname', 50, measure7) === '…verylo', 'provider ladder: tail too long → clipped tail behind a leading ellipsis')
check(mod.providerPrefixOf('magpie', 20, measure7) === '…m', 'provider ladder: slash-free provider clips to its head chars, never hides')
check(mod.providerPrefixOf('magpie/foo/', 40, measure7) === 'foo/', 'provider ladder: a fitting remainder wins before the ellipsis branch')
check(mod.providerPrefixOf('p/verylongsegmentname/', 50, measure7) === '…verylo' || measure7('…verylo') > 50 && mod.providerPrefixOf('p/verylongsegmentname/', 50, measure7) === '…', 'provider ladder: trailing slash never yields an empty ladder result')
check(mod.providerPrefixOf('magpie', 0, measure7) === 'magpie' && mod.providerPrefixOf('magpie', -5, measure7) === 'magpie' && mod.providerPrefixOf('magpie', Number.NaN, measure7) === 'magpie', 'provider ladder: non-positive width leaves the text to the CSS ellipsis')
// v0.3.3 N2/N3: degenerate ids stay informative.
check(mod.modelProviderOf({provider:'p',model:'foo/bar/'})==='p' && mod.modelValueOf({model:'foo/bar/'})==='foo/bar/', 'nested trailing slash never duplicates a channel')
check(mod.providerPrefixOf('a😀b',3,s=>s.length)==='…a', 'never split surrogate pairs')
check(mod.providerPrefixOf('ae\u0301b',3,s=>s.length)==='…a', 'never split combining marks')
let reads=0
check(mod.providerPrefixOf('x'.repeat(100),176,s=>{reads++;return measure7(s)})==='…'+'x'.repeat(24) && reads<=8, 'binary search bounds layout reads')
check(mod.modelValueOf({ provider: 'magpie/foo', model: 'bar/', effort: 'high' }) === 'bar/·high', 'modelValueOf: trailing-slash model id falls back to the whole id')
check(mod.modelValueOf({ provider: 'p', model: 'bar/' }) === 'bar/', 'modelValueOf: trailing-slash id without effort stays whole')
check(mod.modelProviderOf({ provider: 'p', model: 'a//b' }) === 'p/a', 'modelProviderOf: empty "//" segments dropped from the prefix')
check(mod.modelProviderOf({ provider: 'p', model: 'bar/' }) === 'p', 'modelProviderOf: trailing-slash id leaves the provider alone')
// v0.3.3 N5: the v2 hover card split is asserted with a sub-channeled route.
{
  const cardState = {
    byId: {
      me: { origin: 'subagent', parentId: 'parent1', projectionValues: { modelSelection: ROUTE_A } },
      parent1: { running: false, projectionValues: { subagentCatalog: [{ id: 'childSub', createdAt: 4, mode: 'continuable', label: '子渠道卡' }] } },
      childSub: { projectionValues: { modelSelection: { lastUsed: { provider: 'magpie-anthropic', model: 'minimax-code/MiniMax-M3.1-Flash', reasoningEffort: 'high' } } } },
    },
    projectionsBySession: {
      parent1: { values: { subagentCatalog: [{ id: 'childSub', createdAt: 4, mode: 'continuable', label: '子渠道卡' }] } },
    },
  }
  const cardProps = { sessionId: 'me', useSessions: useSessionsState(cardState) }
  const renderCards = () => {
    hookIdx = 0
    cardTree = sibReg.comp(cardProps)
    return flatten(cardTree).find(n => n.props?.className === 'dsh-scm-card')
  }
  let cardTree = renderWith(sibReg.comp, cardProps)
  // Open the card via right-click pin (deterministic, no timers): the same
  // path the interactive tests exercise on the first row.
  const cardRow = flatten(cardTree).find(n => n.props?.className === 'dsh-scm-row')
  cardRow.props.onContextMenu()
  const openCard = renderCards()
  check(openCard !== undefined, 'v2 card: opens for a sub-channeled row')
  if (openCard !== undefined) {
    for (const effect of layoutEffects.splice(0)) effect()
    const cardTexts = deepTexts(renderCards())
    check(cardTexts.includes('MiniMax-M3.1-Flash·high'), 'v2 card: value line = last-slash segment·effort')
    check(cardTexts.includes('minimax-code'), 'v2: 176px column drops first segment')
    check(cardTexts.filter(t => t.includes('minimax-code/MiniMax-M3.1-Flash')).length === 0, 'v2 card: storage-boundary string never rendered')
  }
}

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail === 0 ? 0 : 1)
