/**
 * Team chat workspace: workspace rail, channel + DM sidebar, a message list with
 * reactions and thread links, a hover-action toolbar floating over one message,
 * channel header icons and a composer with tiny formatting buttons.
 */

import { people } from "../src/data.ts";
import { icon } from "../src/icons.ts";
import type { Rng } from "../src/rng.ts";
import { desktop, MENU_BAR_H } from "../src/shell.ts";
import type { Scene, SceneContext, SceneSpec, TaskSpec } from "../src/types.ts";

const APP = "Murmur";

const WORKSPACES = ["Fernhill Labs", "Kestrel Ops", "Quarry Design", "Lumen Studio", "Harbor Eng"] as const;
const CHANNELS = [
  "general", "random", "design-review", "eng-backend", "eng-frontend", "incidents", "launch-q4",
  "support", "data-team", "standup", "hiring", "releases", "docs", "growth",
] as const;
const SNIPPETS = [
  "Deploy to staging is done, smoke tests are green",
  "Can someone review the pricing page copy before Friday?",
  "Heads up: the cache TTL change goes out tomorrow morning",
  "I pushed a fix for the flaky login test",
  "Notes from the planning sync are in the doc",
  "Who owns the on-call rotation this week?",
  "The new onboarding flow cut drop-off by about 9%",
  "Reminder: retro at 4pm, add your items beforehand",
  "Design tokens are updated, please pull main",
  "We hit the API rate limit again around noon",
  "Customer call went well, they want the export feature",
  "Draft of the release notes is ready for comments",
  "Moving the weekly sync to Thursday this week",
  "Benchmarks for the new parser look about 2x faster",
] as const;
const REACTIONS = [
  ["check", "check mark"],
  ["star", "star"],
  ["eye", "eyes"],
  ["smile", "smiley"],
] as const;

