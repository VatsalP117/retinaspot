/**
 * Chat / collaboration workspace ("Relay", fictional): workspace rail, channel and
 * DM sidebar with unread badges, mute bells and presence dots; message list with
 * reactions, reply counts and a hover action bar on one message; composer with
 * formatting micro-buttons; optional thread pane. All names are synthetic.
 */
import { icon, type IconName } from "../src/icons.ts";
import { AVATAR_COLORS, KIT_CSS, T, initials, mainWindow, people } from "../src/kit.ts";
import { esc, renderDesktop, seededClock, shellTargets, tgt, type DesktopSpec } from "../src/shell.ts";
import type { Scene, SceneContext, SceneRender, TargetSpec } from "../src/types.ts";

const APP = "Relay";
const CHANNELS = ["general", "design-crit", "eng-platform", "release-train", "incidents", "random", "sales-emea", "product-ideas", "oncall", "qa-bugs", "data-infra"];
const WORKSPACES = ["Northwind", "Cobalt Labs", "Juniper"];

/** [topic phrase used in instructions, message text] */
const MESSAGES: [string, string][] = [
  ["the staging deploy", "Staging deploy is green, promoting build 4182 to canary after lunch."],
  ["the flaky test", "The checkout flaky test is back — it fails about 1 in 20 runs on CI."],
  ["the design review", "Design review moved to Thursday 3pm, deck is in the shared folder."],
  ["the release notes", "Draft release notes for 2.14 are ready for a skim, comments welcome."],
  ["the database migration", "Heads up: the orders table migration runs tonight at 22:00 UTC."],
  ["the on-call handoff", "On-call handoff: two open pages, both mitigated, details in the doc."],
  ["the pricing page", "Pricing page copy tweaks are live behind the new-pricing flag."],
  ["the latency spike", "Seeing a p95 latency spike in eu-west since 09:40, investigating."],
  ["the offsite", "Offsite agenda is final; please add dietary notes to the sheet by Friday."],
  ["the API rate limits", "Proposal: raise API rate limits for the Team plan to 600 rpm."],
  ["the bug bash", "Bug bash tomorrow, 30 tickets triaged so far, grab one from the board."],
  ["the onboarding emails", "New onboarding email sequence A/B test starts Monday."],
];

const REACTIONS: [string, IconName][] = [
  ["star", "star"],
  ["checkmark", "checkbox"],
  ["smile", "smile"],
];

