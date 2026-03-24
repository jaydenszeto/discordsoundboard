/*
 * Custom Soundboard — Vencord Userplugin
 *
 * Injects a "Your Soundboard" section into Discord's soundboard picker.
 * Communicates with a local Python server (localhost:18732) for sound
 * management and audio playback through a virtual audio cable.
 *
 * DOM structure of Discord's soundboard picker:
 *   .picker (flex container)
 *   ├── .header (search bar + volume)
 *   ├── .categoryList (left icon sidebar, 48px wide)
 *   ├── .gridNoticeWrapper
 *   └── .listWrapper ← OUR TARGET (contains Favorites, Discord Sounds, etc.)
 */

import { Devs } from "@utils/constants";
import definePlugin from "@utils/types";

const SERVER = "http://localhost:18732";
const SECTION_ID = "custom-soundboard-section";
const STYLE_ID = "custom-soundboard-styles";

interface Sound {
    id: string;
    name: string;
    emoji: string;
    filename: string;
}

// ── API helpers ───────────────────────────────────────────────────

async function fetchSounds(): Promise<Sound[]> {
    try {
        const res = await fetch(`${SERVER}/api/sounds`);
        return await res.json();
    } catch {
        return [];
    }
}

async function playSound(id: string): Promise<void> {
    try {
        await fetch(`${SERVER}/api/play/${id}`, { method: "POST" });
    } catch (e) {
        console.error("[CustomSoundboard] Play failed:", e);
    }
}

// ── State ─────────────────────────────────────────────────────────

let observer: MutationObserver | null = null;
let sounds: Sound[] = [];
let refreshInterval: ReturnType<typeof setInterval> | null = null;

// ── DOM Detection ─────────────────────────────────────────────────

function findSoundScroller(): HTMLElement | null {
    // DOM structure:
    //   .picker > .listWrapper > .wrapper (position:absolute) > .scroller (overflow:scroll)
    // The scroller contains the actual sound sections (Favorites, Discord Sounds, etc.)
    // We need to inject INTO the scroller, not the listWrapper.

    const listWrapper = document.querySelector('[class*="listWrapper"]') as HTMLElement | null;
    if (!listWrapper) return null;

    // Find the absolute-positioned wrapper inside listWrapper
    for (const child of listWrapper.children) {
        if (!(child instanceof HTMLElement)) continue;
        const style = window.getComputedStyle(child);
        if (style.position === "absolute") {
            // Find the scroller inside it
            const scroller = child.querySelector('[class*="scroller"]') as HTMLElement | null;
            if (scroller) return scroller;
        }
    }

    // Fallback: any scrollable element inside listWrapper
    const scroller = listWrapper.querySelector('[class*="scroller"]') as HTMLElement | null;
    if (scroller) return scroller;

    return null;
}

function tryInject() {
    if (document.getElementById(SECTION_ID)) return;

    const scroller = findSoundScroller();
    if (!scroller) return;

    console.log("[CustomSoundboard] Found sound scroller, injecting section");

    const section = createSection();

    // Insert at the top of the scroller (before the sound list items)
    if (scroller.firstElementChild) {
        scroller.insertBefore(section, scroller.firstElementChild);
    } else {
        scroller.appendChild(section);
    }

    // The scroller uses a virtual scroll: listItems is position:absolute at top:0
    // and overlays our section. Push it down by our section's height.
    requestAnimationFrame(() => {
        const sectionHeight = section.offsetHeight;
        const listItems = scroller.querySelector('[class*="listItems"]') as HTMLElement | null;
        if (listItems) {
            listItems.style.top = sectionHeight + "px";
            console.log("[CustomSoundboard] Offset listItems by", sectionHeight, "px");
        }
    });

    console.log("[CustomSoundboard] Section injected into scroller");
}

// ── Section Builder ───────────────────────────────────────────────