const CSS = `
.ch { display: flex; height: 100%; font-size: 13px; }
.ch-rail { width: 62px; flex: none; background: var(--ch-rail); display: flex; flex-direction: column; align-items: center; gap: 10px; padding-top: 12px; }
.ch-ws { width: 38px; height: 38px; border-radius: 9px; display: flex; align-items: center; justify-content: center; color: #fff;
  font-weight: 700; font-size: 13px; }
.ch-ws.on { box-shadow: 0 0 0 2px var(--ch-rail), 0 0 0 4px var(--fg); }
.ch-ws.add { background: transparent; color: var(--ch-side-fg); border: 1px dashed var(--ch-side-fg); }
.ch-side { width: var(--side-w); flex: none; background: var(--ch-side); color: var(--ch-side-fg); display: flex; flex-direction: column; }
.ch-wsh { height: 48px; display: flex; align-items: center; padding: 0 10px 0 16px; gap: 6px; font-weight: 700; font-size: 15px;
  color: var(--ch-side-strong); border-bottom: 1px solid var(--ch-side-line); }
.ch-wsh .cmp { margin-left: auto; width: 30px; height: 30px; border-radius: 8px; display: flex; align-items: center; justify-content: center;
  background: var(--ch-side-btn); color: var(--ch-side-strong); }
.ch-nav { padding: 8px 8px 4px; }
.ch-it { height: 28px; display: flex; align-items: center; gap: 8px; padding: 0 8px; border-radius: 6px; white-space: nowrap; }
.ch-it.on { background: var(--accent); color: #fff; }
.ch-it.unread { color: var(--ch-side-strong); font-weight: 700; }
.ch-it .bdg { margin-left: auto; background: #e5484d; color: #fff; font-size: 10.5px; font-weight: 700; border-radius: 9px; padding: 1px 6px; }
.ch-sec { display: flex; align-items: center; gap: 4px; padding: 10px 8px 2px 8px; font-size: 12.5px; }
.ch-sec .tw { width: 20px; height: 20px; display: flex; align-items: center; justify-content: center; border-radius: 4px; }
.ch-sec .add { margin-left: auto; width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; border-radius: 5px; }
.ch-av { flex: none; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 700; position: relative; }
.ch-av .pres { position: absolute; right: -2px; bottom: -2px; width: 9px; height: 9px; border-radius: 50%; border: 2px solid var(--ch-side); }
.ch-main { flex: 1; min-width: 0; display: flex; flex-direction: column; background: var(--win-bg); }
.ch-hd { height: 48px; flex: none; display: flex; align-items: center; gap: 8px; padding: 0 12px 0 20px; border-bottom: 1px solid var(--line); }
.ch-hd .nm { font-weight: 700; font-size: 15px; display: flex; align-items: center; gap: 4px; }
.ch-hd .tp { color: var(--fg-2); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.ch-hd .acts { margin-left: auto; display: flex; align-items: center; gap: 2px; flex: none; }
.ch-hd .hb { width: 28px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; color: var(--fg-2); }
.ch-hd .mem { display: flex; align-items: center; gap: 4px; height: 28px; padding: 0 6px 0 4px; border: 1px solid var(--line); border-radius: 7px; margin-right: 6px; color: var(--fg-2); font-size: 12px; }
.ch-hd .mem .ch-av { border: 2px solid var(--win-bg); margin-left: -6px; }
.ch-hd .mem .ch-av:first-child { margin-left: 0; }
.ch-msgs { flex: 1; min-height: 0; overflow: hidden; padding: 8px 0; display: flex; flex-direction: column; justify-content: flex-end; }
.ch-day { text-align: center; font-size: 11.5px; font-weight: 600; color: var(--fg-2); margin: 6px 0; }
.ch-msg { display: flex; gap: 10px; padding: 6px 20px; position: relative; }
.ch-msg.hov { background: var(--hover); }
.ch-msg .body { min-width: 0; }
.ch-msg .who { display: flex; align-items: baseline; gap: 8px; }
.ch-msg .who b { font-size: 13.5px; }
.ch-msg .who span { color: var(--fg-2); font-size: 11.5px; }
.ch-msg .txt { margin-top: 2px; line-height: 1.4; }
.ch-rx { display: flex; gap: 6px; margin-top: 6px; }
.ch-chip { height: 24px; display: flex; align-items: center; gap: 4px; padding: 0 8px; border-radius: 12px; border: 1px solid var(--line);
  background: var(--win-bg-2); font-size: 12px; color: var(--fg-2); }
.ch-chip.mine { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.ch-chip.addrx { width: 30px; justify-content: center; padding: 0; }
.ch-thr { margin-top: 6px; display: flex; align-items: center; gap: 6px; font-size: 12.5px; }
.ch-thr a { color: var(--accent); font-weight: 600; }
.ch-thr span { color: var(--fg-2); }
.ch-hover { position: absolute; right: 22px; top: -14px; display: flex; gap: 1px; padding: 2px; border-radius: 8px; background: var(--win-bg);
  border: 1px solid var(--line); box-shadow: 0 2px 8px rgba(0,0,0,.12); z-index: 3; }
.ch-hover .hb { width: 30px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; color: var(--fg-2); }
.ch-comp { flex: none; margin: 0 20px 16px; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
.ch-fmt { height: 34px; display: flex; align-items: center; gap: 1px; padding: 0 6px; background: var(--win-bg-2); color: var(--fg-2); }
.ch-fmt .fb { width: 26px; height: 26px; border-radius: 5px; display: flex; align-items: center; justify-content: center; }
.ch-fmt .sep { width: 1px; height: 16px; background: var(--line); margin: 0 4px; }
.ch-in { height: 44px; display: flex; align-items: center; padding: 0 12px; color: var(--fg-3); }
.ch-bot { height: 36px; display: flex; align-items: center; gap: 2px; padding: 0 6px; color: var(--fg-2); }
.ch-bot .fb { width: 28px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center; }
.ch-bot .send { margin-left: auto; width: 34px; height: 28px; border-radius: 6px; display: flex; align-items: center; justify-content: center;
  background: var(--ch-send); color: #fff; }
:root { --ch-rail: #3b1f45; --ch-side: #4a2a56; --ch-side-fg: #cdbfd3; --ch-side-strong: #fff; --ch-side-line: rgba(255,255,255,.12);
  --ch-side-btn: rgba(255,255,255,.14); --ch-send: #1d8a5a; }
:root[data-theme="dark"] { --ch-rail: #111113; --ch-side: #19171c; --ch-side-fg: #8d8794; --ch-side-strong: #ececf0;
  --ch-side-line: rgba(255,255,255,.07); --ch-side-btn: rgba(255,255,255,.08); --ch-send: #1d7a50; }
`;

