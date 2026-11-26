const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, nativeImage } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const net = require('net');
const readline = require('readline');
const ServiceManager = require('./service-manager');
const McpHandler = require('./mcp-handler');
const { detectInstalledIdes, openDirectoryWithIde } = require('./ide-detector');

// ── Check Stdio MCP Mode early ────────────────────────────────────────────────
const isMcpMode = process.argv.includes('--mcp') || process.argv.includes('mcp');

if (isMcpMode) {
  runMcpCli();
} else {
  runGuiMode();
}

// ── Stdio MCP / Proxy Runner ──────────────────────────────────────────────────
function isJsonRpcPayload(chunk) {
  const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
  try {
    const obj = JSON.parse(text.trim());
    return obj && obj.jsonrpc === '2.0';
  } catch {
    return false;
  }
}

function runMcpCli() {
  const http = require('http');
  process.stderr.write('[DEBUG] runMcpCli started\n');
  const isDev = !app.isPackaged;
  const userDataPath = app.getPath('userData');
  const managerPath = isDev ? __dirname : userDataPath;
  const dataFileName = isDev ? 'services-demo.json' : 'services.json';
  const serviceManager = new ServiceManager(managerPath, dataFileName);
  const data = serviceManager.loadData();
  const port = data.mcpPort || 20263;

  process.stderr.write(`[DEBUG] Attempting proxy connection to 127.0.0.1:${port}...\n`);
  
  let fallbackTriggered = false;
  let sseRequest = null;

  const triggerFallback = () => {
    if (fallbackTriggered) return;
    fallbackTriggered = true;
    if (sseRequest) {
      try { sseRequest.destroy(); } catch (e) {}
    }
    process.stderr.write('[DEBUG] Proxy connection failed. Starting Standalone Headless Master Mode...\n');
    runStandaloneHeadless(serviceManager);
  };

  sseRequest = http.request({
    host: '127.0.0.1',
    port: port,
    path: '/sse',
    method: 'GET',
    headers: {
      'Accept': 'text/event-stream'
    },
    timeout: 1000
  }, (res) => {
    if (res.statusCode !== 200) {
      triggerFallback();
      return;
    }

    // Disable timeout once connected to allow open-ended EventSource stream
    sseRequest.setTimeout(0);
    if (res.socket) {
      res.socket.setTimeout(0);
    }

    process.stderr.write('[DEBUG] Proxy connection established with GUI instance!\n');

    let buffer = '';
    let endpoint = null;

    res.on('data', (chunk) => {
      buffer += chunk.toString();
      const parts = buffer.split('\n\n');
      buffer = parts.pop();

      for (const part of parts) {
        const lines = part.split('\n');
        let eventType = null;
        let dataVal = null;
        for (const line of lines) {
          if (line.startsWith('event: ')) {
            eventType = line.substring(7).trim();
          } else if (line.startsWith('data: ')) {
            dataVal = line.substring(6).trim();
          }
        }
        if (eventType === 'endpoint' && dataVal) {
          endpoint = dataVal;
          setupStdinBridge(endpoint, port);
        } else if (eventType === 'message' && dataVal) {
          process.stdout.write(dataVal + '\n');
        }
      }
    });

    res.on('end', () => {
      process.exit(0);
    });

    res.on('error', () => {
      process.exit(1);
    });
  });

  sseRequest.on('timeout', () => {
    triggerFallback();
  });

  sseRequest.on('error', (err) => {
    process.stderr.write(`[DEBUG] TCP connection error: ${err.message}\n`);
    triggerFallback();
  });

  sseRequest.end();
}

function setupStdinBridge(endpoint, port) {
  const http = require('http');
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    if (!line.trim()) return;

    const postReq = http.request({
      host: '127.0.0.1',
      port: port,
      path: endpoint,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(line)
      }
    }, (postRes) => {
      postRes.resume();
    });

    postReq.on('error', (err) => {
      process.stderr.write(`[MCP Proxy Error] Failed to POST message: ${err.message}\n`);
    });

    postReq.write(line);
    postReq.end();
  });
}

