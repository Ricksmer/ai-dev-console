# AI Dev Console (Free Mobile Chat UI)

A clean, mobile-first PWA chat interface for your free **GitHub Actions + OpenCode** cloud agents.

- **$0 forever** — hosted on free GitHub Pages, powered by GitHub Actions + OpenCode's free models (`0` Copilot credits).
- **Works when your PC is off** — control your repos from your iPhone anywhere.
- **Offline-friendly PWA** — opens offline, lets you read cached chats, and queues messages to send automatically once you're back online.

## 2-Minute Deploy to GitHub Pages

1. Create a new repo on GitHub (e.g. `Ricksmer/ai-dev-console`).
2. Push this folder:
   ```powershell
   cd D:\College\Projects\ai-dev-console
   git init
   git branch -M main
   git add .
   git commit -m "feat: initial AI Dev Console PWA"
   git remote add origin https://github.com/Ricksmer/ai-dev-console.git
   git push -u origin main
   ```
3. On GitHub → **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: **`main`** / **`/(root)`** → **Save**
4. Open **`https://ricksmer.github.io/ai-dev-console/`** in Safari on your iPhone → tap **Share → Add to Home Screen**.
5. Paste a free **Fine-grained GitHub Personal Access Token** (scoped to `Klaro-Cabatingan-Ricksmer-G1` with **Issues**, **Pull requests**, **Contents**, and **Actions** Read & Write) inside the app's Settings screen.
