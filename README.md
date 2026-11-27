<p align="center"><img src="doc/srk/icon.png" width="120" alt="SRK AgentHQ" /></p>

<h1 align="center">SRK AgentHQ</h1>
<p align="center"><b>Run a team of AI agents from one dashboard.</b><br/>
by Dr. M. Rajkumar · ShazVerse Technologies · <a href="https://shazverse.com">shazverse.com</a></p>

---

SRK AgentHQ lets you set a goal, "hire" AI agents (Claude Code, Codex, Gemini CLI, Cursor, OpenCode and more),
give them roles, budgets and tasks, and watch their work from one place — org chart, tasks, costs and history.

## Download

Go to **[Releases](../../releases/latest)**:

| App | File | What it does |
|---|---|---|
| **Windows** | `SRK-AgentHQ-Setup-x.y.z.exe` | The full app. Runs the AgentHQ server and dashboard on your laptop. |
| **Android** | `SRK-AgentHQ-x.y.z.apk` | Remote control. Opens your laptop's AgentHQ on your phone over Wi-Fi. |

## Windows app

1. Run the installer and open **SRK AgentHQ**.
2. The first launch unpacks the server and creates a private local database (1–3 minutes).
3. The dashboard opens. Follow the setup to name your organization and add your first agent.

Closing the window keeps it running in the **system tray** (so agents keep working). Right-click the tray icon for:
Open · Open in browser · **Phone access** · Restart server · Logs · Quit.

Your data stays on your laptop in `%APPDATA%\SRK AgentHQ\data`.

## Android app

1. On the laptop: tray icon → **Phone access: OFF…** → *Turn on phone access*. It shows an address like `http://192.168.1.10:3100`.
   (Phone access needs sign-in: create your account on first open, then use it on both devices. If Windows Firewall asks, allow *Private networks*.)
2. On the phone (same Wi-Fi): open **SRK AgentHQ**, tap **Find my laptop automatically** or type the address, then **Connect**.
3. Press Back on the home screen for Reload / Change laptop address.

## How it's built

| Folder | What |
|---|---|
| `ui/` | The dashboard, rebranded as SRK AgentHQ |
| `desktop/` | Windows app (Electron). Bundles the matching server and the SRK dashboard |
| `android/` | Android app (Java WebView client) |
| `.github/workflows/build-apps.yml` | Builds the `.exe` and `.apk` and publishes a Release on every push to `main` |

**Android signing (optional):** without secrets, the APK is signed with a temporary debug key, so each new build
may need the old app uninstalled first. To keep one key, add repository secrets `SRK_KEYSTORE_BASE64`,
`SRK_KEYSTORE_PASSWORD`, `SRK_KEY_ALIAS`, `SRK_KEY_PASSWORD`.

## Credits

Based on the open-source [Paperclip](https://github.com/paperclipai/paperclip) project (MIT License). See `NOTICE.md` and `LICENSE`.
The original project README is in `doc/UPSTREAM-README.md`.
