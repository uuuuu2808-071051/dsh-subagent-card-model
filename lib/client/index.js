window.__ModuleLoader__.load({ id: "dsh-subagent-card-model", factory: (require) => {
  var module = { exports: {} }; var exports = module.exports;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  let react = require("react");
  let react_jsx_runtime = require("react/jsx-runtime");

  //#region shared route helpers (v1 card line)
  // Read the "last used" model route out of a Session's modelSelection projection.
  // `lastUsed` is the most recent request's route, including reasoning effort.
  // The provider is optional on read: a model-first display survives a
  // route that records no provider (the value line still renders).
  function lastRouteOf(selection) {
    if (selection === void 0 || selection === null) return void 0;
    const used = selection.lastUsed;
    if (used === void 0 || used === null) return void 0;
    const model = used.model;
    if (typeof model !== "string") return void 0;
    const provider = typeof used.provider === "string" && used.provider.length > 0 ? used.provider : void 0;
    const effort = used.reasoningEffort;
    return {
      provider, model,
      effort: typeof effort === "string" && effort.length > 0 ? effort : void 0,
    };
  }
  // Model-first value text, "model·effort", where "model" is the LAST "/"
  // segment of the model id: the shortest recognizable model identity. The
  // provider/model storage boundary (some providers bake sub-channels into
  // the model id) never matters to this split. A trailing "/" yields an
  // empty tail, so the whole id keeps the value seat instead (N2).
  function splitIndex(model) {
    return model.endsWith('/') ? -1 : model.lastIndexOf('/');
  }
  function modelValueOf(route) {
    if (route === void 0 || route === null) return "";
    const model = route.model;
    if (typeof model !== "string" || model.length === 0) return "";
    return modelListValueOf({ model: model.slice(splitIndex(model) + 1), effort: route.effort });
  }
  // Provider-line text: everything the value line left behind — the model
  // id's own prefix (sub-channels) plus the provider, joined with "/". A
  // route without any slash left shows the provider alone. Empty segments
  // ("//" mid-id) are dropped (N3); a trailing-slash id has no tail segment,
  // so the whole id sits on the value line and the provider line shows the
  // provider alone (N2 pairing).
  function modelProviderOf(route) {
    if (route === void 0 || route === null) return void 0;
    const model = route.model;
    if (typeof model !== "string" || model.length === 0) return void 0;
    const provider = typeof route.provider === "string" && route.provider.length > 0 ? route.provider : void 0;
    const boundary = splitIndex(model);
    if (boundary <= 0) return provider;
    const prefix = model.slice(0, boundary).split('/').filter(Boolean).join('/');
    if (!prefix) return provider;
    return provider === void 0 ? prefix : `${provider}/${prefix}`;
  }
  // Full model id + effort, sub-channels included — the LIST row text. Only
  // hover cards split at the last slash (modelValueOf); the list must match
  // the composer dropdown, which shows the whole catalog id.
  function modelListValueOf(route) {
    if (route === void 0 || route === null) return "";
    const model = route.model;
    if (typeof model !== "string" || model.length === 0) return "";
    const effort = route.effort;
    return typeof effort === "string" && effort.length > 0 ? `${model}·${effort}` : model;
  }
  // Overflow ladder for the provider line: drop head segments until the
  // remaining prefix fits; when even the last segment does not fit, keep a
  // clipped head of it behind a leading ellipsis. Shrinks as far as it can;
  // at minimum a lone ellipsis survives (never hides the line, N4). A
  // non-positive width keeps the text untouched (CSS ellipsis handles it).
  function providerPrefixOf(text, width, measure) {
    if (text === void 0 || text === null || text === "") return void 0;
    if (!(width > 0)) return text;
    if (measure(text) <= width) return text;
    let rest = text;
    while (rest.includes("/")) {
      rest = rest.slice(rest.indexOf("/") + 1);
      if (rest !== "" && measure(rest) <= width) return rest;
    }
    const bare = text.replace(/\/+$/, "");
    const tail = bare.slice(bare.lastIndexOf("/") + 1) || bare;
    const parts = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(tail), x => x.segment);
    let low = 0, high = parts.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (measure('…' + parts.slice(0, mid).join('')) <= width) low = mid;
      else high = mid - 1;
    }
    return '…' + parts.slice(0, low).join('');
  }
  //#endregion

  //#region v2 pure helpers
  // Provider-reported usage accumulated across the durable log (official tokenTotal).
  function tokenTotal(usage) {
    if (usage === void 0 || usage === null) return void 0;
    return usage.uncachedInputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  }
  // Duration of the child's own turns: settled turns plus the open turn up to
  // its latest folded event (official activityDuration, minus the running tick).
  function durationMsOf(timing) {
    if (timing === void 0 || timing === null) return void 0;
    if (timing.active === void 0) return timing.settledMs;
    return timing.settledMs + Math.max(0, timing.active.through - timing.active.since);
  }
  function formatTokensCompact(value) {
    if (value === void 0 || value === null) return void 0;
    if (value < 1000) return String(value);
    const scaled = (next) => next >= 100 ? String(Math.round(next)) : String(Math.round(next * 10) / 10);
    if (value < 1e6) return `${scaled(value / 1e3)}K`;
    return `${scaled(value / 1e6)}M`;
  }
  function formatDurationCompact(ms) {
    if (ms === void 0 || ms === null || ms < 0) return void 0;
    const totalSeconds = Math.floor(ms / 1000);
    if (totalSeconds === 0) return "0秒";
    const parts = [];
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (days > 0) parts.push(`${days}天`);
    if (hours > 0) parts.push(`${hours}小时`);
    if (minutes > 0) parts.push(`${minutes}分`);
    if (seconds > 0) parts.push(`${seconds}秒`);
    return parts.join("");
  }
  // Official entryName: continuable/external carry an agent name, others fall to id.
  function entryNameOf(entry) {
    return entry.mode === "continuable" || entry.mode === "external" ? entry.name ?? entry.id : entry.id;
  }
  // Pre-order flatten of the parent-owned subagent catalog (official
  // subagentActivities rules: external rows are listed but not recursed,
  // migration-required stops recursion, visited-guard against cycles).
  function flattenCatalog(state, parentId, dependencies) {
    const rows = [];
    if (state === void 0 || state === null || parentId === void 0) return rows;
    const visited = new Set([parentId]);
    const visit = (pid, depth, path) => {
      const entries = state.projectionsBySession?.[pid]?.values?.subagentCatalog;
      dependencies?.catalogs.set(pid, entries);
      dependencies?.states?.set(pid, state.projectionsBySession?.[pid]?.state);
      if (!Array.isArray(entries)) return;
      const created = entry => Number.isFinite(entry?.createdAt) ? entry.createdAt : -Infinity;
      for (const entry of entries.slice().sort((a, b) => created(b) - created(a))) {
        if (entry === void 0 || entry === null || visited.has(entry.id)) continue;
        visited.add(entry.id);
        const summary = state.byId?.[entry.id];
        dependencies?.summaries.set(entry.id, [summary?.title, summary?.formatStatus]);
        const external = entry.mode === "external";
        // DSH 0.4 reports migration state on the child's projection snapshot as
        // well as on its summary row; either marks the row as not navigable.
        const migration = summary?.formatStatus === "migration-required"
          || state.projectionsBySession?.[entry.id]?.state === "migration-required";
        // The snapshot state is part of the row's identity: a child that
        // turns "migration-required" later must invalidate a cached row
        // list, or the stale row keeps its navigable address.
        dependencies?.states?.set(entry.id, state.projectionsBySession?.[entry.id]?.state);
        const label = entry.label || summary?.title;
        const shown = label ?? entryNameOf(entry);
        rows.push({
          id: entry.id,
          createdAt: entry.createdAt,
          parentId: pid,
          mode: entry.mode,
          depth,
          external,
          migration,
          label: shown,
          name: entry.mode === "external" ? void 0 : entryNameOf(entry),
          from: depth > 0 ? path.join(" / ") : void 0,
        });
        if (!external && !migration) visit(entry.id, depth + 1, [...path, shown]);
      }
    };
    visit(parentId, 0, []);
    return rows;
  }
  // Navigation target for one row; external and migration rows are not openable.
  function addressOf(row) {
    if (row === void 0 || row === null || row.external || row.migration) return void 0;
    return { parentSessionId: row.parentId, childSessionId: row.id, mode: row.mode };
  }
  // Popover open state machine (official SwitcherPopover parity):
  // 'closed' | 'hover' | 'pinned'. hover-out only closes hover, so pinned
  // survives pointer leave; outside pointerdown / Escape dismiss anything shown.
  function nextOpenState(current, action) {
    if (action === "hover-in") return current === "closed" ? "hover" : current;
    if (action === "hover-out") return current === "hover" ? "closed" : current;
    if (action === "pin-toggle") return current === "pinned" ? "closed" : "pinned";
    if (action === "dismiss") return "closed";
    return current;
  }
  // Card body content, official PanelDetails template shape:
  // title / status / lines (名称・来自) / facts (tokens·duration).
  // CardBody mounts the shared model line only while the card is visible.
  function subagentCardLines(row, metrics) {
    const m = metrics ?? {};
    const lines = [];
    if (row?.name !== undefined && row.name !== row.label) lines.push(`名称：${row.name}`);
    if (row?.from !== undefined) lines.push(`来自：${row.from}`);
    const facts = [];
    if (m.tokenText !== undefined) facts.push({ kind: 'tokens', text: `${m.tokenText} tok` });
    if (m.durText !== undefined) facts.push({ kind: 'duration', text: m.durText });
    return { lines, facts };
  }
  function taskCardLines(task) {
    const owner = task?.ownerName ?? task?.ownerId ?? "未分配";
    return { lines: [`负责人：${owner}`, ...(task?.description ? [task.description] : [])] };
  }
  //#endregion

  //#region v2: injected stylesheet (official CSS clones)
  // PanelDetails-inspired styles with separate hover and current treatments.
  let stylesDone = false;
  const SCM_CSS = `
.dsh-scm-row{box-sizing:border-box;align-items:center;gap:8px;border-radius:var(--dsw-radius-sm);min-height:28px;min-width:0;padding:4px 6px;display:flex;position:relative;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;background:0 0;border:0;width:100%;text-align:left}
.dsh-scm-row[data-interactive="true"]{cursor:pointer}
@media (hover:hover){.dsh-scm-row[data-interactive="true"]:not([data-current="true"]):hover{background:color-mix(in srgb,var(--dsw-alias-interactive-bg-hover) 45%,transparent)}}
.dsh-scm-row:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}
.dsh-scm-row[data-current="true"]{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-scm-row[data-current="true"] .dsh-scm-name{font-weight:500}
.dsh-scm-section{min-width:0;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size-secondary,13px);flex-direction:column;line-height:20px;display:flex}
.dsh-scm-section>.dsh-scm-row{display:grid;grid-template-columns:16px minmax(0,1fr);gap:0 8px}
.dsh-scm-main{display:flex;align-items:center;gap:8px;min-width:0}
.dsh-scm-slot{flex:none;align-self:flex-start;place-items:center;width:16px;height:20px;display:grid}
.dsh-scm-spinner{position:relative;display:inline-block;flex:none;width:14px;height:14px;color:var(--dsw-alias-label-tertiary)}
.dsh-scm-spinner:before,.dsh-scm-arc{position:absolute;box-sizing:border-box;border:1.16667px solid currentColor;border-radius:50%}
.dsh-scm-spinner:before{content:'';inset:.875px;opacity:.25}
.dsh-scm-rotor{position:absolute;inset:0;animation:scm-turn 1.5s linear infinite}
.dsh-scm-half{position:absolute;inset:0 50% 0 0;overflow:hidden}
.dsh-scm-half:last-child{inset:0 0 0 50%;transform:scaleX(-1)}
.dsh-scm-arc{top:.875px;left:.875px;width:12.25px;height:12.25px;border-color:currentColor transparent transparent currentColor;transform:rotate(81deg);animation:scm-breathe 1.5s ease-in-out infinite}
@keyframes scm-turn{to{transform:rotate(360deg)}}
@keyframes scm-breathe{0%,100%{transform:rotate(99deg)}50%{transform:rotate(62.5deg)}}
@media (prefers-reduced-motion:reduce){.dsh-scm-rotor,.dsh-scm-arc{animation:none}}
.dsh-scm-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:auto;min-width:0;font-size:13px;line-height:20px}
.dsh-scm-trail{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;white-space:nowrap;flex:none;font-size:12px;line-height:20px;overflow:hidden;text-overflow:ellipsis;max-width:45%}
.dsh-scm-sub{grid-column:1/-1;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:16px;min-width:0}
.dsh-scm-fact{display:inline-flex;align-items:center;gap:4px}
.dsh-scm-details svg{flex:none}
.dsh-scm-subclip{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-scm-provider{color:var(--dsw-alias-label-tertiary);grid-column:2;overflow:hidden;text-overflow:ellipsis}
.dsh-scm-card{z-index:100;box-sizing:border-box;border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-panel);border:0;width:244px;padding:12px 16px;position:fixed;position-area:inline-start span-block-end;inset-block:0 8px;inset-inline:8px var(--dsh-hover-card-gap,8px);position-try-fallbacks:--dsh-scm-low,--dsh-scm-below,--dsh-scm-above,--dsh-scm-held}
@position-try --dsh-scm-low{position-area:inline-start span-all;align-self:end}
@position-try --dsh-scm-below{position-area:block-end span-inline-end;inset:8px 8px 8px 0}
@position-try --dsh-scm-above{position-area:block-start span-inline-end;inset:8px 8px 8px 0}
@position-try --dsh-scm-held{position-area:span-all;justify-self:end;align-self:end}
.dsh-scm-details{display:flex;flex-direction:column;gap:8px;min-width:0}
.dsh-scm-title{color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;font-size:14px;line-height:20px}
.dsh-scm-status{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:20px;display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.dsh-scm-line{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;font-size:12px;line-height:16px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:6;line-clamp:6;overflow:hidden}
.dsh-scm-facts{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:20px;display:flex;align-items:center;flex-wrap:wrap;gap:0 12px;font-variant-numeric:tabular-nums}
.dsh-scm-expand{margin:0 6px 4px 30px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:16px;white-space:normal;overflow-wrap:anywhere}
.dsh-scm-warn{margin:0 6px 4px;color:var(--dsw-alias-state-warn-primary);font-size:12px;line-height:16px;white-space:normal;overflow-wrap:anywhere}
`;
  function ensureStyles() {
    if (stylesDone || typeof document === "undefined") return;
    stylesDone = true;
    const existing = document.querySelector?.('style[data-dsh-scm="styles"]');
    if (existing) { existing.textContent = SCM_CSS; return; }
    const style = document.createElement("style");
    style.setAttribute("data-dsh-scm", "styles");
    style.textContent = SCM_CSS;
    document.body.appendChild(style);
  }
  //#endregion

  //#region v1: model line inside the official hover card
  // One row appended to the official card body, model-first: "模型：" +
  // the last "/" segment·effort on the first line, everything the value
  // left behind (provider + sub-channels) on a tertiary second line aligned
  // with the value start (grid column 2).
  // Measure only mounted cards. A temporary child inherits the exact line font.
  function ProviderLine({ text }) {
    const ref = react.useRef(null);
    const [shown, setShown] = react.useState(text);
    react.useLayoutEffect(() => {
      const line = ref.current;
      if (!line) return;
      let lastWidth;
      const fit = () => {
        const width = line.clientWidth;
        if (!width || width === lastWidth) return;
        lastWidth = width;
        const probe = line.ownerDocument.createElement('span');
        probe.style.cssText = 'position:absolute;visibility:hidden;width:max-content;white-space:nowrap;font:inherit;letter-spacing:inherit';
        line.appendChild(probe);
        try {
          setShown(providerPrefixOf(text, width, value => {
            probe.textContent = value;
            return probe.getBoundingClientRect().width;
          }));
        } finally { probe.remove(); }
      };
      fit();
      const Observer = line.ownerDocument.defaultView?.ResizeObserver;
      if (!Observer) return;
      const observer = new Observer(fit);
      observer.observe(line);
      return () => observer.disconnect();
    }, [text]);
    return react_jsx_runtime.jsx('span', { ref, className: 'dsh-scm-provider', 'aria-label': text,
      style: { gridColumn: '2', color: 'var(--dsw-alias-label-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis' }, children: shown });
  }
  function ModelLine({ route, label }) {
    if (route === void 0) return null;
    const value = modelValueOf(route);
    if (value === "") return null;
    const provider = modelProviderOf(route);
    return (0, react_jsx_runtime.jsxs)("div", {
      style: { display: "grid", gridTemplateColumns: "max-content minmax(0,1fr)", fontSize: "12px", lineHeight: "16px", color: "var(--dsw-alias-label-secondary)", whiteSpace: "nowrap", maxWidth: "320px", userSelect: "text" }, "data-subagent-card-model": "",
      children: [
        (0, react_jsx_runtime.jsx)("span", { children: label }),
        (0, react_jsx_runtime.jsx)("span", { style: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }, children: value }),
        provider ? react_jsx_runtime.jsx(ProviderLine, { text: provider }) : null,
      ],
    });
  }
  //#endregion

  //#region v1: official card slots (subagent row / shared-task row)
  function SubagentModelLine({ itemId, useSessions }) {
    const selection = useSessions((state) => state.byId[itemId]?.projectionValues?.modelSelection);
    const route = lastRouteOf(selection);
    return (0, react_jsx_runtime.jsx)(ModelLine, { route, label: "模型：" });
  }
  function taskOwnerId(team, itemId) {
    if (team === void 0 || team === null || team.enabled !== true) return void 0;
    const tasks = Array.isArray(team.tasks) ? team.tasks : [];
    for (const task of tasks) {
      if (task !== void 0 && task !== null && task.id === itemId && task.status !== "deleted") {
        return task.ownerId;
      }
    }
    return void 0;
  }
  function SharedTaskModelLine({ itemId, useProjection, useSessions }) {
    const team = useProjection("agentTeam");
    const ownerId = taskOwnerId(team, itemId);
    const selection = useSessions((state) => ownerId === void 0
      ? void 0
      : state.byId[ownerId]?.projectionValues?.modelSelection);
    const route = lastRouteOf(selection);
    return (0, react_jsx_runtime.jsx)(ModelLine, { route, label: "模型：" });
  }
  //#endregion

  //#region v2: hover/popover row plumbing (official three-state parity)
  // Both custom sections share one active card per document.
  const groups = new WeakMap();
  const fallbackGroup = { owner: null };
  function groupFor(row) {
    const doc = row?.ownerDocument;
    if (!doc) return fallbackGroup;
    if (!groups.has(doc)) groups.set(doc, { owner: null });
    return groups.get(doc);
  }
  function HoverableRow(props) {
    const { interactive, current, onClick, card, useDocumentPortal, children } = props;
    const rowRef = react.useRef(null);
    const cardRef = react.useRef(null);
    const [open, setOpen] = react.useState("closed");
    const openRef = react.useRef(open);
    const owner = react.useRef({ state: openRef, group: null });
    const timerRef = react.useRef(undefined);
    const groupKey = react.useId();
    const anchorName = `--dsh-scm-${groupKey.replace(/[^\w-]/g, "")}`;
    const cancel = () => {
      if (timerRef.current !== undefined) { clearTimeout(timerRef.current); timerRef.current = undefined; }
    };
    const release = () => {
      const group = owner.current.group;
      if (group?.owner === owner.current) group.owner = null;
      owner.current.group = null;
    };
    const setNow = (next) => {
      cancel();
      if (next === 'closed') release();
      else {
        const group = groupFor(rowRef.current);
        const previous = group.owner;
        if (previous && previous !== owner.current) {
          if (next === 'hover' && previous.state.current === 'pinned') return;
          previous.close();
        }
        owner.current.group = group;
        owner.current.close = () => setNow('closed');
        group.owner = owner.current;
      }
      openRef.current = next;
      setOpen(next);
    };
    const hoverIn = (event) => {
      if (card === undefined || card === null || event?.pointerType === "touch") return;
      cancel();
      if (openRef.current !== "closed") return;
      if (groupFor(rowRef.current).owner) setNow('hover');
      else timerRef.current = setTimeout(() => setNow('hover'), 150);
    };
    const hoverOut = () => {
      cancel();
      if (openRef.current === 'hover') timerRef.current = setTimeout(() => setNow('closed'), 120);
    };
    const reveal = (event) => {
      if (card === undefined || card === null) return;
      if (event !== undefined && typeof event.preventDefault === "function") {
        event.preventDefault();
        event.stopPropagation();
      }
      setNow(nextOpenState(openRef.current, 'pin-toggle'));
    };
    const onKeyDown = (event) => {
      if ((event.shiftKey && event.key === "F10") || event.key === "ContextMenu") { reveal(event); return; }
      if (interactive && onClick !== undefined && (event.key === "Enter" || event.key === " ") && event.target === rowRef.current) {
        event.preventDefault();
        onClick(event);
      }
    };
    react.useEffect(() => {
      ensureStyles();
      if (open === "closed" || typeof document === "undefined") return undefined;
      const onPointerDown = (event) => {
        const target = event.target;
        if (rowRef.current?.contains?.(target) === true) return;
        if (cardRef.current?.contains?.(target) === true) return;
        setNow(nextOpenState(openRef.current, "dismiss"));
      };
      const onKey = (event) => {
        if (event.key === "Escape") setNow(nextOpenState(openRef.current, "dismiss"));
      };
      const doc = rowRef.current?.ownerDocument ?? document;
      doc.addEventListener("pointerdown", onPointerDown, true);
      doc.addEventListener("keydown", onKey, true);
      return () => {
        doc.removeEventListener("pointerdown", onPointerDown, true);
        doc.removeEventListener("keydown", onKey, true);
      };
    }, [open]);
    react.useEffect(() => () => {
      cancel();
      release();
    }, []);
    const shown = open !== "closed" && card !== undefined && card !== null;
    // Portal component must be acquired unconditionally (hook-like standard prop).
    const PortalComp = typeof useDocumentPortal === "function" ? useDocumentPortal() : null;
    const cardNode = shown ? (0, react_jsx_runtime.jsx)("div", {
      ref: cardRef,
      className: "dsh-scm-card",
      style: { positionAnchor: anchorName },
      "data-scm-card": "", role: "dialog",
      // The card is a DOM child of the row: keep its clicks and right-clicks
      // from bubbling into the row's navigate / pin-toggle handlers.
      onClick: (event) => event.stopPropagation(),
      onContextMenu: reveal,
      onPointerEnter: hoverIn, onPointerLeave: hoverOut,
      children: card(),
    }) : null;
    const popover = cardNode === null ? null
      : PortalComp !== null && PortalComp !== undefined ? (0, react_jsx_runtime.jsx)(PortalComp, { children: cardNode })
      : cardNode;
    return (0, react_jsx_runtime.jsxs)("div", {
      ref: rowRef,
      className: "dsh-scm-row",
      style: { anchorName },      "data-scm-row": "",
      "data-interactive": interactive === true ? "true" : undefined,
      "data-current": current === true ? "true" : undefined,
      "aria-current": current === true ? "true" : undefined,
      role: interactive ? "button" : undefined,
      tabIndex: interactive ? 0 : undefined,
      onClick: interactive ? onClick : undefined,
      onPointerEnter: hoverIn,
      onPointerLeave: hoverOut,
      onContextMenu: card !== undefined && card !== null ? reveal : undefined,
      onKeyDown,
      children: [children, popover],
    });
  }
  const iconPaths = {
    done: 'M5.25 8.15L7.1 10L10.95 6.15',
    inactive: 'M5.35 8H10.65',
    warn: 'M8 1.5 15 14H1z M8 6v3 M8 11.5v.2',
    tokens: 'M2 4a6 2.5 0 1 0 12 0a6 2.5 0 1 0-12 0v8a6 2.5 0 0 0 12 0V4 M2 8a6 2.5 0 0 0 12 0',
    duration: 'M8 1.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13 M8 4.5V8l3 2',
  };
  // Row dot palette (official state alias tokens). Declared before its users.
  const DOT_COLOR = {
    done: "var(--dsw-alias-state-success-primary)",
    inactive: "var(--dsw-alias-label-tertiary)",
    warn: "var(--dsw-alias-state-warn-primary)",
  };
  function icon(kind) {
    const { jsx, jsxs } = react_jsx_runtime;
    if (kind === 'running') {
      const half = () => jsx('span', { className: 'dsh-scm-half', children: jsx('span', { className: 'dsh-scm-arc' }) });
      return jsx('span', { className: 'dsh-scm-spinner', 'aria-hidden': true, 'data-scm-icon': kind,
        children: jsxs('span', { className: 'dsh-scm-rotor', children: [half(), half()] }) });
    }
    return jsxs('svg', { width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': true, 'data-scm-icon': kind,
      fill: 'none', stroke: DOT_COLOR[kind] ?? 'currentColor', strokeWidth: 1.333, strokeLinecap: 'round', strokeLinejoin: 'round',
      children: [kind === 'done' || kind === 'inactive' ? jsx('circle', { cx: 8, cy: 8, r: 6.333 }) : null,
        jsx('path', { d: iconPaths[kind] })] });
  }
  function relativeTime(at, now) {
    if (!Number.isFinite(at) || at <= 0) return '';
    const mins = Math.floor((now - at) / 60000);
    if (mins < 1) return '刚刚';
    if (mins < 60) return `${mins}分钟前`;
    if (mins < 1440) return `${Math.floor(mins / 60)}小时前`;
    const days = Math.floor(mins / 1440);
    if (days < 30) return `${days}天前`;
    if (days < 365) return `${Math.floor(days / 30)}个月前`;
    return `${Math.floor(days / 365)}年前`;
  }
  function elapsed(ms) {
    const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
    if (h >= 24) return `${Math.floor(h / 24)}天${h % 24}小时`;
    if (h) return `${h}小时${m % 60}分`;
    return m ? `${m}分${s % 60}秒` : `${s}秒`;
  }
  // One timer per cadence, shared by visible rows and open cards.
  const clocks = new Map();
  function useTimeLabel(kind, at) {
    const [, tick] = react.useState(0);
    const period = !Number.isFinite(at) || at <= 0 ? 0 : kind === 'running' ? 1000 : kind === 'done' ? 30000 : 0;
    react.useEffect(() => {
      if (!period) return;
      if (!clocks.has(period)) {
        const listeners = new Set();
        const timer = setInterval(() => listeners.forEach(update => update(Date.now())), period);
        clocks.set(period, { listeners, timer });
      }
      const clock = clocks.get(period);
      clock.listeners.add(tick);
      return () => {
        clock.listeners.delete(tick);
        if (!clock.listeners.size) { clearInterval(clock.timer); clocks.delete(period); }
      };
    }, [period]);
    if (!period) return '';
    return kind === 'running' ? elapsed(Date.now() - at) : relativeTime(at, Date.now());
  }
  function RowTime({ kind, at, label }) {
    const time = useTimeLabel(kind, at);
    const value = time || (kind === 'inactive' ? '' : label);
    return value ? react_jsx_runtime.jsx('span', { className: 'dsh-scm-trail', children: value }) : null;
  }
  function CardStatus({ statusKind, statusText, modeText, at }) {
    const text = [statusText, modeText, useTimeLabel(statusKind, at)].filter(Boolean).join(' · ');
    return react_jsx_runtime.jsxs('div', { className: 'dsh-scm-status', children: [
      statusKind ? icon(statusKind) : null, react_jsx_runtime.jsx('span', { children: text })] });
  }
  function CardBody({ title, statusText, statusKind, modeText, at, lines, facts, route }) {
    return (0, react_jsx_runtime.jsxs)("div", { className: "dsh-scm-details", children: [
      (0, react_jsx_runtime.jsx)("div", { className: "dsh-scm-title", children: title }),
      statusText !== undefined ? react_jsx_runtime.jsx(CardStatus, { statusKind, statusText, modeText, at }) : null,
      ...lines.map((line, index) => (0, react_jsx_runtime.jsx)("div", { className: "dsh-scm-line", children: line }, index)),
      route ? react_jsx_runtime.jsx(ModelLine, { route, label: '模型：' }) : null,
      facts?.length ? react_jsx_runtime.jsx('div', { className: 'dsh-scm-facts', children: facts.map(({ kind, text }) =>
        react_jsx_runtime.jsxs('span', { className: 'dsh-scm-fact', children: [icon(kind), react_jsx_runtime.jsx('span', { children: text })] }, kind)) }) : null,
    ] });
  }
  //#endregion

  //#region v2: siblings section rows
  function SiblingRow(props) {
    const { row, currentId, useSessions, useSessionStatus, uiWorkspace, dismissOverlay, useDocumentPortal } = props;
    const summaryRunning = useSessions((state) => state.byId?.[row.id]?.running === true);
    const statusRunning = typeof useSessionStatus === "function"
      ? useSessionStatus((statuses) => statuses?.get?.(row.id)?.running)
      : undefined;
    const running = !row.external && (statusRunning ?? summaryRunning);
    const timing = useSessions((state) => state.byId?.[row.id]?.projectionValues?.subagentTiming);
    const updatedAt = useSessions((state) => state.byId?.[row.id]?.updatedAt);
    const completed = !row.external && timing?.lastTurnCompleted === true;
    const modelSelection = useSessions((state) => state.byId?.[row.id]?.projectionValues?.modelSelection);
    const route = lastRouteOf(modelSelection);
    // List row: full model id (sub-channels included). Hover card: split at
    // the last slash with the prefix on the tertiary provider line.
    const listValue = modelListValueOf(route);
    const tokens = useSessions((state) => tokenTotal(state.byId?.[row.id]?.projectionValues?.tokenUsage));
    const durationMs = durationMsOf(timing);
    const address = addressOf(row);
    const statusKind = row.external ? "warn" : row.migration ? "warn" : running ? "running" : completed ? "done" : "inactive";
    const statusText = row.external ? "外部任务" : row.migration ? "需迁移" : running ? "运行中" : completed ? "已完成" : "未运行";
    const onClick = address === void 0 ? undefined : () => {
      uiWorkspace?.openSession?.(address);
      dismissOverlay?.();
    };
    const tokenText = row.external ? undefined : formatTokensCompact(tokens);
    const durText = !row.external && !running && durationMs !== undefined ? formatDurationCompact(durationMs) : undefined;
    const { lines, facts } = subagentCardLines(row, { tokenText, durText });
    const at = running ? timing?.active?.since ?? row.createdAt : timing?.lastTurnEndedAt ?? updatedAt;
    const card = () => react_jsx_runtime.jsx(CardBody, {
      title: row.label ?? row.name,
      statusKind,
      modeText: row.mode === 'continuable' ? '可继续' : row.mode === 'one-shot' ? '一次性' : undefined,
      at,
      route,
      statusText,
      lines,
      facts,
    });
    return (0, react_jsx_runtime.jsx)(HoverableRow, {
      interactive: onClick !== undefined, onClick, card, useDocumentPortal,
      current: row.id === currentId,
      children: (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
        react_jsx_runtime.jsx('span', { className: 'dsh-scm-slot', role: 'img', 'aria-label': statusText, children: icon(statusKind) }),
        react_jsx_runtime.jsxs("div", { className: "dsh-scm-main", children: [
          react_jsx_runtime.jsx("span", { className: "dsh-scm-name", children: row.label ?? row.name }),
          react_jsx_runtime.jsx(RowTime, { kind: statusKind, at, label: statusText }),
        ] }),
        listValue !== "" ? react_jsx_runtime.jsx(ModelSubLine, { text: listValue }) : null,
      ] }),
    });
  }
  // Model·effort sub-line under the row title, ellipsized when too long —
  // the provider never enters this line, so no width-measured wrap remains.
  function ModelSubLine({ text }) {
    return (0, react_jsx_runtime.jsx)("div", { className: "dsh-scm-sub", "data-scm-model": text, children:
        (0, react_jsx_runtime.jsx)("span", { className: "dsh-scm-subclip", children: text }) });
  }
  function catalogUnchanged(state, cache) {
    for (const [id, entries] of cache.catalogs) {
      if (state.projectionsBySession?.[id]?.values?.subagentCatalog !== entries) return false;
    }
    for (const [id, [title, status]] of cache.summaries) {
      const summary = state.byId?.[id];
      if (summary?.title !== title || summary?.formatStatus !== status) return false;
    }
    // The projection snapshot state carries the migration verdict, and it
    // flips independently of the summary row (the Host reports it as soon
    // as the projection is read). Compare it too, or a child that became
    // "migration-required" keeps its cached, navigable row.
    for (const [id, snapshotState] of cache.states ?? []) {
      if (state.projectionsBySession?.[id]?.state !== snapshotState) return false;
    }
    return true;
  }
  function parentOf(state, sessionId) {
    for (const [pid, snapshot] of Object.entries(state.projectionsBySession ?? {})) {
      const cat = snapshot?.values?.subagentCatalog;
      if (Array.isArray(cat) && cat.some(entry => entry?.id === sessionId)) return pid;
    }
    const summary = state.byId?.[sessionId];
    return summary?.origin === 'subagent' ? summary.parentId : undefined;
  }
  // The Team board is rooted at the subagent tree root (the Lead Session):
  // DSH stores the team events in that Session's log and projects the board
  // there, so a descendant's own agentTeam projection stays empty. Walk from
  // the current Session up to the tree root and take the first enabled team:
  // the board then shows in the Lead window AND in a child's window, while
  // the Lead window (which has no parent) still finds its own board.
  function teamOf(state, sessionId) {
    const seen = new Set();
    let id = sessionId;
    while (id !== undefined && id !== null && !seen.has(id)) {
      seen.add(id);
      const projected = state.projectionsBySession?.[id]?.values?.agentTeam;
      if (projected?.enabled === true) return projected;
      const listed = state.byId?.[id]?.projectionValues?.agentTeam;
      if (listed?.enabled === true) return listed;
      id = parentOf(state, id);
    }
    return undefined;
  }
  function createSiblingsSection(sessions, uiWorkspace) {
    return function SiblingsSection(props) {
      const { sessionId, useSessions, useSessionStatus, dismissOverlay, useDocumentPortal } = props;
      const parentId = useSessions(state => parentOf(state, sessionId));
      const rowsCache = react.useRef(null);
      const rows = useSessions((state) => {
        const cache = rowsCache.current;
        if (cache && cache.parentId === parentId && catalogUnchanged(state, cache)) return cache.rows;
        const next = { parentId, catalogs: new Map(), summaries: new Map(), states: new Map() };
        next.rows = flattenCatalog(state, parentId, next);
        rowsCache.current = next;
        return next.rows;
      });
      const topUp = react.useRef(null);
      react.useEffect(() => {
        if (parentId === void 0 || sessions?.refreshProjections === undefined) return;
        sessions.refreshProjections(parentId)?.catch?.(() => {});
      }, [parentId]);
      react.useEffect(() => {
        if (parentId === void 0 || sessions?.refreshProjections === undefined) return;
        const snapshot = sessions.list?.getSnapshot?.();
        if (snapshot === undefined) return;
        const done = topUp.current ?? (topUp.current = new Set());
        for (const row of rows) {
          if (row.external || row.migration || done.has(row.id)) continue;
          const values = snapshot.byId?.[row.id]?.projectionValues;
          if (values?.modelSelection === void 0 || values?.tokenUsage === void 0) {
            done.add(row.id);
            sessions.refreshProjections(row.id)?.catch?.(() => done.delete(row.id));
          }
        }
      }, [parentId, rows]);
      if (parentId === void 0 || rows.length === 0) return null;
      return (0, react_jsx_runtime.jsx)("div", {
        className: "dsh-scm-section",
        "data-scm-section": "siblings",
        children: rows.map((row) => (0, react_jsx_runtime.jsx)(SiblingRow, {
          row, currentId: sessionId, useSessions, useSessionStatus, uiWorkspace, dismissOverlay, useDocumentPortal,
        }, row.id)),
      });
    };
  }
  //#endregion

  //#region v2: shared-task section rows
  function TaskRow(props) {
    const { task, useDocumentPortal } = props;
    const [expanded, setExpanded] = react.useState(false);
    const statusKey = task.status === "in_progress" ? "running"
      : task.status === "completed" ? "done"
      : task.ready === false ? "warn" : "inactive";
    const statusText = task.status === "pending" ? (task.ready === false ? "等待中 · 受阻" : "等待中")
      : task.status === "in_progress" ? "进行中" : "已完成";
    const { lines } = taskCardLines(task);
    const card = () => react_jsx_runtime.jsx(CardBody, {
      title: task.subject,
      statusKind: statusKey,
      statusText,
      lines,
    });
    return (0, react_jsx_runtime.jsxs)("div", { children: [
      (0, react_jsx_runtime.jsx)(HoverableRow, {
        interactive: true, card, useDocumentPortal,
        onClick: () => setExpanded((value) => !value),
        children: (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
          react_jsx_runtime.jsx('span', { className: 'dsh-scm-slot', children: icon(statusKey) }),
          (0, react_jsx_runtime.jsx)("span", { className: "dsh-scm-name", children: task.subject }),
          (0, react_jsx_runtime.jsx)("span", { className: "dsh-scm-trail", children: task.ownerName ?? task.ownerId ?? "" }),
          (0, react_jsx_runtime.jsx)("span", { className: "dsh-scm-trail", children: statusText }),
        ] }),
      }),
      expanded && task.description ? (0, react_jsx_runtime.jsx)("div", { className: "dsh-scm-expand", children: task.description }) : null,
    ] });
  }
  function createTeamSection() {
    return function TeamSection(props) {
      const { sessionId, useSessions, useDocumentPortal } = props;
      // The board belongs to the tree root, not to the direct parent: the
      // Lead Session has no parent at all, so a parent lookup would hide
      // the section exactly where the team lives.
      const team = useSessions((state) => teamOf(state, sessionId));
      if (team?.enabled !== true) return null;
      // A deleted task is not on the board (official TeamBoard filters it).
      const tasks = (Array.isArray(team.tasks) ? team.tasks : []).filter(task => task?.status !== "deleted");
      if (tasks.length === 0 && team.failure === undefined) return null;
      return (0, react_jsx_runtime.jsxs)("div", {
        "data-scm-section": "team",
        children: [
          team.failure !== undefined ? (0, react_jsx_runtime.jsx)("div", { className: "dsh-scm-warn", children: team.failure }) : null,
          ...tasks.map((task) => (0, react_jsx_runtime.jsx)(TaskRow, { task, useDocumentPortal }, task.id)),
        ],
      });
    };
  }
  //#endregion

  function apply(ctx) {
    // v1: appended model lines inside the official hover cards (unchanged).
    ctx.slots.inject("conversation.session.panel.activity.item.details", () => ctx.slots.register({
      name: "conversation.session.panel.activity.item.details", key: "subagents",
    }, SubagentModelLine));
    ctx.slots.inject("conversation.session.panel.activity.item.details", () => ctx.slots.register({
      name: "conversation.session.panel.activity.item.details", key: "shared-tasks",
    }, SharedTaskModelLine));
    // v2: shared-task section needs no services beyond slots.
    ctx.slots.inject("conversation.session.panel.section", () => ctx.slots.register({
      name: "conversation.session.panel.section", id: "dsh-scm-team", order: 260, label: "共享任务",
    }, createTeamSection()));
    // v2: siblings section navigates, so it needs sessions + uiWorkspace.
    // Scoped inject keeps exports.inject untouched: missing services only
    // skip this section, never the v1 model lines.
    ctx.inject(["sessions", "uiWorkspace"], (scope) => {
      const sessions = scope.sessions;
      const uiWorkspace = scope.uiWorkspace;
      ctx.slots.inject("conversation.session.panel.section", () => ctx.slots.register({
        name: "conversation.session.panel.section", id: "dsh-scm-siblings", order: 210, label: "子智能体",
      }, createSiblingsSection(sessions, uiWorkspace)));
    });
  }

  // cordis gates service access on the plugin's own inject declaration.
  exports.inject = ["slots"];
  exports.apply = apply;
  // Pure helpers, exposed for verify.mjs (no DOM needed).
  exports.modelValueOf = modelValueOf;
  exports.modelListValueOf = modelListValueOf;
  exports.modelProviderOf = modelProviderOf;
  exports.providerPrefixOf = providerPrefixOf;
  exports.tokenTotal = tokenTotal;
  exports.durationMsOf = durationMsOf;
  exports.formatTokensCompact = formatTokensCompact;
  exports.formatDurationCompact = formatDurationCompact;
  exports.entryNameOf = entryNameOf;
  exports.flattenCatalog = flattenCatalog;
  exports.addressOf = addressOf;
  exports.nextOpenState = nextOpenState;
  exports.subagentCardLines = subagentCardLines;
  exports.taskCardLines = taskCardLines;
  exports.createSiblingsSection = createSiblingsSection;
  exports.createTeamSection = createTeamSection;
  return module.exports;
} });