function runStandaloneHeadless(serviceManager) {
  process.stderr.write('[DEBUG] runStandaloneHeadless initialized\n');
  const mcpHandler = new McpHandler();

  // Stdio Purity Wrapper
  const originalStdoutWrite = process.stdout.write;
  process.stdout.write = (chunk, encoding, callback) => {
    if (isJsonRpcPayload(chunk)) {
      return originalStdoutWrite.call(process.stdout, chunk, encoding, callback);
    } else {
      return process.stderr.write(chunk, encoding, callback);
    }
  };

  // Listen to service log and status events
  serviceManager.on('log', ({ id, line }) => {
    process.stderr.write(`[Service log ${id}] [${line.type}] ${line.text}\n`);
  });

  serviceManager.on('status-change', ({ id, status, pid }) => {
    process.stderr.write(`[Service status ${id}] status: ${status} (PID: ${pid || 'N/A'})\n`);
    
    // Auto update status in services.json
    const data = serviceManager.loadData();
    const s = data.services.find(x => x.id === id);
    if (s) {
      s.status = status;
      serviceManager.saveData(data, `MCP Status Update: ${s.name} is ${status}`, true);
    }
  });

  serviceManager.on('url-detected', ({ id, local, network }) => {
    const data = serviceManager.loadData();
    const s = data.services.find(x => x.id === id);
    if (s) {
      if (local && !s.localUrl) s.localUrl = local;
      if (network && !s.networkUrl) s.networkUrl = network;
      if (local && !s.url) s.url = local;
      serviceManager.saveData(data, `URL Detected: ${s.name}`, true);
    }
  });

  // Headless context: requireApproval auto-denies mutating actions
  const context = buildMcpContext(serviceManager, { headless: true, clientLabel: 'Headless client' });

  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', async (line) => {
    try {
      const req = JSON.parse(line);
      process.stderr.write(`[MCP Audit] Headless client invoked: ${req.method}\n`);
      const resp = await mcpHandler.handleMessage(req, context);
      if (resp) {
        originalStdoutWrite.call(process.stdout, JSON.stringify(resp) + '\n');
      }
    } catch (err) {
      process.stderr.write(`[MCP Error] Failed parsing JSON-RPC line: ${err.message}\n`);
    }
  });

  // Handle clean exits on SIGINT/SIGTERM
  const handleExit = async () => {
    process.stderr.write('[MCP Server] Shutting down headless services...\n');
    await serviceManager.shutdown();
    process.exit(0);
  };
  process.on('SIGINT', handleExit);
  process.on('SIGTERM', handleExit);
}

// ── GUI Runner Mode ───────────────────────────────────────────────────────────
let serviceManager;
let mainWindow;
let tray = null;
let tcpServer = null;
let mcpClients = [];
const mcpHandler = new McpHandler();
const pendingApprovals = new Map();
let nextApprovalId = 1;
function runGuiMode() {
  const isMultiInstance = process.argv.includes('--multi') || process.argv.includes('--multi-instance') || process.env.DEVLAUNCH_MULTI === '1';
  const gotTheLock = isMultiInstance ? true : app.requestSingleInstanceLock();

  if (!gotTheLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    });
    app.whenReady().then(() => {
      const isDev = !app.isPackaged;
      const userDataPath = app.getPath('userData');
      let managerPath = userDataPath;
      let dataFileName = 'services.json';

      if (isDev) {
        managerPath = __dirname;
        dataFileName = 'services-demo.json';
        const prodFile = path.join(userDataPath, 'services.json');
        const devFile = path.join(managerPath, dataFileName);
        if (!fs.existsSync(devFile)) {
          try {
            if (fs.existsSync(prodFile)) {
              fs.copyFileSync(prodFile, devFile);
              // Update backupDir in the copied dev config to the demo path
              const content = JSON.parse(fs.readFileSync(devFile, 'utf8'));
              content.backupDir = 'c:\\code\\c2026-03-09-devLaunch\\backup_demo';
              fs.writeFileSync(devFile, JSON.stringify(content, null, 2), 'utf8');
              console.log('[Dev] Copied services.json to services-demo.json and set demo backupDir');
            } else {
              console.log('[Dev] Production services.json not found, starting with fresh services-demo.json');
            }
          } catch (err) {
            console.error('[Dev] Failed to copy services.json:', err);
          }
        }
      }

      serviceManager = new ServiceManager(managerPath, dataFileName);

      // Event handlers to communicate with renderer process
      serviceManager.on('log', ({ id, line }) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('log-line', { id, line });
        }
      });

      serviceManager.on('status-change', ({ id, status, pid }) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('status-change', { id, status, pid });
        }
        const data = serviceManager.loadData();
        const s = data.services.find(x => x.id === id);
        if (s) {
          s.status = status;
          serviceManager.saveData(data, `Status Change: ${s.name} is ${status}`, true);
        }
      });

      serviceManager.on('url-detected', ({ id, local, network }) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('url-detected', { id, local, network });
        }
        const data = serviceManager.loadData();
        const s = data.services.find(x => x.id === id);
        if (s) {
          if (local && !s.localUrl) s.localUrl = local;
          if (network && !s.networkUrl) s.networkUrl = network;
          if (local && !s.url) s.url = local;
          serviceManager.saveData(data, `URL Detected: ${s.name}`, true);
        }
      });

      serviceManager.on('services-updated', (data) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('services-updated', data);
        }
      });

      createWindow();
      startMcpHttpServer();
    });

    app.on('window-all-closed', () => app.quit());
  }
}

