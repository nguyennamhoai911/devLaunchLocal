# DevLaunch Console Upgrade Spec for AI Coding Workflows

## Goal

Upgrade the DevLaunch console from a simple real-time log viewer into a lightweight **AI-friendly debugging console**.

The console must help both the developer and AI coding assistants understand:

* What command was executed.
* Where it was executed.
* Who triggered it: user, AI/MCP, auto-start, group action.
* Which run/session the logs belong to.
* Why the process failed.
* What context should be copied and pasted into an AI coding assistant.

The implementation must remain lightweight. Do not add polling, heavy background scans, unlimited logs, or full environment dumps.

---

## Important Repo Context

This repo is an Electron app.

Do not assume React or `LogViewer.jsx` exists unless the repo has been refactored. In the current structure, the main console UI and client-side logic are in `index.html`, while process management is in `service-manager.js`, Electron IPC handlers are in `main.js`, preload APIs are in `preload.js`, and MCP tools are in `mcp-handler.js`.

Before editing, inspect these files:

* `index.html`
* `service-manager.js`
* `main.js`
* `preload.js`
* `mcp-handler.js`
* `package.json`

Avoid large architectural rewrites. Keep the change focused and compatible with the current app.

---

# Features to Implement

## 1. Execution Context Banner

Add a compact execution context panel at the top of the console drawer.

It should show metadata for the currently selected service and latest run.

Recommended fields:

```txt
Service: dev-api
Run: #12
Trigger: User / MCP / Auto-start / Group action
Configured Command: npm run dev
Effective Command: npm.cmd run dev
CWD: C:\projects\my-app
PID: 18432
Started: 14:48:02
Status: running / stopped / error
Exit Code: 0 / 1 / unknown
```

### UX requirements

The banner should be visible when console is open.

It can be collapsible if it takes too much space.

Add quick actions:

```txt
[Copy AI Context] [Copy Logs] [Show Errors] [Clear View] [Open Folder] [×]
```

Button meanings:

* `Copy AI Context`: copy service metadata, run metadata, last logs, and error summary as Markdown.
* `Copy Logs`: copy visible/raw logs only.
* `Show Errors`: toggle between full logs and error/warning-only logs.
* `Clear View`: clear the visible console view only.
* `Open Folder`: open the service working directory.
* `×`: close the console drawer only.

Do not make `Clear View` stop services or delete persisted logs.

---

## 2. Run Session Dividers

Every time a service starts or restarts, insert a visible divider into the log stream.

Example:

```txt
──────────── RUN #12 · START · User · npm run dev · 14:48:02 ────────────
```

When the process exits, insert an exit divider:

```txt
──────────── RUN #12 · EXIT code 1 · duration 14s · 14:48:16 ────────────
```

For restart:

```txt
──────────── RUN #13 · RESTART · AI via MCP · 14:49:20 ────────────
```

### Requirements

Each service should maintain its own `runId`.

Each new start/restart increments the run ID for that service.

Logs should include `runId` where possible.

Do not clear previous logs automatically. Dividers are used to visually separate old and new runs.

---

## 3. Trigger Source Tracking

Track who or what triggered the action.

Supported trigger values:

```txt
user:start
user:restart
user:stop
user:group-start
user:group-stop
auto-restore
mcp:start_service
mcp:restart_service
mcp:stop_service
mcp:add_service
mcp:delete_service
system
```

When triggered by MCP, log an audit line into the service log when possible:

```txt
[devLaunch] 🤖 Restarted by AI via MCP · 14:49:20
```

When triggered by user:

```txt
[devLaunch] 👤 Started by User · 14:48:02
```

### Requirements

MCP actions should be visually distinguishable from user actions.

Do not silently restart or stop services without recording a system/audit log entry.

If client name is available, include it:

```txt
[devLaunch] 🤖 Restarted by AI via MCP · Cursor · 14:49:20
```

If client name is not available, use:

```txt
AI via MCP
```

---

## 4. Copy AI Context

Add a button named `Copy AI Context`.

When clicked, generate a Markdown string ready to paste into Cursor, Claude, Windsurf, GitHub Copilot Workspace, or ChatGPT.

Example output:

```md
# DevLaunch Debug Context

## Service
Name: dev-api
Project: Backend
Status: error
Local URL: http://localhost:3000
Network URL: -

## Execution
Run ID: 12
Trigger: mcp:restart_service
Configured Command: npm run dev
Effective Command: npm.cmd run dev
CWD: C:\projects\my-app
PID: 18432
Started At: 14:48:02
Ended At: 14:48:16
Duration: 14s
Exit Code: 1

## Error Summary
Last Error: EADDRINUSE: address already in use :::3000

## Recent User Inputs
- rs
- npm run migrate

## Last 200 Log Lines
[14:48:02] [system] RUN #12 START...
[14:48:03] [info] ...
[14:48:16] [error] EADDRINUSE...
```