const CSS = `
.rl-body { flex: 1; min-height: 0; display: flex; }
.rl-rail { width: 56px; flex: none; display: flex; flex-direction: column; align-items: center; gap: 10px; padding-top: 12px;
  background: var(--titlebar); border-right: 1px solid var(--line); }
.rl-ws { width: 34px; height: 34px; border-radius: 9px; display: flex; align-items: center; justify-content: center;
  font-weight: 700; color: #fff; font-size: 13px; }
.rl-ws.active { box-shadow: 0 0 0 2px var(--win-bg), 0 0 0 4px var(--text); }
.rl-ws.add { background: var(--hover); color: var(--text-dim); }
.rl-side { width: 248px; flex: none; display: flex; flex-direction: column; border-right: 1px solid var(--line);
  background: var(--header-bg); font-size: 13px; overflow: hidden; }
.rl-wsname { height: 48px; flex: none; display: flex; align-items: center; padding: 0 12px 0 16px; font-weight: 700; font-size: 15px;
  border-bottom: 1px solid var(--line); }
.rl-wsname .sp { flex: 1; }
.rl-sec { padding: 10px 8px 2px 16px; font-size: 12px; font-weight: 600; color: var(--text-dim); display: flex; align-items: center; }
.rl-sec .sp { flex: 1; }
.rl-item { height: 26px; display: flex; align-items: center; gap: 6px; margin: 0 8px; padding: 0 6px 0 8px; border-radius: 6px; color: var(--text-dim); }
.rl-item.unread { color: var(--text); font-weight: 700; }
.rl-item.active { background: var(--accent); color: #fff; }
.rl-item.muted { opacity: .55; }
.rl-item .nm { flex: 1; overflow: hidden; white-space: nowrap; }
.rl-bell { width: 18px; height: 18px; display: flex; align-items: center; justify-content: center; border-radius: 4px; }
.rl-presence { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.rl-presence.on { background: #22c55e; } .rl-presence.off { border: 1.5px solid var(--text-faint); }
.rl-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.rl-head { height: 48px; flex: none; display: flex; align-items: center; gap: 6px; padding: 0 12px 0 18px; border-bottom: 1px solid var(--line); }
.rl-head .ch { font-weight: 700; font-size: 15px; display: flex; align-items: center; gap: 4px; }
.rl-head .sp { flex: 1; }
.rl-members { display: flex; align-items: center; height: 26px; padding: 0 8px 0 4px; border: 1px solid var(--line-strong); border-radius: 6px; gap: 6px; font-size: 12px; }
.rl-members .stack { display: flex; }
.rl-members .k-avatar { width: 18px; height: 18px; font-size: 8px; margin-left: -4px; box-shadow: 0 0 0 1.5px var(--win-bg); }
.rl-search { width: 220px; height: 26px; border-radius: 6px; background: var(--hover); display: flex; align-items: center; gap: 6px;
  padding: 0 8px; color: var(--text-faint); font-size: 12px; }
.rl-msgs { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; padding-bottom: 8px; }
.rl-msg { display: flex; gap: 10px; padding: 8px 20px; position: relative; }
.rl-msg.hover { background: var(--hover); }
.rl-msg .k-avatar { width: 36px; height: 36px; border-radius: 8px; font-size: 13px; }
.rl-msg .who { font-weight: 700; font-size: 14px; }
.rl-msg .ts { color: var(--text-faint); font-size: 11px; margin-left: 6px; font-weight: 400; }
.rl-msg .txt { font-size: 14px; line-height: 1.45; margin-top: 2px; }
.rl-reacts { display: flex; gap: 4px; margin-top: 6px; align-items: center; }
.rl-react { height: 22px; padding: 0 7px; border-radius: 11px; border: 1px solid var(--line-strong); display: flex; align-items: center;
  gap: 4px; font-size: 11px; color: var(--text-dim); }
.rl-react.mine { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.rl-addreact { width: 22px; height: 22px; border-radius: 11px; border: 1px solid var(--line); display: flex; align-items: center;
  justify-content: center; color: var(--text-faint); }
.rl-replies { margin-top: 6px; font-size: 12px; font-weight: 600; color: var(--accent); display: inline-flex; align-items: center; gap: 6px; }
.rl-hoverbar { position: absolute; top: -14px; right: 20px; display: flex; gap: 0; padding: 2px; border-radius: 8px; background: var(--win-bg);
  border: 1px solid var(--line-strong); box-shadow: 0 2px 6px rgba(0,0,0,.15); z-index: 5; }
.rl-hb { width: 28px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; color: var(--text-dim); }
.rl-composer { margin: 0 18px 14px; border: 1px solid var(--line-strong); border-radius: 10px; flex: none; }
.rl-fmt { height: 32px; display: flex; align-items: center; gap: 2px; padding: 0 6px; border-bottom: 1px solid var(--line); }
.rl-cin { height: 38px; padding: 0 12px; display: flex; align-items: center; color: var(--text-faint); font-size: 14px; }
.rl-cbot { height: 34px; display: flex; align-items: center; gap: 2px; padding: 0 6px; }
.rl-cbot .sp { flex: 1; }
.rl-send { width: 30px; height: 26px; border-radius: 6px; background: var(--accent); color: #fff; display: flex; align-items: center; justify-content: center; }
.rl-thread { width: 340px; flex: none; border-left: 1px solid var(--line); display: flex; flex-direction: column; }
.rl-thread .rl-msg { padding: 8px 14px; }
.rl-thread .rl-msg .k-avatar { width: 28px; height: 28px; font-size: 11px; }
.rl-thread .txt { font-size: 13px; }
.rl-also { display: flex; align-items: center; gap: 8px; padding: 0 16px 6px; font-size: 12px; color: var(--text-dim); }
`;