function createSection(): HTMLElement {
    const section = document.createElement("div");
    section.id = SECTION_ID;

    // Header row matching Discord's style
    const header = document.createElement("div");
    header.className = "custom-sb-header";
    header.innerHTML = `
        <span class="custom-sb-header-emoji">🎵</span>
        <span class="custom-sb-header-text">Your Soundboard</span>
        <svg class="custom-sb-chevron" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z"/>
        </svg>
    `;

    const grid = document.createElement("div");
    grid.className = "custom-sb-grid";

    let collapsed = false;
    header.addEventListener("click", () => {
        collapsed = !collapsed;
        grid.style.display = collapsed ? "none" : "";
        const chevron = header.querySelector(".custom-sb-chevron") as HTMLElement;
        if (chevron) chevron.style.transform = collapsed ? "rotate(-90deg)" : "";
    });

    if (sounds.length === 0) {
        const empty = document.createElement("div");
        empty.className = "custom-sb-empty";
        empty.innerHTML = `
            <span>No custom sounds yet</span>
            <a href="${SERVER}" target="_blank" class="custom-sb-manage-link">Upload sounds ↗</a>
        `;
        grid.appendChild(empty);
    } else {
        for (const s of sounds) {
            const btn = document.createElement("button");
            btn.className = "custom-sb-sound";
            btn.title = s.name;
            btn.innerHTML = `
                <span class="custom-sb-emoji">${s.emoji}</span>
                <span class="custom-sb-name">${s.name}</span>
            `;
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                e.preventDefault();
                btn.classList.add("custom-sb-playing");
                playSound(s.id).finally(() => {
                    setTimeout(() => btn.classList.remove("custom-sb-playing"), 400);
                });
            });
            grid.appendChild(btn);
        }
    }

    section.appendChild(header);
    section.appendChild(grid);

    if (sounds.length > 0) {
        const footer = document.createElement("div");
        footer.className = "custom-sb-footer";
        footer.innerHTML = `<a href="${SERVER}" target="_blank" class="custom-sb-manage-link">Manage sounds ↗</a>`;
        section.appendChild(footer);
    }

    return section;
}

// ── Styles ────────────────────────────────────────────────────────

function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
        #${SECTION_ID} {
            padding: 12px 16px 4px;
            position: relative;
            z-index: 1;
            background: var(--background-floating, #111214);
        }

        .custom-sb-header {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 0 0 8px;
            cursor: pointer;
            user-select: none;
            color: var(--header-secondary, #949ba4);
            font-size: 12px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.02em;
        }

        .custom-sb-header:hover {
            color: var(--header-primary, #f2f3f5);
        }

        .custom-sb-header-emoji {
            font-size: 18px;
        }

        .custom-sb-header-text {
            flex: 1;
        }

        .custom-sb-chevron {
            transition: transform 0.2s;
            opacity: 0.6;
        }

        .custom-sb-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 4px;
        }

        .custom-sb-sound {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 8px 10px;
            border: none;
            border-radius: 4px;
            background: var(--background-secondary-alt, #232428);
            color: var(--text-normal, #dbdee1);
            cursor: pointer;
            font-size: 13px;
            font-family: inherit;
            transition: background 0.15s, transform 0.1s;
            overflow: hidden;
            min-width: 0;
        }

        .custom-sb-sound:hover {
            background: var(--background-modifier-hover, #393c41);
        }

        .custom-sb-sound:active,
        .custom-sb-sound.custom-sb-playing {
            transform: scale(0.95);
            background: var(--brand-experiment, #5865f2);
            color: #fff;
        }

        .custom-sb-emoji {
            font-size: 18px;
            flex-shrink: 0;
        }

        .custom-sb-name {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            min-width: 0;
        }

        .custom-sb-empty {
            grid-column: 1 / -1;
            text-align: center;
            padding: 16px 12px;
            color: var(--text-muted, #949ba4);
            font-size: 13px;
            display: flex;
            flex-direction: column;
            gap: 6px;
            align-items: center;
        }

        .custom-sb-footer {
            padding: 6px 0 2px;
            text-align: right;
        }

        .custom-sb-manage-link {
            color: var(--text-link, #00a8fc);
            font-size: 12px;
            text-decoration: none;
        }

        .custom-sb-manage-link:hover {
            text-decoration: underline;
        }
    `;
    document.head.appendChild(style);
}

// ── Plugin definition ─────────────────────────────────────────────

export default definePlugin({
    name: "CustomSoundboard",
    description: "Adds a 'Your Soundboard' section to Discord's soundboard with custom sounds played through a virtual audio cable",
    authors: [Devs.Nobody],

    async start() {
        console.log("[CustomSoundboard] Starting...");
        injectStyles();

        sounds = await fetchSounds();
        console.log(`[CustomSoundboard] Loaded ${sounds.length} sounds`);

        observer = new MutationObserver(() => {
            tryInject();
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
        });

        tryInject();

        refreshInterval = setInterval(async () => {
            if (document.getElementById(SECTION_ID)) {
                const newSounds = await fetchSounds();
                if (JSON.stringify(newSounds) !== JSON.stringify(sounds)) {
                    sounds = newSounds;
                    document.getElementById(SECTION_ID)?.remove();
                    tryInject();
                }
            }
        }, 10000);
    },

    stop() {
        console.log("[CustomSoundboard] Stopping...");
        observer?.disconnect();
        observer = null;
        if (refreshInterval) {
            clearInterval(refreshInterval);
            refreshInterval = null;
        }
        document.getElementById(SECTION_ID)?.remove();
        document.getElementById(STYLE_ID)?.remove();
    },
});