// ── MCP HTTP + SSE Server (Streamable HTTP Transport) ──────────────────────────
const http = require('http');

let sseServer = null;
let sseSessions = new Map();

function startMcpHttpServer() {
  const data = serviceManager.loadData();
  if (!data.mcpEnabled) {
    updateMcpStatusFrontend();
    return;
  }

  const port = data.mcpPort || 20263;
  sseServer = http.createServer((req, res) => {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (req.method === 'OPTIONS') {
      res.writeHead(200, headers);
      res.end();
      return;
    }

    if (pathname === '/sse' && req.method === 'GET') {
      const sessionId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      
      res.writeHead(200, {
        ...headers,
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      res.write(': keepalive\n\n');
      res.write(`event: endpoint\ndata: /message?sessionId=${sessionId}\n\n`);

      sseSessions.set(sessionId, res);
      updateMcpStatusFrontend();
      console.error(`[MCP Audit] SSE connection established: session ${sessionId} (IP: ${req.socket.remoteAddress})`);

      req.on('close', () => {
        sseSessions.delete(sessionId);
        updateMcpStatusFrontend();
        console.error(`[MCP Audit] SSE connection closed: session ${sessionId}`);
      });
      return;
    }

    if (pathname === '/message' && req.method === 'POST') {
      const sessionId = parsedUrl.searchParams.get('sessionId');
      const clientRes = sseSessions.get(sessionId);

      if (!clientRes) {
        res.writeHead(400, { 'Content-Type': 'text/plain', ...headers });
        res.end('Session not found or expired');
        return;
      }

      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body);
          const context = createMcpContext(req.socket.remoteAddress);
          const resp = await mcpHandler.handleMessage(payload, context);
          if (resp) {
            clientRes.write(`event: message\ndata: ${JSON.stringify(resp)}\n\n`);
          }
          res.writeHead(200, { 'Content-Type': 'text/plain', ...headers });
          res.end('OK');
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'text/plain', ...headers });
          res.end(`Invalid JSON payload: ${err.message}`);
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain', ...headers });
    res.end('Not Found');
  });

  sseServer.listen(port, '127.0.0.1', () => {
    console.error(`[MCP SSE Server] Listening on http://127.0.0.1:${port}/sse`);
    updateMcpStatusFrontend();
  });

  sseServer.on('error', (err) => {
    console.error(`[MCP SSE Server] HTTP Error: ${err.message}`);
    updateMcpStatusFrontend();
  });
}

function stopMcpHttpServer() {
  if (sseServer) {
    sseServer.close();
    sseServer = null;
  }
  for (const [sessionId, res] of sseSessions.entries()) {
    try { res.end(); } catch (e) {}
  }
  sseSessions.clear();
  updateMcpStatusFrontend();
}

function updateMcpStatusFrontend() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    const data = serviceManager.loadData();
    mainWindow.webContents.send('mcp-status-change', {
      enabled: data.mcpEnabled,
      port: data.mcpPort || 20263,
      clientsCount: sseSessions.size
    });
  }
}

function createMcpContext(clientName) {
  return buildMcpContext(serviceManager, { headless: false, clientLabel: `Client ${clientName}` });
}