### Requirements

Only generate this text when the user clicks the button.

Do not generate this Markdown continuously while logs stream.

Default to the last 200 log lines.

If fewer logs exist, include all available logs.

If no logs exist, still include service metadata.

Never include full raw `process.env`.

Only include safe environment variables if implemented:

* `NODE_ENV`
* `PORT`
* `HOST`
* `VITE_*`
* `NEXT_PUBLIC_*`

Mask potentially sensitive values:

```txt
DATABASE_URL=postgres://***@localhost:5432/app
OPENAI_API_KEY=sk-***
JWT_SECRET=***
```

If safe env support is not implemented yet, show:

```txt
Env: not captured
```

---

## 5. Error Filter

Add a `Show Errors` toggle.

When enabled, only show lines that are likely important:

* `type === "error"`
* `type === "warn"`
* `line.isError === true`
* `line.isWarning === true`
* known error patterns

Recommended error regex:

```js
/error|fail|failed|exception|traceback|eaddrinuse|econnrefused|cannot find module|module not found|syntaxerror|typeerror|referenceerror|compilation failed|build failed/i
```

Recommended warning regex:

```js
/warn|warning|deprecated/i
```

### Performance requirement

Do error classification once when a log line is appended.

Do not repeatedly regex-scan every log line on every render.

Each log line can store:

```js
{
  time,
  type,
  text,
  runId,
  isError,
  isWarning,
  isSystem,
  source
}
```

---

## 6. Port Conflict Helper

Detect common port conflict errors such as:

```txt
EADDRINUSE
address already in use
listen EADDRINUSE
port 3000 already in use
```

When detected, show a non-intrusive hint in the console:

```txt
Port conflict detected on port 3000.
[Inspect Port] [Kill Process on Port 3000]
```

### Requirements

Do not run `netstat` continuously.

Only inspect the port when:

1. A port conflict error is detected, or
2. The user clicks `Inspect Port`, or
3. The user clicks `Kill Process on Port`.

Before killing a port, ask for confirmation:

```txt
Kill process using port 3000? This may stop another app.
```

If MCP support is added for killing ports, make it approval-based or safe by default.

---

# Data Model Recommendation

In `service-manager.js`, each running service process should maintain something similar to:

```js
this.processes[service.id] = {
  proc: null,
  logs: [],
  runContext: {
    runId,
    serviceId: service.id,
    serviceName: service.name,
    project: service.project,
    configuredCmd: service.cmd,
    effectiveCmd,
    cwd,
    pid: null,
    trigger,
    startedAt,
    endedAt: null,
    exitCode: null,
    durationMs: null,
    status: "starting"
  },
  userInputs: []
};
```

Also keep lightweight history for recently ended runs if needed:

```js
this.runHistory = {
  [serviceId]: [
    {
      runContext,
      logsTail
    }
  ]
};
```

Keep only the last 5 to 20 runs per service.

Do not store unlimited history.

---

# Implementation Guidance

## Step 1: Add Run Context Creation

In `service-manager.js`, update `startService(service, options)`.

Recommended signature:

```js
startService(service, options = {})
```

Supported options:

```js
{
  trigger: "user:start",
  action: "start"
}
```

Inside `startService`:

1. Resolve configured command.
2. Resolve effective command.
3. Resolve cwd.
4. Increment run ID.
5. Create `runContext`.
6. Add a system divider log.
7. Spawn process.
8. On spawn, update PID and emit status.
9. On close, update exit metadata and add exit divider.

Do not perform expensive version checks here unless cached or explicitly needed later.

---

## Step 2: Add System Log Helper

Create a helper in `service-manager.js`:

```js
sendLog(type, text, meta = {})
```

It should:

1. Trim empty logs.
2. Classify error/warning once.
3. Attach run ID if available.
4. Push to logs.
5. Cap logs at 1000 by default.
6. Emit the log to renderer.

Example line:

```js
{
  time,
  type: "system",
  text,
  runId,
  source: "devlaunch",
  isSystem: true,
  isError: false,
  isWarning: false
}
```

Keep the current cap of 1000 logs unless a setting exists.

---

## Step 3: Update IPC

In `main.js`, pass trigger metadata.

Examples:

