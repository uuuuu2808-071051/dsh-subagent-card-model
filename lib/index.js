/**
 * Subagent Card Model — host half.
 *
 * Pure UI plugin: the browser half appends a "last used model" line into the
 * Session panel's hover cards (subagent rows and shared-task rows), using the
 * official `conversation.session.panel.activity.item.details` slot, and adds
 * two panel sections (`dsh-scm-siblings`, `dsh-scm-team`) via the official
 * `conversation.session.panel.section` slot.
 *
 * The empty apply exists only so the plugin appears in the host Loader; all
 * work happens in the browser half shipped via the bundle patch. No HTTP
 * routes, no model switching, no persistence, no network calls.
 */
export function apply(_ctx) {}