function buildMcpContext(sm, { headless = false, clientLabel = 'Client' } = {}) {
  const isDenied = (action) => {
    const data = sm.loadData();
    if (headless && data.mcpRequireApproval) {
      process.stderr.write(`[MCP Audit] ${action} denied: requireApproval is enabled but running headless.\n`);
      return true;
    }
    return false;
  };

  const touchProj = (data, proj) => {
    if (!proj) return;
    if (!data.projects) data.projects = {};
    if (!data.projects[proj]) data.projects[proj] = {};
    data.projects[proj].lastUsedAt = Date.now();
  };

  return {
    getOverview: async () => {
      const data = sm.loadData();
      const projNames = [...new Set([
        ...(data.services || []).map(s => s.project),
        ...Object.keys(data.projects || {})
      ])].filter(Boolean);

      const runningServices = (data.services || [])
        .filter(s => s.status === 'running')
        .map(s => ({
          id: s.id,
          name: s.name,
          project: s.project,
          localUrl: s.localUrl || s.url || '',
          networkUrl: s.networkUrl || '',
          pid: sm.pids[s.id] || null
        }));

      const erroredServices = (data.services || [])
        .filter(s => s.status === 'error')
        .map(s => ({ id: s.id, name: s.name, project: s.project, cmd: s.cmd }));

      const recentProjects = projNames
        .map(p => ({ name: p, lastUsedAt: data.projects?.[p]?.lastUsedAt || 0, pinned: !!data.projects?.[p]?.pinned }))
        .filter(p => p.lastUsedAt > 0)
        .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
        .slice(0, 5);

      return {
        totalProjects: projNames.length,
        totalServices: (data.services || []).length,
        runningCount: runningServices.length,
        errorCount: erroredServices.length,
        runningServices,
        erroredServices,
        recentProjects,
        preferences: {
          sortBy: data.sortBy || 'custom',
          sortDir: data.sortDir || 'asc',
          defaultIde: data.defaultIde || '',
          mcpPort: data.mcpPort || 20263
        }
      };
    },

    listProjects: async () => {
      const data = sm.loadData();
      const projNames = [...new Set([
        ...(data.services || []).map(s => s.project),
        ...Object.keys(data.projects || {})
      ])].filter(Boolean);

      return projNames.map(name => {
        const meta = data.projects?.[name] || {};
        const svcs = (data.services || []).filter(s => s.project === name);
        return {
          name,
          path: meta.path || '',
          logo: meta.logo ? (meta.logo.startsWith('data:image/') ? '[base64 image]' : meta.logo) : '',
          color: meta.color || svcs[0]?.color || '#CCFF00',
          description: meta.description || '',
          tags: Array.isArray(meta.tags) ? meta.tags : [],
          pinned: !!meta.pinned,
          preferredIde: meta.preferredIde || '',
          repoUrl: meta.repoUrl || '',
          autoStart: !!meta.autoStart,
          collapsed: !!meta.collapsed,
          createdAt: meta.createdAt || '',
          lastUsedAt: meta.lastUsedAt || 0,
          hasEnv: !!(meta.env && String(meta.env).trim()),
          serviceCount: svcs.length,
          runningCount: svcs.filter(s => s.status === 'running').length,
          services: svcs.map(s => ({ id: s.id, name: s.name, status: s.status, cmd: s.cmd, localUrl: s.localUrl || s.url || '' }))
        };
      });
    },

    listServices: async () => {
      const data = sm.loadData();
      return data.services;
    },

    startService: async (id) => {
      if (isDenied('start_service')) return false;
      const data = sm.loadData();
      const s = data.services.find(x => x.id === id);
      if (!s) return false;
      touchProj(data, s.project);
      sm.saveData(data, `MCP Touch: ${s.project}`, true);
      console.error(`[MCP Audit] ${clientLabel} starting service: ${s.name}`);
      return sm.startService(s);
    },

    stopService: async (id) => {
      if (isDenied('stop_service')) return;
      const data = sm.loadData();
      const s = data.services.find(x => x.id === id);
      if (!s) return;
      console.error(`[MCP Audit] ${clientLabel} stopping service: ${s.name}`);
      await sm.stopService(id);
    },

    restartService: async (id) => {
      if (isDenied('restart_service')) return false;
      const data = sm.loadData();
      const s = data.services.find(x => x.id === id);
      if (!s) return false;
      touchProj(data, s.project);
      sm.saveData(data, `MCP Touch: ${s.project}`, true);
      console.error(`[MCP Audit] ${clientLabel} restarting service: ${s.name}`);
      return sm.restartService(s);
    },

    sendServiceInput: async (id, input) => {
      if (isDenied('send_service_input')) return false;
      console.error(`[MCP Audit] ${clientLabel} sending stdin to service ID ${id}`);
      return sm.sendInput(id, input);
    },

    getLogs: async (id) => {
      return sm.getLogs(id);
    },

    clearLogs: async (id) => {
      return sm.clearLogs(id);
    },

    addService: async (serviceData) => {
      if (isDenied('add_service')) return null;
      const data = sm.loadData();
      if (data.services.some(s => s.name === serviceData.name && s.project === serviceData.project)) {
        return null;
      }
      const newService = {
        id: sm.generateServiceId(data.services),
        name: serviceData.name,
        project: serviceData.project,
        cmd: serviceData.cmd,
        dir: serviceData.dir,
        url: serviceData.localUrl || '',
        localUrl: serviceData.localUrl || '',
        networkUrl: serviceData.networkUrl || '',
        status: 'stopped',
        color: serviceData.color || data.projects?.[serviceData.project]?.color || '#CCFF00'
      };
      data.services.push(newService);
      if (!data.projects) data.projects = {};
      if (!data.projects[serviceData.project]) {
        data.projects[serviceData.project] = {
          path: serviceData.dir,
          createdAt: new Date().toISOString().slice(0, 10)
        };
      }
      console.error(`[MCP Audit] ${clientLabel} adding service: ${serviceData.name}`);
      sm.saveData(data, `Add service ${serviceData.name}`);
      return newService;
    },

    updateService: async (id, updates) => {
      if (isDenied('update_service')) return null;
      const data = sm.loadData();
      const idx = data.services.findIndex(x => Number(x.id) === Number(id));
      if (idx === -1) return null;
      const s = data.services[idx];
      if (updates.newName !== undefined) s.name = String(updates.newName).trim() || s.name;
      if (updates.newProject !== undefined) s.project = String(updates.newProject).trim() || s.project;
      if (updates.cmd !== undefined) s.cmd = updates.cmd;
      if (updates.dir !== undefined) s.dir = updates.dir;
      if (updates.localUrl !== undefined) { s.localUrl = updates.localUrl; s.url = updates.localUrl; }
      if (updates.networkUrl !== undefined) s.networkUrl = updates.networkUrl;
      if (updates.color !== undefined) s.color = updates.color;
      console.error(`[MCP Audit] ${clientLabel} updating service: ${s.name}`);
      sm.saveData(data, `Update service ${s.name}`);
      return s;
    },

    deleteService: async (id) => {
      if (isDenied('delete_service')) return;
      const data = sm.loadData();
      const s = data.services.find(x => x.id === id);
      if (!s) return;
      console.error(`[MCP Audit] ${clientLabel} deleting service: ${s.name}`);
      await sm.deleteService(id);
    },

    updateProject: async (projectName, updates) => {
      if (isDenied('update_project')) return null;
      const data = sm.loadData();
      if (!data.projects) data.projects = {};
      let targetName = projectName;

      if (updates.newName && updates.newName.trim() && updates.newName.trim() !== projectName) {
        const nextName = updates.newName.trim();
        (data.services || []).forEach(s => {
          if (s.project === projectName) s.project = nextName;
        });
        data.projects[nextName] = { ...(data.projects[projectName] || {}), ...(data.projects[nextName] || {}) };
        delete data.projects[projectName];
        if (Array.isArray(data.projectOrder)) {
          data.projectOrder = [...new Set(data.projectOrder.map(p => (p === projectName ? nextName : p)))];
        }
        targetName = nextName;
      }

      if (!data.projects[targetName]) data.projects[targetName] = {};
      const meta = data.projects[targetName];

      if (updates.path !== undefined) meta.path = updates.path;
      if (updates.logo !== undefined) meta.logo = updates.logo || null;
      if (updates.color !== undefined) {
        meta.color = updates.color;
        if (updates.syncColorToServices) {
          (data.services || []).forEach(s => {
            if (s.project === targetName) s.color = updates.color;
          });
        }
      }
      if (updates.description !== undefined) meta.description = updates.description;
      if (updates.tags !== undefined) {
        meta.tags = Array.isArray(updates.tags)
          ? updates.tags.map(t => String(t).trim()).filter(Boolean)
          : String(updates.tags).split(',').map(t => t.trim()).filter(Boolean);
      }
      if (updates.pinned !== undefined) {
        meta.pinned = !!updates.pinned;
        if (meta.pinned) meta.pinnedAt = meta.pinnedAt || Date.now();
        else delete meta.pinnedAt;
      }
      if (updates.preferredIde !== undefined) meta.preferredIde = updates.preferredIde;
      if (updates.repoUrl !== undefined) meta.repoUrl = updates.repoUrl;
      if (updates.autoStart !== undefined) meta.autoStart = !!updates.autoStart;
      if (updates.collapsed !== undefined) meta.collapsed = !!updates.collapsed;
      if (updates.createdAt !== undefined) meta.createdAt = updates.createdAt;
      if (updates.env !== undefined) {
        if (typeof updates.env === 'string') {
          meta.env = updates.env;
        } else if (updates.env && typeof updates.env === 'object') {
          meta.env = Object.entries(updates.env).map(([k, v]) => `${k}=${v}`).join('\n');
        }
      }

      console.error(`[MCP Audit] ${clientLabel} updated project: ${targetName}`);
      sm.saveData(data, `MCP Update project ${targetName}`);
      return { name: targetName, ...meta };
    },

    deleteProject: async (projectName) => {
      if (isDenied('delete_project')) return false;
      const data = sm.loadData();
      const targetSvcs = (data.services || []).filter(s => s.project === projectName);
      const exists = targetSvcs.length > 0 || !!(data.projects && data.projects[projectName]);
      if (!exists) return false;

      for (const s of targetSvcs) {
        await sm.stopService(s.id);
      }
      data.services = (data.services || []).filter(s => s.project !== projectName);
      if (data.projects) delete data.projects[projectName];
      if (Array.isArray(data.projectOrder)) {
        data.projectOrder = data.projectOrder.filter(p => p !== projectName);
      }
      console.error(`[MCP Audit] ${clientLabel} deleted project config: ${projectName}`);
      sm.saveData(data, `MCP Delete project ${projectName}`);
      return true;
    },

    projectAction: async (projectName, action) => {
      if (isDenied(`${action}_project`)) return { project: projectName, action, affected: 0, denied: true };
      const data = sm.loadData();
      const svcs = (data.services || []).filter(s => s.project === projectName);
      let affected = 0;

      if (action === 'start' || action === 'restart') {
        touchProj(data, projectName);
        sm.saveData(data, `MCP Touch: ${projectName}`, true);
      }

      for (const s of svcs) {
        if (action === 'start' && s.status !== 'running') {
          if (sm.startService(s)) affected++;
        } else if (action === 'stop' && s.status === 'running') {
          await sm.stopService(s.id);
          affected++;
        } else if (action === 'restart') {
          await sm.restartService(s);
          affected++;
        }
      }
      console.error(`[MCP Audit] ${clientLabel} ${action} project ${projectName} (${affected} services)`);
      return { project: projectName, action, affected };
    },

    listIdes: async () => {
      const data = sm.loadData();
      return detectInstalledIdes(data.customIdes || []);
    },

    openProjectIde: async (projectName, ideId) => {
      const data = sm.loadData();
      const meta = data.projects?.[projectName] || {};
      const dir = meta.path;
      if (!dir) {
        return { ok: false, error: `Project '${projectName}' has no root path configured.` };
      }

      if (ideId === 'explorer') {
        const home = process.env.USERPROFILE || process.env.HOME || '';
        const resolved = path.normalize(dir.replace(/^~[/\\]?/, home + path.sep));
        await shell.openPath(resolved);
        return { ok: true, name: 'Explorer' };
      }

      const targetIde = ideId || meta.preferredIde || data.defaultIde;
      if (!targetIde) {
        return { ok: false, error: `No ideId specified and project '${projectName}' has no preferredIde or global defaultIde.` };
      }
      return openDirectoryWithIde({
        ideId: targetIde,
        dir,
        customIdes: data.customIdes || []
      });
    },

    getAppSettings: async () => {
      const data = sm.loadData();
      return {
        sortBy: data.sortBy || 'custom',
        sortDir: data.sortDir || 'asc',
        defaultIde: data.defaultIde || '',
        customIdes: data.customIdes || [],
        backupDir: data.backupDir || null,
        mcpEnabled: !!data.mcpEnabled,
        mcpPort: data.mcpPort || 20263,
        recentCollapsed: !!data.recentCollapsed,
        projectsCollapsed: !!data.projectsCollapsed,
        openAtLogin: getStartupEnabled()
      };
    },

    updateAppSettings: async (updates) => {
      if (isDenied('update_app_settings')) return null;
      const data = sm.loadData();
      if (updates.sortBy !== undefined) data.sortBy = updates.sortBy;
      if (updates.sortDir !== undefined) data.sortDir = updates.sortDir;
      if (updates.defaultIde !== undefined) data.defaultIde = updates.defaultIde;
      if (Array.isArray(updates.customIdes)) {
        data.customIdes = updates.customIdes.map((c, i) => ({
          id: c.id || `custom:${Date.now()}_${i}`,
          name: c.name,
          command: c.command
        }));
      }
      if (updates.recentCollapsed !== undefined) data.recentCollapsed = !!updates.recentCollapsed;
      if (updates.projectsCollapsed !== undefined) data.projectsCollapsed = !!updates.projectsCollapsed;
      if (updates.openAtLogin !== undefined) setStartupEnabled(!!updates.openAtLogin);
      sm.saveData(data, 'MCP Update App Settings', true);
      return {
        sortBy: data.sortBy,
        sortDir: data.sortDir,
        defaultIde: data.defaultIde,
        customIdes: data.customIdes,
        recentCollapsed: data.recentCollapsed,
        projectsCollapsed: data.projectsCollapsed,
        openAtLogin: getStartupEnabled()
      };
    },

    setProjectPath: async (project, projectPath) => {
      const data = sm.loadData();
      if (!data.projects) data.projects = {};
      if (!data.projects[project]) data.projects[project] = {};
      data.projects[project].path = projectPath;
      console.error(`[MCP Audit] ${clientLabel} setting project path for: ${project}`);
      sm.saveData(data, `Set project path for ${project}`);
      return true;
    },

    setProjectLogo: async (project, logo) => {
      const data = sm.loadData();
      if (!data.projects) data.projects = {};
      if (!data.projects[project]) data.projects[project] = {};
      data.projects[project].logo = logo;
      console.error(`[MCP Audit] ${clientLabel} setting project logo for: ${project}`);
      sm.saveData(data, `Set project logo for ${project}`);
      return true;
    }
  };
}