```js
ipcMain.handle("start-service", (_, s) => {
  serviceManager.startService(s, { trigger: "user:start", action: "start" });
  return { ok: true };
});
```

```js
ipcMain.handle("restart-service", async (_, s) => {
  await serviceManager.stopService(s.id, { trigger: "user:restart" });
  serviceManager.startService(s, { trigger: "user:restart", action: "restart" });
  return { ok: true };
});
```

For group actions, either pass `user:group-start` from the renderer or add a separate API later.

Do not break existing calls. If options are omitted, default to `system`.

---

## Step 4: Update MCP Context

In `main.js`, inside MCP context methods:

```js
startService: async (id) => {
  ...
  return serviceManager.startService(s, {
    trigger: "mcp:start_service",
    action: "start",
    clientName
  });
}
```

For restart:

```js
await serviceManager.stopService(service.id, {
  trigger: "mcp:restart_service"
});

return serviceManager.startService(service, {
  trigger: "mcp:restart_service",
  action: "restart",
  clientName
});
```

Add audit/system logs into the service log stream.

Do not only log to `console.error`.

---

## Step 5: Update Preload API

Add safe APIs if needed:

```js
getDebugContext: (id) => ipcRenderer.invoke("get-debug-context", id),
inspectPort: (port) => ipcRenderer.invoke("inspect-port", port),
killPort: (port) => ipcRenderer.invoke("kill-port", port)
```

Do not expose arbitrary shell execution to the renderer.

---

## Step 6: Update Console UI in index.html

Add:

1. Execution context banner.
2. `Copy AI Context` button.
3. `Copy Logs` button or reuse existing `Copy All`.
4. `Show Errors` toggle.
5. `Clear View`.
6. `Open Folder`.
7. Display run divider lines differently.
8. Display system/audit logs differently.

Do not re-render the whole app on every log line.

Only append to the open console if `S.logOpenId === id`.

---

## Step 7: Add MCP Tool `get_debug_context`

In `mcp-handler.js`, add a new tool:

```txt
get_debug_context
```

Input:

```json
{
  "id": 123,
  "name": "dev-api",
  "limit": 200
}
```

Output should include:

```json
{
  "service": {},
  "runContext": {},
  "recentUserInputs": [],
  "errorSummary": {},
  "logs": []
}
```

The text response should be Markdown or readable plain text.

The `structuredContent` should contain the raw object.

Do not remove or break `get_service_logs`.

---

# Performance Rules

## Hard Rules

Do not add polling.

Do not run `netstat` continuously.

Do not run `git`, `node -v`, `npm -v`, or package manager commands on every log line.

Do not write logs to disk synchronously on every line.

Do not store unlimited logs.

Do not dump full `process.env`.

Do not re-render the full service list for every log line.

Do not introduce a framework rewrite.

---

## Lightweight Defaults

Use these defaults:

```txt
Max logs per running service: 1000 lines
Copy AI Context log tail: 200 lines
Run history per service: max 10 runs
Port inspection: only on demand or after port conflict detection
Error classification: once per appended line
Disk persistence: none initially, or batch/throttled if added later
```

---

## Rendering Optimization

When log line arrives:

1. Store it in memory.
2. If console is closed, do not update DOM.
3. If console is open for another service, do not update DOM.
4. If console is open for the same service, append only the new line.
5. Do not rebuild the full `logBody` unless switching filters or opening a service log.

When `Show Errors` is toggled:

1. Rebuild only the console log body.
2. Filter from stored logs.
3. Do not re-render all service cards.

---

## File I/O Optimization

If run history is persisted later:

Preferred:

```txt
Buffer logs in memory.
Flush every 2–5 seconds or on process exit.
Keep only last N run files.
```

Avoid:

```txt
fs.writeFileSync() per log line.
Unbounded log files.
Saving full logs for every service forever.
```

---

# Testing Instructions

The AI coding agent must test the implementation before finishing.

## 1. Basic App Test

Run:

```bash
npm install
npm start
```

Expected:

* App opens.
* Existing services load.
* Console drawer still opens.
* No startup crash.
* No broken preload/IPC errors in DevTools.

---

## 2. Start Service Test

Create or use a service:

```txt
Name: Test App
Project: Test
Command: node -e "console.log('hello'); setTimeout(()=>console.log('done'), 1000)"
Directory: any valid directory
```

Start it.

Expected:

* Console shows run divider.
* Execution banner shows command, cwd, PID, run ID, trigger.
* Logs appear.
* Exit divider appears after completion.
* App does not freeze.

---

## 3. Error Detection Test

