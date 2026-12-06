# How to run ITPrep in VS Code (Windows)

## 1. Install the tools (one time only)
1. **Node.js**: download the **LTS** version from https://nodejs.org and install it with the default options. You need version 22 or newer.
2. **VS Code**: download it from https://code.visualstudio.com and install it.
3. **Python** (optional): you only need it if you edit the question files later. Download it from https://www.python.org. During setup, tick **"Add python.exe to PATH"**.

To check that Node.js installed, open a new Command Prompt and type `node -v`. It should print a version such as `v22.x.x` or newer.

## 2. Unzip the project
1. Right-click `itprep-content.zip` and choose **Extract All…**. Extract it to a simple location such as `C:\Projects`.
2. You now have a folder named `C:\Projects\itprep`.

## 3. Open it in VS Code
1. Open VS Code and choose **File → Open Folder…**, then select the `itprep` folder.
2. If VS Code asks "Do you trust the authors?", click **Yes**.
3. Open a terminal with **Terminal → New Terminal** (or press Ctrl + `).

## 4. Install and start the app
Type these commands in the VS Code terminal and press Enter after each one:

```
npm install
npm run dev
```

- `npm install` downloads the libraries the app needs. It takes 1–3 minutes, and you only run it once.
- `npm run dev` starts the app and prints a link like `http://localhost:5173/`. Ctrl + click the link, or paste it into Chrome or Edge.

To stop the app, click in the terminal and press **Ctrl + C**. To start it again later, open the folder in VS Code and run `npm run dev`.

> If PowerShell says "running scripts is disabled on this system", run this command once:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`
> Type `Y`, then run the npm command again. You can also switch the terminal to Command Prompt with the **⌄** arrow next to the **+** in the terminal panel.

## 5. Editing questions (optional)
- Question Bank files are in `content-src/bank/`, one file per subject. Test Series files are in `content-src/tests/`, one file per test.
- Each question looks like this:
  ```
  Q: Question text
  A) option
  B) correct option *
  C) option
  D) option
  EXP: explanation
  ```
  The `*` marks the correct answer.
- After editing, rebuild the app's question files by running:
  ```
  python tools/build_content.py
  ```
  It must report 0 errors. Then refresh the browser.

## 6. Other commands
| Command | What it does |
|---|---|
| `npm test` | Runs the app's tests |
| `npm run build` | Builds the final site into `dist/` (this is the folder you deploy later, for example to Cloudflare) |
| `npm run preview` | Opens the built site locally to check it |

App name, exam settings and marking are in `src/config.ts`.