// ── Window and Tray Management ────────────────────────────────────────────────
function createWindow() {
  const resolveAsset = (rel) => {
    const p = path.join(__dirname, rel);
    if (p.includes('app.asar') && !p.includes('app.asar.unpacked')) {
      const unpacked = p.replace('app.asar', 'app.asar.unpacked');
      if (fs.existsSync(unpacked)) return unpacked;
    }
    return p;
  };
  const icoPath = resolveAsset(path.join('assets', 'icon.ico'));
  const pngPath = resolveAsset(path.join('assets', 'icon.png'));
  const iconPath = (process.platform === 'win32' && fs.existsSync(icoPath)) ? icoPath : pngPath;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#1e1e1e',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#222224',
      symbolColor: '#8e8e93',
      height: 44
    },
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const trayIcon = (process.platform === 'win32' && fs.existsSync(icoPath))
    ? nativeImage.createFromPath(icoPath)
    : nativeImage.createFromPath(pngPath).resize({ width: 16, height: 16 });
  tray = new Tray(trayIcon);
  tray.setToolTip('DevLaunch');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show DevLaunch', click: () => { mainWindow?.show(); mainWindow?.focus(); } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }
  ]));
  tray.on('click', () => {
    if (mainWindow?.isVisible()) { mainWindow.focus(); } else { mainWindow?.show(); }
  });

  mainWindow.loadFile('index.html');

  mainWindow.on('close', async (e) => {
    const runningIds = serviceManager.getRunningIds();
    if (runningIds.length > 0) {
      e.preventDefault();
      const choice = dialog.showMessageBoxSync(mainWindow, {
        type: 'question',
        buttons: ['Stop All & Quit', 'Cancel'],
        title: 'Warning',
        message: `${runningIds.length} service(s) are still running. Stop all and quit?`
      });

      if (choice === 0) {
        stopMcpHttpServer();
        await serviceManager.shutdown();
        app.exit();
      }
    } else {
      stopMcpHttpServer();
      await serviceManager.shutdown();
    }
  });
}