Use this command:

```bash
node -e "console.error('ERROR: test failure'); process.exit(1)"
```

Expected:

* Log line is marked as error.
* `Show Errors` displays the error line.
* Exit code shows `1`.
* `Copy AI Context` includes the error summary and recent logs.

---

## 4. Restart Divider Test

Use a long-running command:

```bash
node -e "setInterval(()=>console.log('tick '+Date.now()), 1000)"
```

Start service, then restart it.

Expected:

* First run has `RUN #1`.
* Restart creates `RUN #2`.
* Logs are visually separated.
* Trigger says user restart.
* Old logs are not mixed without separator.

---

## 5. Terminal Input Test

Use:

```bash
node -e "process.stdin.on('data', d => console.log('input:' + d.toString().trim())); setInterval(()=>{}, 1000)"
```

Open console, type:

```txt
hello
```

Expected:

* Console shows user input line.
* Process prints `input:hello`.
* `Copy AI Context` includes recent user inputs.

---

## 6. Copy Buttons Test

Test each button:

### Copy AI Context

Expected copied content includes:

* Service name
* Project
* Status
* Run ID
* Trigger
* Configured command
* Effective command
* CWD
* PID if available
* Exit code if available
* Last logs

### Copy Logs

Expected:

* Copies raw visible logs.
* Does not include metadata banner unless intentionally included.

### Clear View

Expected:

* Clears visible console body.
* Does not stop service.
* Does not delete actual process logs unless intentionally documented.

### Open Folder

Expected:

* Opens the configured working directory.
* If directory is missing, show a toast/warning instead of crashing.

---

## 7. Port Conflict Test

Use two services that try to listen on the same port.

Example command:

```bash
node -e "require('http').createServer((req,res)=>res.end('ok')).listen(3000); setInterval(()=>{},1000)"
```

Start the first service.

Start the second service with the same command.

Expected:

* Second service logs `EADDRINUSE`.
* Console detects port conflict.
* UI shows port conflict hint.
* No continuous `netstat` polling occurs.
* `Inspect Port` only runs when clicked.
* `Kill Process on Port` asks for confirmation.

---

## 8. MCP Test

Run existing MCP test if available:

```bash
npm run test:mcp
```

Also manually verify MCP tools if possible:

* `list_services`
* `start_service`
* `restart_service`
* `get_service_logs`
* `get_debug_context`

Expected:

* MCP start/restart creates audit log in service console.
* Trigger says MCP.
* `get_service_logs` still works.
* `get_debug_context` returns service metadata, run metadata, and logs.

---

## 9. Performance Test

Create a noisy service:

```bash
node -e "let i=0; setInterval(()=>console.log('line '+(++i)), 10)"
```

Run for at least 30 seconds.

Expected:

* App remains responsive.
* Memory does not grow without bound.
* Logs are capped.
* Console can still scroll.
* `Show Errors` toggle does not freeze the app.
* Closing console stops DOM updates for that console.

Then test noisy errors:

```bash
node -e "let i=0; setInterval(()=>console.error('ERROR line '+(++i)), 10)"
```

Expected:

* Error classification works.
* App still responsive.
* No heavy CPU usage from repeated full-log regex scans.

---

## 10. Regression Test

Verify existing features still work:

* Add service.
* Edit service.
* Delete service.
* Start service.
* Stop service.
* Restart service.
* Open URL.
* Auto-detect local URL.
* Open folder.
* Import/export backup.
* MCP server settings.
* Existing `Copy All` behavior if retained.
* Console input history.

---

# Acceptance Criteria

The task is complete only if all criteria below are true:

* Console shows execution context.
* Each run has a clear divider.
* Process exit shows exit code and duration.
* User-triggered and MCP-triggered actions are distinguishable.
* `Copy AI Context` produces useful Markdown.
* `Show Errors` works without repeatedly scanning logs unnecessarily.
* Port conflict detection is event-based, not polling-based.
* No full environment variable dump is exposed.
* Logs remain capped.
* No major UI lag under noisy logs.
* Existing MCP tools still work.
* New `get_debug_context` MCP tool works if implemented.
* No architectural rewrite was introduced unnecessarily.
* App starts with `npm start`.
* Existing tests or `npm run test:mcp` pass if available.

---

# Final Report Required from AI Coding Agent

After implementation, report:

1. Files changed.
2. Summary of each feature added.
3. Performance safeguards used.
4. Security safeguards for env variables.
5. Manual tests performed.
6. Commands run.
7. Any limitations or follow-up recommendations.

Do not claim success unless tests were actually run.