const AV_COLORS = ["#d9534f", "#5b8def", "#2fa36b", "#b067d1", "#e08a2e", "#2a9db0", "#c4568d", "#6f7fd8"] as const;

function avatar(name: string, size: number, color: string, presence?: "on" | "away"): string {
  const ini = name.split(" ").map((p) => p[0]).join("").slice(0, 2);
  const pres = presence ? `<span class="pres" style="background:${presence === "on" ? "#2fbf71" : "transparent"};${presence === "away" ? "border-color:var(--ch-side-fg)" : ""}"></span>` : "";
  return `<span class="ch-av" style="width:${size}px;height:${size}px;border-radius:${Math.round(size / 4.5)}px;background:${color};font-size:${Math.round(size * 0.4)}px">${ini}${pres}</span>`;
}

interface Msg {
  idx: number;
  author: string;
  color: string;
  text: string;
  time: string;
  reactions: { icon: string; name: string; count: number; mine: boolean }[];
  replies: number;
}

function firstWords(s: string, n = 4): string {
  return s.split(" ").slice(0, n).join(" ");
}

function build(ctx: SceneContext): SceneSpec {
  const { rng, theme } = ctx;
  const winX = rng.int(20, 80);
  const winY = MENU_BAR_H + rng.int(8, 26);
  const winW = 1470 - winX - rng.int(20, 80);
  const winH = 956 - winY - rng.int(12, 30);
  const sideW = rng.int(230, 270);

  const workspaces = rng.sample(WORKSPACES, rng.int(3, 4));
  const activeWs = 0;
  const channels = rng.sample(CHANNELS, rng.int(7, 9)).sort();
  const activeCh = rng.int(0, channels.length - 1);
  const unread = new Set(rng.sample(channels.filter((_, i) => i !== activeCh), 3));
  const badges = new Map([...unread].slice(0, 2).map((c) => [c, rng.int(1, 12)] as const));
  const team = people(rng, 9);
  const me = team[0] as string;
  const dms = team.slice(1, 6);
  const colorOf = new Map(team.map((p, i) => [p, AV_COLORS[i % AV_COLORS.length] as string]));
  const channel = channels[activeCh] as string;

  // --- messages -----------------------------------------------------------------
  const snippets = rng.sample(SNIPPETS, 7);
  let minute = rng.int(8 * 60, 10 * 60);
  const msgs: Msg[] = snippets.map((text, idx) => {
    const author = rng.pick(team.slice(1, 8));
    const rx = rng.bool(0.55)
      ? rng.sample(REACTIONS, rng.int(1, 3)).map(([ic, name]) => ({ icon: ic, name, count: rng.int(1, 9), mine: rng.bool(0.3) }))
      : [];
    minute += rng.int(2, 25);
    const h = Math.floor(minute / 60);
    return {
      idx,
      author,
      color: colorOf.get(author) as string,
      text,
      time: `${h > 12 ? h - 12 : h}:${String(minute % 60).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`,
      reactions: rx,
      replies: rng.bool(0.35) ? rng.int(2, 14) : 0,
    };
  });
  const hoverIdx = rng.int(1, msgs.length - 2);

  const msgHtml = msgs
    .map((m) => {
      const rx = m.reactions.length
        ? `<div class="ch-rx">${m.reactions
            .map((r) => `<span class="ch-chip${r.mine ? " mine" : ""}" data-rs-target="rx-${m.idx}-${r.icon}">${icon(r.icon, 13)}${r.count}</span>`)
            .join("")}<span class="ch-chip addrx" aria-label="Add reaction" data-rs-target="rxadd-${m.idx}">${icon("smile", 13)}</span></div>`
        : "";
      const thr = m.replies
        ? `<div class="ch-thr">${avatar(rng.pick(team), 20, rng.pick(AV_COLORS))}<a data-rs-target="thr-${m.idx}">${m.replies} replies</a><span>Last reply ${rng.int(2, 50)} min ago</span></div>`
        : "";
      const hover =
        m.idx === hoverIdx
          ? `<div class="ch-hover">${[
              ["smile", "Add reaction", "react"],
              ["thread", "Reply in thread", "reply"],
              ["share", "Forward message", "forward"],
              ["pin", "Pin message", "pin"],
              ["more", "More actions", "more"],
            ]
              .map(([ic, label, id]) => `<button class="hb" aria-label="${label}" data-rs-target="hv-${id}">${icon(ic as string, 16)}</button>`)
              .join("")}</div>`
          : "";
      return `<div class="ch-msg${m.idx === hoverIdx ? " hov" : ""}">${avatar(m.author, 36, m.color)}<div class="body"><div class="who"><b data-rs-target="author-${m.idx}">${m.author}</b><span>${m.time}</span></div><div class="txt">${m.text}</div>${rx}${thr}</div>${hover}</div>`;
    })
    .join("");

  // --- sidebar ------------------------------------------------------------------
  const rail =
    workspaces
      .map((w, i) => {
        const ini = w.split(" ").map((p) => p[0]).join("");
        return `<div class="ch-ws${i === activeWs ? " on" : ""}" style="background:${AV_COLORS[(i * 3) % AV_COLORS.length]}" data-rs-target="ws-${i}">${ini}</div>`;
      })
      .join("") + `<div class="ch-ws add" aria-label="Add workspace" data-rs-target="ws-add">${icon("plus", 16)}</div>`;

  const chItems = channels
    .map((c, i) => {
      const cls = ["ch-it", i === activeCh ? "on" : "", unread.has(c) ? "unread" : ""].filter(Boolean).join(" ");
      const b = badges.get(c);
      return `<div class="${cls}" data-rs-target="chan-${c}">${icon("hash", 14)}<span>${c}</span>${b ? `<span class="bdg">${b}</span>` : ""}</div>`;
    })
    .join("");
  const dmItems = dms
    .map((p) => `<div class="ch-it" data-rs-target="dm-${p.replace(/\W/g, "")}">${avatar(p, 20, colorOf.get(p) as string, rng.bool(0.6) ? "on" : "away")}<span>${p}</span></div>`)
    .join("");

  const sidebar = `
<div class="ch-side">
  <div class="ch-wsh"><span data-rs-target="ws-name">${workspaces[activeWs]}</span>${icon("chevronDown", 12)}
    <button class="cmp" aria-label="New message" data-rs-target="compose">${icon("edit", 15)}</button></div>
  <div class="ch-nav">
    <div class="ch-it" data-rs-target="nav-threads">${icon("thread", 15)}Threads</div>
    <div class="ch-it" data-rs-target="nav-mentions">${icon("at", 15)}Mentions &amp; reactions</div>
    <div class="ch-it" data-rs-target="nav-drafts">${icon("send", 15)}Drafts &amp; sent</div>
  </div>
  <div class="ch-sec"><span class="tw" data-rs-target="sec-ch-tw">${icon("chevronDown", 11)}</span>Channels
    <span class="add" aria-label="Add channel" data-rs-target="sec-ch-add">${icon("plus", 13)}</span></div>
  <div class="ch-nav" style="padding-top:2px">${chItems}</div>
  <div class="ch-sec"><span class="tw" data-rs-target="sec-dm-tw">${icon("chevronDown", 11)}</span>Direct messages
    <span class="add" aria-label="New direct message" data-rs-target="sec-dm-add">${icon("plus", 13)}</span></div>
  <div class="ch-nav" style="padding-top:2px">${dmItems}</div>
</div>`;

  const members = rng.int(5, 80);
  const header = `
<div class="ch-hd">
  <div class="nm">${icon("hash", 15)}<span data-rs-target="hd-name">${channel}</span>${icon("chevronDown", 11)}</div>
  <button class="hb" aria-label="Star channel" data-rs-target="hd-star">${icon("star", 15)}</button>
  <div class="tp">${rng.pick(["Ship small, ship often", "Daily async updates", "Questions welcome", "Read the pinned doc first"])}</div>
  <div class="acts">
    <div class="mem" data-rs-target="hd-members">${team.slice(1, 4).map((p) => avatar(p, 20, colorOf.get(p) as string)).join("")}${members}</div>
    <button class="hb" aria-label="Mute channel" data-rs-target="hd-mute">${icon("bellOff", 16)}</button>
    <button class="hb" aria-label="Pinned messages" data-rs-target="hd-pin">${icon("pin", 16)}</button>
    <button class="hb" aria-label="Search in channel" data-rs-target="hd-search">${icon("search", 16)}</button>
    <button class="hb" aria-label="Channel details" data-rs-target="hd-info">${icon("info", 16)}</button>
  </div>
</div>`;

  const composer = `
<div class="ch-comp">
  <div class="ch-fmt">
    <button class="fb" aria-label="Bold" data-rs-target="fmt-bold">${icon("bold", 14)}</button>
    <button class="fb" aria-label="Italic" data-rs-target="fmt-italic">${icon("italic", 14)}</button>
    <button class="fb" aria-label="Strikethrough" data-rs-target="fmt-strike">${icon("strike", 14)}</button>
    <div class="sep"></div>
    <button class="fb" aria-label="Link" data-rs-target="fmt-link">${icon("link", 14)}</button>
    <button class="fb" aria-label="Bulleted list" data-rs-target="fmt-list">${icon("alignLeft", 14)}</button>
    <button class="fb" aria-label="Code block" data-rs-target="fmt-code">${icon("terminal", 14)}</button>
  </div>
  <div class="ch-in" data-rs-target="composer-input">Message #${channel}</div>
  <div class="ch-bot">
    <button class="fb" aria-label="Attach file" data-rs-target="cb-attach">${icon("paperclip", 16)}</button>
    <button class="fb" aria-label="Emoji" data-rs-target="cb-emoji">${icon("smile", 16)}</button>
    <button class="fb" aria-label="Mention someone" data-rs-target="cb-at">${icon("at", 16)}</button>
    <button class="send" aria-label="Send" data-rs-target="cb-send">${icon("send", 15)}</button>
  </div>
</div>`;

  const content = `
<div class="ch" style="--side-w:${sideW}px">
  <div class="ch-rail">${rail}</div>
  ${sidebar}
  <div class="ch-main">${header}<div class="ch-msgs"><div class="ch-day">Today</div>${msgHtml}</div>${composer}</div>
</div>`;

  const bodyHtml = desktop({
    theme,
    appName: APP,
    menus: ["File", "Edit", "View", "Go", "Window", "Help"],
    windows: [{ title: `${channel} - ${workspaces[activeWs]}`, x: winX, y: winY, w: winW, h: winH, content, active: true }],
    rng,
  });

  // --- tasks ---------------------------------------------------------------------
  const tasks: TaskSpec[] = [];
  const hm = msgs[hoverIdx] as Msg;
  const about = `"${firstWords(hm.text)}..."`;
  const [hvId, hvLabel, hvHow] = rng.pick([
    ["reply", "Reply in thread", `Reply in a thread to ${hm.author}'s message ${about}`],
    ["react", "Add reaction", `Add a reaction to ${hm.author}'s message ${about} using its hover toolbar`],
    ["pin", "Pin message", `Pin ${hm.author}'s message ${about}`],
    ["forward", "Forward message", `Forward ${hm.author}'s message ${about}`],
    ["more", "More actions", `Open more actions for ${hm.author}'s message ${about}`],
  ] as const);
  tasks.push({ target: `hv-${hvId}`, instruction: hvHow, role: "button", label: hvLabel, relativeSpatial: true });

  const withRx = msgs.filter((m) => m.reactions.length > 0 && m.idx !== hoverIdx);
  if (withRx.length) {
    const m = rng.pick(withRx);
    const r = rng.pick(m.reactions);
    tasks.push({
      target: `rx-${m.idx}-${r.icon}`,
      instruction: `Click the ${r.name} reaction (${r.count}) on ${m.author}'s message "${firstWords(m.text)}..."`,
      role: "button",
      label: `${r.name} ${r.count}`,
      relativeSpatial: true,
    });
  }
  const withThr = msgs.filter((m) => m.replies > 0);
  if (withThr.length) {
    const m = rng.pick(withThr);
    tasks.push({
      target: `thr-${m.idx}`,
      instruction: `Open the ${m.replies} replies on the message "${firstWords(m.text, 5)}..."`,
      role: "link",
      label: `${m.replies} replies`,
      relativeSpatial: true,
    });
  }
  const otherCh = rng.pick(channels.filter((_, i) => i !== activeCh));
  tasks.push({ target: `chan-${otherCh}`, instruction: `Open the #${otherCh} channel`, role: "link", label: otherCh });
  const dm = rng.pick(dms);
  tasks.push({ target: `dm-${dm.replace(/\W/g, "")}`, instruction: `Open your direct messages with ${dm}`, role: "link", label: dm });
  const ws = rng.int(1, workspaces.length - 1);
  tasks.push({ target: `ws-${ws}`, instruction: `Switch to the ${workspaces[ws]} workspace`, role: "button", label: workspaces[ws] ?? null });

  tasks.push(
    rng.pick<TaskSpec>([
      { target: "hd-mute", instruction: `Mute #${channel}`, role: "button", label: "Mute channel" },
      { target: "hd-pin", instruction: "Show the pinned messages for this channel", role: "button", label: "Pinned messages" },
      { target: "hd-info", instruction: "Open the channel details", role: "button", label: "Channel details" },
      { target: "hd-star", instruction: `Star the #${channel} channel`, role: "button", label: "Star channel" },
      { target: "hd-search", instruction: "Search within this channel", role: "button", label: "Search in channel" },
    ]),
    rng.pick<TaskSpec>([
      { target: "cb-attach", instruction: "Attach a file to the message", role: "button", label: "Attach file" },
      { target: "cb-send", instruction: "Send the message", role: "button", label: "Send" },
      { target: "cb-at", instruction: "Mention someone in the composer", role: "button", label: "Mention someone" },
      { target: "cb-emoji", instruction: "Insert an emoji in the composer", role: "button", label: "Emoji" },
    ]),
    rng.pick<TaskSpec>([
      { target: "fmt-bold", instruction: "Turn on bold formatting in the message composer", role: "button", label: "Bold" },
      { target: "fmt-code", instruction: "Insert a code block in the message composer", role: "button", label: "Code block" },
      { target: "fmt-link", instruction: "Add a link in the message composer", role: "button", label: "Link" },
      { target: "fmt-strike", instruction: "Apply strikethrough in the message composer", role: "button", label: "Strikethrough" },
    ]),
    rng.pick<TaskSpec>([
      { target: "sec-ch-add", instruction: "Add a channel using the + next to Channels", role: "button", label: "Add channel", relativeSpatial: true },
      { target: "sec-dm-add", instruction: "Start a new direct message using the + next to Direct messages", role: "button", label: "New direct message", relativeSpatial: true },
      { target: "sec-dm-tw", instruction: "Collapse the Direct messages section", role: "button", label: "Collapse Direct messages" },
      { target: "compose", instruction: "Compose a new message", role: "button", label: "New message" },
      { target: "ws-add", instruction: "Add a workspace", role: "button", label: "Add workspace" },
      { target: "nav-mentions", instruction: "Open Mentions & reactions", role: "link", label: "Mentions & reactions" },
    ]),
  );

  return { appName: APP, bodyHtml, css: CSS, tasks, windowCount: 1, overlay: false };
}

export const chat: Scene = { id: "chat", build };