// ── IPC Handlers ──────────────────────────────────────────────────────────────
ipcMain.handle('load-data', () => {
  const data = serviceManager.loadData();
  const isMulti = process.argv.includes('--multi') || process.argv.includes('--multi-instance') || process.env.DEVLAUNCH_MULTI === '1';
  if (isMulti && data && data.services) {
    data.services.forEach(s => {
      s.status = 'stopped';
    });
  }
  return data;
});
ipcMain.handle('save-data', (_, data, desc, skipBackup) => { serviceManager.saveData(data, desc, skipBackup); return true; });
ipcMain.handle('start-service', (_, s) => { serviceManager.startService(s); return { ok: true }; });
ipcMain.handle('stop-service', async (_, id) => {
  await serviceManager.stopService(id);
  return { ok: true };
});
ipcMain.handle('restart-service', async (_, s) => {
  await serviceManager.stopService(s.id);
  serviceManager.startService(s);
  return { ok: true };
});
ipcMain.handle('get-logs', (_, id) => serviceManager.getLogs(id));
ipcMain.handle('get-running-ids', () => serviceManager.getRunningIds());
ipcMain.handle('send-input', (_, { id, text }) => {
  const entry = serviceManager.processes[id];
  if (entry?.proc && entry.proc.stdin) {
    entry.proc.stdin.write(text + '\n');
    return { ok: true };
  }
  return { ok: false };
});
ipcMain.handle('open-url', (_, url) => shell.openExternal(url));
ipcMain.handle('open-folder', (_, dir) => {
  if (dir) {
    let normalized = dir.replace(/\\+/g, '/').replace(/\/+/g, '/');
    if (dir.startsWith('\\\\') || dir.startsWith('//')) {
      normalized = '/' + normalized;
    }
    // Resolve home directory if present (~/)
    const resolved = normalized.replace(/^~[/\\]?/, (process.env.USERPROFILE || '') + '/');
    shell.openPath(resolved);
  }
});
ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('export-backup', async (_, data) => {
  const r = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Backup File',
    defaultPath: `devlaunch-backup-${new Date().toISOString().slice(0,10)}.json`,
    filters: [{ name: 'JSON', extensions: ['json'] }]
  });
  if (!r.canceled && r.filePath) { fs.writeFileSync(r.filePath, JSON.stringify(data, null, 2)); return { ok: true }; }
  return { ok: false };
});
ipcMain.handle('import-backup', async () => {
  const r = await dialog.showOpenDialog(mainWindow, {
    title: 'Open Backup File', filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile']
  });
  if (!r.canceled && r.filePaths.length > 0) return JSON.parse(fs.readFileSync(r.filePaths[0], 'utf-8'));
  return null;
});
ipcMain.handle('open-antigravity', async (_, dir) => {
  if (!dir) return;
  const cmd = process.platform === 'win32' ? 'cmd.exe' : 'sh';
  const args = process.platform === 'win32' ? ['/c', `antigravity "${dir}" || code "${dir}"`] : ['-c', `antigravity "${dir}" || code "${dir}"`];
  spawn(cmd, args, { shell: true });
});

