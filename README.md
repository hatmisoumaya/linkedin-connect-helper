# LinkedIn Connect Helper (Manual‑Assist)

This Chrome extension assists you on **LinkedIn → My Network → Grow** by finding visible **Connect** buttons, queueing them, and (optionally) auto‑filling a note. By default, it **does not auto‑click Send**—you must review each invite and press **Send**.

> ⚠️ **Important**: Automating actions on LinkedIn may violate their policies and can result in account limitations. Use at your own risk, keep volumes low, and prioritize genuine, personalized outreach.

## Install (Developer Mode)
1. Download this folder to your computer.
2. Open **chrome://extensions**.
3. Enable **Developer mode** (top‑right).
4. Click **Load unpacked** and select the folder.
5. Navigate to: https://www.linkedin.com/mynetwork/grow

## How it works
- Click **Scan visible** to tag all currently visible **Connect** buttons and queue them.
- Adjust **Daily cap** (default 10 per session) and enter an optional note.
- Toggle **Auto‑fill note** if you want the note inserted automatically.
- Press **Start** to begin processing the queue.
- The script opens each invite dialog. If **Auto‑fill note** is on, it fills your note (≤ 300 chars).
- **You** review each invite and click **Send**. (You can enable **Auto‑click Send**—not recommended.)

## Tips
- Keep the page focused while running.
- Scroll periodically to load more suggestions; the script will auto‑scan as new cards appear.
- Keep outreach volume modest and relevant.

## Uninstall
- Go to **chrome://extensions** → Remove the extension.