export const chat: Scene = {
  name: "chat",
  build(ctx: SceneContext): SceneRender {
    const { theme, screen } = ctx;
    const L = ctx.rng.fork("layout");
    const D = ctx.rng.fork("data");

    const dock = L.chance(0.5);
    const win = mainWindow(L, screen, { dock, minW: 1150, minH: 720 });
    const thread = L.chance(0.4);
    const channels = L.sample(CHANNELS, 8);
    const activeCh = channels[0] as string;
    const unread = new Set(D.sample(channels.slice(1), 3));
    const muted = new Set(D.sample(channels.slice(1).filter((c) => !unread.has(c)), 2));
    const badges = new Map([...unread].map((c) => [c, D.int(1, 12)]));
    const folks = people(D, 10);
    const dms = folks.slice(0, 6);
    const online = new Set(dms.filter(() => D.chance(0.5)));
    const color = new Map(folks.map((p, i) => [p, AVATAR_COLORS[i % AVATAR_COLORS.length] as string]));
    const ws = L.int(0, WORKSPACES.length - 1);

    const msgCount = thread ? 6 : 7;
    const msgs = D.sample(MESSAGES, msgCount).map(([topic, text], i) => ({
      topic,
      text,
      author: folks[D.int(0, folks.length - 1)] as string,
      ts: `${D.int(9, 17)}:${String(D.int(0, 59)).padStart(2, "0")}`,
      reacts: D.chance(0.55) ? D.sample(REACTIONS, D.int(1, 2)).map(([name, ic]) => ({ name, ic, n: D.int(1, 9), mine: D.chance(0.3) })) : [],
      replies: D.chance(0.4) ? D.int(2, 14) : 0,
      i,
    }));
    const hoverIdx = D.int(1, msgCount - 2);
    const hovered = msgs[hoverIdx]!;

    // Message descriptors must be unambiguous: author + topic.
    const who = (m: (typeof msgs)[number]) => `${m.author.split(" ")[0]}'s message about ${m.topic}`;

    // ---------- sidebar ----------
    const rail =
      WORKSPACES.map(
        (w, i) =>
          `<div class="rl-ws${i === ws ? " active" : ""}" role="button" aria-label="${w}" ${tgt(`ws:${w}`)} style="background:${AVATAR_COLORS[(i * 3 + 1) % 8]}">${initials(w)}</div>`,
      ).join("") + `<div class="rl-ws add" role="button" aria-label="Add workspace" ${tgt("ws:add")}>${icon("plus", 16)}</div>`;
    const chRows = channels
      .map((c) => {
        const cls = ["rl-item", c === activeCh ? "active" : "", unread.has(c) ? "unread" : "", muted.has(c) ? "muted" : ""].filter(Boolean).join(" ");
        const tail = badges.has(c)
          ? `<span class="k-badge">${badges.get(c)}</span>`
          : muted.has(c)
            ? `<button class="rl-bell" aria-label="Unmute ${c}" ${tgt(`unmute:${c}`)}>${icon("bellOff", 13)}</button>`
            : "";
        return `<div class="${cls}" role="link" ${tgt(`ch:${c}`)}>${icon("hash", 13)}<span class="nm">${c}</span>${tail}</div>`;
      })
      .join("");
    const dmRows = dms
      .map(
        (p) =>
          `<div class="rl-item" role="link" ${tgt(`dm:${p}`)}><span class="rl-presence ${online.has(p) ? "on" : "off"}"></span>` +
          `<span class="nm">${esc(p)}</span></div>`,
      )
      .join("");
    const side =
      `<div class="rl-side"><div class="rl-wsname">${WORKSPACES[ws]}<span class="sp"></span>` +
      `<button class="k-icon" aria-label="New message" ${tgt("compose")}>${icon("pencil", 15)}</button></div>` +
      `<div class="rl-sec">Channels<span class="sp"></span><button class="k-icon" aria-label="Add channel" ${tgt("add-channel")}>${icon("plus", 13)}</button></div>${chRows}` +
      `<div class="rl-sec">Direct messages<span class="sp"></span><button class="k-icon" aria-label="New direct message" ${tgt("add-dm")}>${icon("plus", 13)}</button></div>${dmRows}</div>`;

    // ---------- messages ----------
    const msgHtml = (m: (typeof msgs)[number], inThread = false) => {
      const reacts = m.reacts.length
        ? `<div class="rl-reacts">${m.reacts
            .map((r) => `<div class="rl-react${r.mine ? " mine" : ""}" role="button" aria-label="${r.name} reaction" ${inThread ? "" : tgt(`react:${m.i}:${r.name}`)}>${icon(r.ic, 12)}${r.n}</div>`)
            .join("")}<div class="rl-addreact" role="button" aria-label="Add reaction" ${inThread ? "" : tgt(`addreact:${m.i}`)}>${icon("smile", 12)}</div></div>`
        : "";
      const replies = m.replies && !inThread ? `<div class="rl-replies" role="button" ${tgt(`replies:${m.i}`)}>${m.replies} replies</div>` : "";
      const hb =
        m.i === hovered.i && !inThread
          ? `<div class="rl-hoverbar" data-rs-layer="hoverbar">${(
              [
                ["react", "Add reaction", "smile"],
                ["reply", "Reply in thread", "reply"],
                ["share", "Share message", "share"],
                ["save", "Save for later", "bookmark"],
                ["more", "More actions", "more"],
              ] as [string, string, IconName][]
            )
              .map(([k, label, ic]) => `<button class="rl-hb" aria-label="${label}" ${tgt(`hb:${k}`)}>${icon(ic, 15)}</button>`)
              .join("")}</div>`
          : "";
      return (
        `<div class="rl-msg${m.i === hovered.i && !inThread ? " hover" : ""}">${hb}` +
        `<div class="k-avatar" role="img" aria-label="${esc(m.author)}" style="background:${color.get(m.author)}">${initials(m.author)}</div>` +
        `<div><div class="who">${esc(m.author)}<span class="ts">${m.ts}</span></div><div class="txt">${esc(m.text)}</div>${reacts}${replies}</div></div>`
      );
    };
    const members = folks.slice(0, 3);
    const head =
      `<div class="rl-head"><div class="ch">${icon("hash", 15)}${activeCh}</div>` +
      `<button class="k-icon" aria-label="Star channel" ${tgt("star")}>${icon("star", 14)}</button><span class="sp"></span>` +
      `<div class="rl-search" role="searchbox" ${tgt("search")}>${icon("search", 13)}Search ${WORKSPACES[ws]}</div>` +
      `<div class="rl-members" role="button" aria-label="Members" ${tgt("members")}><span class="stack">${members
        .map((p) => `<span class="k-avatar" style="background:${color.get(p)}">${initials(p)}</span>`)
        .join("")}</span>${D.int(8, 60)}</div>` +
      `<button class="k-icon" aria-label="Start a call" ${tgt("call")}>${icon("phone", 15)}</button>` +
      `<button class="k-icon" aria-label="Channel details" ${tgt("details")}>${icon("info", 15)}</button></div>`;
    const fmt = ([
      ["bold", "Bold", "bold"],
      ["italic", "Italic", "italic"],
      ["strike", "Strikethrough", "strike"],
      ["link", "Link", "link"],
      ["bullets", "Bulleted list", "bullets"],
      ["code", "Code block", "code"],
    ] as [string, string, IconName][])
      .map(([k, label, ic]) => `<button class="k-icon" aria-label="${label}" ${tgt(`fmt:${k}`)}>${icon(ic, 14)}</button>`)
      .join("");
    const composer =
      `<div class="rl-composer"><div class="rl-fmt">${fmt}</div>` +
      `<div class="rl-cin" role="textbox" ${tgt("composer")}>Message #${activeCh}</div>` +
      `<div class="rl-cbot"><button class="k-icon" aria-label="Attach file" ${tgt("attach")}>${icon("paperclip", 15)}</button>` +
      `<button class="k-icon" aria-label="Mention someone" ${tgt("mention")}>${icon("at", 15)}</button>` +
      `<button class="k-icon" aria-label="Emoji" ${tgt("emoji")}>${icon("smile", 15)}</button><span class="sp"></span>` +
      `<button class="rl-send" aria-label="Send" ${tgt("send")}>${icon("send", 14)}</button></div></div>`;
    const main = `<div class="rl-main">${head}<div class="rl-msgs">${msgs.map((m) => msgHtml(m)).join("")}</div>${composer}</div>`;

    let threadHtml = "";
    const threadTargets: TargetSpec[] = [];
    if (thread) {
      const parent = msgs[0]!;
      const replyAuthors = D.sample(folks, 2);
      threadHtml =
        `<div class="rl-thread"><div class="rl-head"><div class="ch">Thread</div><span class="sp"></span>` +
        `<button class="k-icon" aria-label="Close thread" ${tgt("thread-close")}>${icon("close", 15)}</button></div>` +
        msgHtml(parent, true) +
        replyAuthors
          .map((a, i) => `<div class="rl-msg"><div class="k-avatar" style="background:${color.get(a)}">${initials(a)}</div><div><div class="who">${esc(a)}<span class="ts">${10 + i}:0${i}</span></div><div class="txt">${i ? "Agreed, ship it." : "Thanks — I'll take a look this afternoon."}</div></div></div>`)
          .join("") +
        `<div style="flex:1"></div><div class="rl-also"><span class="k-check" role="checkbox" aria-label="Also send to channel" ${tgt("also-send")}></span>Also send to #${activeCh}</div>` +
        `<div class="rl-composer"><div class="rl-cin" role="textbox" ${tgt("thread-reply")}>Reply…</div></div></div>`;
      threadTargets.push(
        T("thread-close", "button", "Close thread", "Close the thread panel"),
        T("also-send", "checkbox", "Also send to channel", `Check "Also send to #${activeCh}" in the thread panel`),
        T("thread-reply", "textbox", "Reply", "Click the reply box in the thread panel"),
      );
    }

    const body = `<div class="rl-body"><div class="rl-rail">${rail}</div>${side}${main}${threadHtml}</div>`;
    const desktop: DesktopSpec = {
      theme,
      appName: APP,
      menus: ["File", "Edit", "View", "Go", "Window", "Help"],
      clock: seededClock(L),
      windows: [{ id: "chat", title: `#${activeCh} — ${WORKSPACES[ws]}`, ...win, active: true, body }],
      dock,
      wallpaperHue: L.int(0, 359),
    };

    const rel: TargetSpec["hints"] = ["relative-spatial"];
    const pool: TargetSpec[] = [
      ...WORKSPACES.filter((_, i) => i !== ws).map((w) => T(`ws:${w}`, "button", w, `Switch to the ${w} workspace in the far-left rail`)),
      T("ws:add", "button", "Add workspace", "Add a workspace (plus button in the far-left rail)"),
      T("compose", "button", "New message", "Compose a new message (pencil icon next to the workspace name)"),
      T("add-channel", "button", "Add channel", "Add a channel using the plus next to Channels"),
      T("add-dm", "button", "New direct message", "Start a new direct message using the plus next to Direct messages"),
      ...channels.slice(1).map((c) =>
        T(`ch:${c}`, "link", c, unread.has(c) ? `Open the #${c} channel, which has ${badges.get(c)} unread` : `Open the #${c} channel`),
      ),
      ...[...muted].map((c) => T(`unmute:${c}`, "button", `Unmute ${c}`, `Unmute #${c} using the bell icon next to it`, rel)),
      ...dms.map((p) => T(`dm:${p}`, "link", p, `Open the direct message with ${p}`)),
      T("star", "button", "Star channel", `Star the #${activeCh} channel`),
      T("search", "searchbox", "Search", "Click the search box at the top"),
      T("members", "button", "Members", "View the channel members"),
      T("call", "button", "Start a call", "Start a call in this channel"),
      T("details", "button", "Channel details", "Open channel details (info icon)"),
      ...[["bold", "Bold"], ["italic", "Italic"], ["strike", "Strikethrough"], ["link", "Insert a link"], ["bullets", "Bulleted list"], ["code", "Code block"]].map(([k, l]) =>
        T(`fmt:${k}`, "button", l as string, `In the message composer toolbar, click ${l}`),
      ),
      T("composer", "textbox", "Message", `Click into the message box for #${activeCh}`),
      T("attach", "button", "Attach file", "Attach a file to the message"),
      T("mention", "button", "Mention someone", "Insert a mention (@ button) in the composer"),
      T("emoji", "button", "Emoji", "Open the emoji picker in the composer"),
      T("send", "button", "Send", "Send the message"),
      T("hb:react", "button", "Add reaction", `Add a reaction to ${who(hovered)} using its hover toolbar`, rel),
      T("hb:reply", "button", "Reply in thread", `Reply in thread to ${who(hovered)}`, rel),
      T("hb:share", "button", "Share message", `Share ${who(hovered)}`, rel),
      T("hb:save", "button", "Save for later", `Save ${who(hovered)} for later`, rel),
      T("hb:more", "button", "More actions", `Open more actions for ${who(hovered)}`, rel),
      ...msgs.flatMap((m) => [
        ...m.reacts.map((r) => T(`react:${m.i}:${r.name}`, "button", `${r.name} reaction`, `Click the ${r.name} reaction (${r.n}) on ${who(m)}`, rel)),
        ...(m.reacts.length ? [T(`addreact:${m.i}`, "button", "Add reaction", `Click the small add-reaction button under ${who(m)}`, rel)] : []),
        ...(m.replies ? [T(`replies:${m.i}`, "button", `${m.replies} replies`, `Open the ${m.replies} replies on ${who(m)}`, rel)] : []),
      ]),
      ...threadTargets,
      ...shellTargets(desktop),
    ];
    return { appName: APP, html: renderDesktop(desktop, KIT_CSS + CSS), windowCount: 1, targets: pool };
  },
};