ipcMain.handle('detect-ides', () => {
  const data = serviceManager.loadData();
  return detectInstalledIdes(data.customIdes || []);
});

ipcMain.handle('open-with-ide', (_, { ideId, dir }) => {
  const data = serviceManager.loadData();
  return openDirectoryWithIde({
    ideId,
    dir,
    customIdes: data.customIdes || [],
  });
});

ipcMain.handle('get-project-stats', (_, pathsByProject = {}) => {
  const result = {};
  const home = process.env.USERPROFILE || process.env.HOME || '';
  for (const [proj, rawPath] of Object.entries(pathsByProject || {})) {
    if (!rawPath || typeof rawPath !== 'string') continue;
    try {
      const resolved = path.normalize(rawPath.replace(/^~[/\\]?/, home + path.sep));
      if (fs.existsSync(resolved)) {
        const st = fs.statSync(resolved);
        result[proj] = {
          birthtimeMs: st.birthtimeMs || st.ctimeMs || st.mtimeMs,
          mtimeMs: st.mtimeMs || st.ctimeMs,
        };
      }
    } catch (e) {}
  }
  return result;
});

// MCP GUI configuration APIs
ipcMain.handle('load-mcp-config', () => {
  const data = serviceManager.loadData();
  return {
    enabled: data.mcpEnabled,
    port: data.mcpPort || 20263,
    clientsCount: sseSessions.size
  };
});

