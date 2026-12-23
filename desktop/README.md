# Heliocentric Orrery — Windows Desktop App

There are two ways to run Heliocentric Orrery as a standalone desktop app on a Windows PC:

## Option 1: Instant install (no build tools required)

1. Open the app URL in **Microsoft Edge** or **Google Chrome**.
2. Click the **Install** button in the top bar (or open the browser menu and choose **Apps → Install this site as an app**).
3. It gets its own window, taskbar/Start Menu icon, and works completely offline.

## Option 2: True standalone Windows `.exe` (100% independent, zero browser needed)

This folder packages the entire app into self-contained Windows executables using Electron.

### Requirements on your Windows PC
- [Node.js](https://nodejs.org/) (LTS)

### Build steps
1. Export or download this project folder to your PC.
2. Double-click **`desktop\build-windows.bat`**.
3. Wait a minute for it to finish. You'll find two ready-to-run executables in `desktop\release\`:
   - **`Heliocentric-Orrery-Portable.exe`** — single file you can run from anywhere (even a USB stick) with no installation.
   - **`Heliocentric-Orrery-Setup.exe`** — standard Windows installer that adds Desktop and Start Menu shortcuts.

### Controls
- **F11** toggles fullscreen mode.
- **Space** pauses/resumes real time.
- **N** jumps back to current UTC time.
- **1–9** jumps directly to a planet; **Esc** resets the view.
