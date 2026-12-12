window.__ModuleLoader__.load({
	id: "dsh-subagent-card-model",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");

		//#region shared helpers

		// Read the "last used" model route out of a Session's modelSelection projection.
		// `lastUsed` is the most recent request's route, including reasoning effort.
		function lastRouteOf(selection) {
			if (selection === void 0 || selection === null) return void 0;
			const used = selection.lastUsed;
			if (used === void 0 || used === null) return void 0;
			const provider = used.provider;
			const model = used.model;
			if (typeof provider !== "string" || typeof model !== "string") return void 0;
			const effort = used.reasoningEffort;
			return {
				provider,
				model,
				effort: typeof effort === "string" && effort.length > 0 ? effort : void 0,
			};
		}

		function routeText(route) {
			if (route === void 0) return "";
			const base = `${route.provider}/${route.model}`;
			return route.effort === void 0 ? base : `${base}·${route.effort}`;
		}

		// Layout decision for a long route text. Returns null for a single line,
		// or { first, second } for two lines. The second line always carries the
		// model tail (plus effort) whole; only the first line may ellipsize.
		// When the first line would ellipsize, move one more path segment down
		// if the longer tail still fits without truncation.
		function chooseLines(full, width, measure) {
			if (width <= 0 || measure(full) <= width) return null;
			const cut1 = full.lastIndexOf("/");
			if (cut1 <= 0) return null;
			const tail1 = full.slice(cut1 + 1);
			// The tail itself cannot fit whole: keep the old single-line ellipsis.
			if (measure(tail1) > width) return null;
			const first1 = full.slice(0, cut1);
			if (measure(first1) <= width) return { first: first1, second: tail1 };
			const cut2 = full.lastIndexOf("/", cut1 - 1);
			if (cut2 > 0) {
				const tail2 = full.slice(cut2 + 1);
				if (measure(tail2) <= width) return { first: full.slice(0, cut2), second: tail2 };
			}
			return { first: first1, second: tail1 };
		}

		// One caption row appended into the official hover card body. Long routes
		// wrap after a "/" so the model name and effort stay whole on the last line.
		// Type, ink, and spacing mirror the official .line description row in
		// PanelDetails.module.css (12px/16px secondary ink); vertical rhythm is
		// left to the card's own 8px column gap. maxWidth stays as the
		// deterministic measuring bound for the wrap decision.
		const LINE = {
			display: "flex",
			alignItems: "baseline",
			gap: "6px",
			fontSize: "12px",
			lineHeight: "16px",
			color: "var(--dsw-alias-label-secondary)",
			whiteSpace: "nowrap",
			maxWidth: "320px",
		};
		const LABEL = { flex: "none" };
		const VALUE = { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
		const VALUE_BOX = { minWidth: 0, overflow: "hidden", display: "flex", flexDirection: "column" };
		const VALUE_TAIL = { whiteSpace: "nowrap", overflow: "hidden" };

		// One hidden probe shared by every card: created on first use and kept
		// in the DOM, so repeated hovers do not create/remove spans. Font
		// properties are recopied from the row's real computed style per
		// measure, so theme changes stay correct.
		let probe = null;
		function measureFaceOf(row) {
			if (probe === null) {
				probe = document.createElement("span");
				probe.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;pointer-events:none;";
				document.body.appendChild(probe);
			}
			const cs = getComputedStyle(row);
			probe.style.font = cs.font;
			probe.style.fontSize = cs.fontSize;
			probe.style.fontFamily = cs.fontFamily;
			probe.style.fontWeight = cs.fontWeight;
			probe.style.fontStyle = cs.fontStyle;
			probe.style.letterSpacing = cs.letterSpacing;
			return {
				measure: (s) => { probe.textContent = s; return probe.getBoundingClientRect().width; },
				gap: Number.parseFloat(cs.columnGap || cs.gap) || 6,
			};
		}

		function ModelLine({ route, label }) {
			const rowRef = react.useRef(null);
			const labelRef = react.useRef(null);
			const [lines, setLines] = react.useState(null);
			const full = route === void 0 ? "" : routeText(route);
			react.useLayoutEffect(() => {
				const row = rowRef.current;
				const lab = labelRef.current;
				if (route === void 0 || row === null || lab === null || typeof document === "undefined") return;
				const face = measureFaceOf(row);
				const width = row.clientWidth - lab.getBoundingClientRect().width - face.gap;
				setLines(chooseLines(full, width, face.measure));
			}, [full]);
			if (route === void 0) return null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: rowRef,
				style: LINE,
				"data-subagent-card-model": "",
				title: full,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { ref: labelRef, style: LABEL, children: label }),
					lines === null
						? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: VALUE, children: full })
						: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							style: VALUE_BOX,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: VALUE, children: lines.first }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { style: VALUE_TAIL, children: lines.second }),
							],
						}),
				],
			});
		}

		//#endregion

		//#region subagent card: itemId is the child sessionId

		function SubagentModelLine({ itemId, useSessions }) {
			const selection = useSessions((state) => state.byId[itemId]?.projectionValues?.modelSelection);
			const route = lastRouteOf(selection);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModelLine, { route, label: "模型：" });
		}

		//#endregion

		//#region shared-task card: itemId is a task id; resolve ownerId via agentTeam projection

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
			const selection = useSessions((state) =>
				ownerId === void 0 ? void 0 : state.byId[ownerId]?.projectionValues?.modelSelection
			);
			const route = lastRouteOf(selection);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModelLine, { route, label: "模型：" });
		}

		//#endregion

		function apply(ctx) {
			// Appended (not replacing): the panel keeps title/status/lines/facts and
			// renders our component as the card body at the end.
			ctx.slots.inject("conversation.session.panel.activity.item.details", () => ctx.slots.register({
				name: "conversation.session.panel.activity.item.details",
				key: "subagents",
			}, SubagentModelLine));

			ctx.slots.inject("conversation.session.panel.activity.item.details", () => ctx.slots.register({
				name: "conversation.session.panel.activity.item.details",
				key: "shared-tasks",
			}, SharedTaskModelLine));
		}

		// cordis gates service access on the plugin's own inject declaration:
		// without this, ctx.slots throws "cannot get property \"slots\" without inject".
		exports.inject = ["slots"];
		exports.apply = apply;
		// Pure layout helper, exposed for verify.mjs (no DOM needed).
		exports.chooseLines = chooseLines;
		return module.exports;
	}
});