ipcMain.handle('save-mcp-config', (_, { enabled, port }) => {
  const data = serviceManager.loadData();
  const mcpChanged = data.mcpEnabled !== enabled || data.mcpPort !== port;

  data.mcpEnabled = enabled;
  data.mcpPort = Number(port) || 20263;

  serviceManager.saveData(data, 'Save MCP Config');

  if (mcpChanged) {
    stopMcpHttpServer();
    if (enabled) {
      startMcpHttpServer();
    }
  } else {
    updateMcpStatusFrontend();
  }
  return { ok: true };
});

// ── Windows / OS Startup Setting ──────────────────────────────────────────────
function getLoginItemOptions() {
  if (!app || typeof app.getPath !== 'function') return {};
  return app.isPackaged
    ? { path: process.execPath }
    : { path: process.execPath, args: [app.getAppPath()] };
}

function getStartupEnabled() {
  if (!app || typeof app.getLoginItemSettings !== 'function') return false;
  try {
    return !!app.getLoginItemSettings(getLoginItemOptions()).openAtLogin;
  } catch (e) {
    return false;
  }
}

function setStartupEnabled(enabled) {
  if (!app || typeof app.setLoginItemSettings !== 'function') {
    return { ok: false, enabled: false, error: 'Login item API unavailable' };
  }
  try {
    app.setLoginItemSettings({
      openAtLogin: !!enabled,
      ...getLoginItemOptions()
    });
    return { ok: true, enabled: getStartupEnabled() };
  } catch (e) {
    return { ok: false, enabled: getStartupEnabled(), error: e.message };
  }
}

ipcMain.handle('get-startup-setting', () => ({
  enabled: getStartupEnabled(),
  isPackaged: !!app.isPackaged
}));

ipcMain.handle('set-startup-setting', (_, enabled) => setStartupEnabled(enabled));
