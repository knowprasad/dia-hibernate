# Dia Hibernate

A lightweight, zero-network Chromium extension built specifically for **Dia Browser on Windows**, where multiple profiles (`Coding work`, `Free time`, `College study`) run inside a **single window** switched via **`Alt+1` / `Alt+2` / `Alt+3`**.

It puts idle tabs and hidden background profiles to sleep to save **mobile hotspot data and RAM** — **without ever closing a single tab**.

## Quick Setup in Dia (30 Seconds)

Because Dia keeps each profile (`Alt+1`, `Alt+2`, `Alt+3`) isolated, load this folder once into each of your 3 profiles:

1. Press **`Alt+1`** → type **`dia://extensions`** in the URL bar and hit Enter.
2. Turn **Developer mode** ON (top-right switch).
3. Click **Load unpacked** and choose:
   `C:\PROJECTS\DiaProfileHibernate`
4. Press **`Alt+2`** → open **`dia://extensions`** → **Load unpacked** → choose `C:\PROJECTS\DiaProfileHibernate`.
5. Press **`Alt+3`** → open **`dia://extensions`** → **Load unpacked** → choose `C:\PROJECTS\DiaProfileHibernate`.

*(Tip: Pin the crescent-moon **Dia Hibernate** icon to your toolbar in each profile for quick 1-click access.)*

## Features

- **5-Minute Default Inactivity Timer** (with `1m`, `5m`, `10m`, `15m`, `30m` presets or any custom minute value):
  - Sleeps idle background tabs in your active profile without removing them from your sidebar.
  - When you switch away from a profile via `Alt+1` / `Alt+2` / `Alt+3`, after 5 minutes that hidden profile sleeps all its tabs **and pauses its background extensions**, cutting RAM and background data down to zero.
- **Instant Wake on `Alt+1` / `Alt+2` / `Alt+3`:**
  - Switching back to a sleeping profile immediately re-enables its extensions (~50 ms) and reloads your active page *(or waits for `Enter` / click if you turn off **"Reload automatically on return"** inside **Profile & tab rules** for extra mobile data savings)*.
- **Sleep When Minimized:**
  - Optional trigger (`10 sec`, `30 sec`, `1 min`, or `5 min` after minimizing Dia). Restoring Dia from the taskbar wakes **only** your active Space while your other two profiles stay asleep.
- **One-Click Site & Extension Exceptions:**
  - Click **"Keep this site awake"** in the popup on any site you don't want put to sleep, or pick specific extensions to keep always awake under **Profile & tab rules**.
