# Dia Hibernate

**Put idle tabs and hidden background profiles (`Alt+1` / `Alt+2` / `Alt+3`) to sleep in Dia Browser — save mobile data and gigabytes of RAM without ever closing a single tab.**

*(Also works great on **Arc, Google Chrome, Brave, Microsoft Edge, and Vivaldi**!)*

![Dia Hibernate Preview](assets/preview.png)

---

## Why Standard Tab Sleepers Miss Half the Problem in Dia

In **Dia Browser**, multiple profiles run as **Spaces inside a single browser window** (`Alt+1`, `Alt+2`, `Alt+3`):
1. Switching away from a profile with `Alt+2` does **not** close or minimize it — all of your profiles stay mounted in RAM simultaneously.
2. **Extensions never sleep** in hidden profiles (15–20 extensions across 3 profiles easily burn 450–650 MB of RAM and poll the network in the background).
3. Each hidden Space keeps its **last-selected active tab** (`tab.active = true`) alive, and Chromium's built-in Memory Saver skips tabs with active WebSockets, feeds, or media hooks.

**Dia Hibernate** detects actual Space visibility (`document.visibilityState`), puts idle tabs to sleep, dims sleeping tab icons (`☾`), parks hidden Spaces' active tabs on a zero-byte offline card, and **pauses background extensions in hidden profiles** — waking everything back up in ~50 ms the instant you press `Alt+1` / `Alt+2` / `Alt+3`.

---

## Install in 30 Seconds (No Coding Required)

1. Download **`DiaHibernate.zip`** from [**Releases**](https://github.com/knowprasad/dia-hibernate/releases) and extract it to a permanent folder (e.g., `C:\DiaHibernate` or `Documents\DiaHibernate`) — **or** clone this repository:
   ```powershell
   git clone https://github.com/knowprasad/dia-hibernate.git
   ```
   *(Important: Keep this folder where you extract it — Dia loads the extension directly from there.)*
2. In Dia, open **`dia://extensions`** (or **`chrome://extensions`** in Chrome/Brave/Edge/Arc).
3. Turn **Developer mode** ON (top-right switch).
4. Click **Load unpacked** and select your `DiaHibernate` folder.
5. **Using multiple profiles (`Alt+1`, `Alt+2`, `Alt+3`)?** Switch to each profile and click **Load unpacked** → select the same folder once per profile so each profile manages itself automatically.
6. Pin the crescent-moon **Dia Hibernate** icon to your toolbar for 1-click controls.

---

## Features at a Glance

- **5-Minute Default Sleep Timer** (`1m` · `5m` · `10m` · `15m` · `30m` presets or any custom `1–240` min value per profile).
- **Arc-Style Visual Dimming (`☾`):** Grays out and dims sleeping tab favicons + prefixes titles with `☾` using **0 extra bytes of network traffic**, restoring full color automatically when clicked.
- **Full Background Profile Hibernation:** Pauses other extensions and sleeps the active tab in hidden `Alt+1/2/3` Spaces; automatically restores extensions *before* reloading your page when you return.
- **Sleep When Minimized:** Optional trigger (`10s` / `30s` / `1m` / `5m` delay) when minimizing the browser. Restoring from the taskbar wakes **only** your visible profile while other profiles stay asleep.
- **Extra Hotspot Data-Saver Mode:** Turn off *Reload automatically on return* under **Profile & tab rules** so switching Spaces won't reload heavy pages until you press `Enter` or click **Wake & open page**.
- **Smart Protections:** Never closes tabs, protects tabs playing audio/calls by default, and includes a 1-click **Keep this site awake** button + per-extension exclusions.

---

## Toolbar Badge Guide

| Badge | Meaning |
|---|---|
| **`6`** (number) | `6` tabs in this profile are currently asleep (0 data, ~0 RAM) |
| **`ZZZ`** | Entire profile is asleep (tabs + background extensions paused) |
| **`OFF`** | Automatic sleeping is paused for this profile |
| *(blank)* | All loaded tabs in this profile are currently awake |

---

## FAQ

**Does "discard" / sleeping close my tabs?**  
**Never.** Every tab stays in its exact slot in your sidebar with its title, icon, and back/forward history intact — it simply unloads the background memory process and cuts open network sockets until you click it again.

**Why does Dia Hibernate say `8` tabs when I see `22` tabs in my Dia sidebar?**  
Dia keeps older sidebar tabs in a lightweight native database (`tabs.db`) without loading them into Chromium until you click them. Those other ~14 tabs are **already completely unloaded** (0 RAM, 0 data). Dia Hibernate counts and manages the live tabs actually loaded in memory.

## License

[MIT](LICENSE)
