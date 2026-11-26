const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const KNOWN_IDES = [
  {
    id: 'antigravity',
    name: 'Antigravity',
    category: 'ai',
    color: '#CCFF00',
    short: 'AG',
    cmds: ['antigravity'],
    winPaths: [
      '{LOCALAPPDATA}/Programs/Antigravity/Antigravity.exe',
      '{LOCALAPPDATA}/Antigravity/Antigravity.exe',
      '{PROGRAMFILES}/Antigravity/Antigravity.exe',
    ],
    macApps: ['/Applications/Antigravity.app'],
  },
  {
    id: 'vscode',
    name: 'VS Code',
    category: 'editor',
    color: '#38bdf8',
    short: 'VS',
    cmds: ['code'],
    winPaths: [
      '{LOCALAPPDATA}/Programs/Microsoft VS Code/Code.exe',
      '{PROGRAMFILES}/Microsoft VS Code/Code.exe',
      '{PROGRAMFILESX86}/Microsoft VS Code/Code.exe',
    ],
    macApps: ['/Applications/Visual Studio Code.app'],
  },
  {
    id: 'vscode-insiders',
    name: 'VS Code Insiders',
    category: 'editor',
    color: '#2dd4bf',
    short: 'VSi',
    cmds: ['code-insiders'],
    winPaths: [
      '{LOCALAPPDATA}/Programs/Microsoft VS Code Insiders/Code - Insiders.exe',
      '{PROGRAMFILES}/Microsoft VS Code Insiders/Code - Insiders.exe',
    ],
    macApps: ['/Applications/Visual Studio Code - Insiders.app'],
  },
  {
    id: 'cursor',
    name: 'Cursor',
    category: 'ai',
    color: '#a78bfa',
    short: 'CU',
    cmds: ['cursor'],
    winPaths: [
      '{LOCALAPPDATA}/Programs/cursor/Cursor.exe',
      '{LOCALAPPDATA}/Cursor/Cursor.exe',
      '{PROGRAMFILES}/Cursor/Cursor.exe',
    ],
    macApps: ['/Applications/Cursor.app'],
  },
  {
    id: 'windsurf',
    name: 'Windsurf',
    category: 'ai',
    color: '#34d399',
    short: 'WS',
    cmds: ['windsurf'],
    winPaths: [
      '{LOCALAPPDATA}/Programs/windsurf/Windsurf.exe',
      '{LOCALAPPDATA}/Programs/Windsurf/Windsurf.exe',
      '{PROGRAMFILES}/Windsurf/Windsurf.exe',
    ],
    macApps: ['/Applications/Windsurf.app'],
  },
  {
    id: 'trae',
    name: 'Trae',
    category: 'ai',
    color: '#4ade80',
    short: 'TR',
    cmds: ['trae'],
    winPaths: [
      '{LOCALAPPDATA}/Programs/Trae/Trae.exe',
      '{LOCALAPPDATA}/Trae/Trae.exe',
    ],
    macApps: ['/Applications/Trae.app'],
  },
  {
    id: 'kiro',
    name: 'Kiro',
    category: 'ai',
    color: '#c084fc',
    short: 'KR',
    cmds: ['kiro'],
    winPaths: [
      '{LOCALAPPDATA}/Programs/Kiro/Kiro.exe',
      '{LOCALAPPDATA}/Kiro/Kiro.exe',
    ],
    macApps: ['/Applications/Kiro.app'],
  },
  {
    id: 'zed',
    name: 'Zed',
    category: 'editor',
    color: '#60a5fa',
    short: 'ZD',
    cmds: ['zed'],
    winPaths: [
      '{LOCALAPPDATA}/Programs/Zed/Zed.exe',
      '{LOCALAPPDATA}/Zed/Zed.exe',
    ],
    macApps: ['/Applications/Zed.app'],
  },
  {
    id: 'void',
    name: 'Void',
    category: 'ai',
    color: '#94a3b8',
    short: 'VD',
    cmds: ['void'],
    winPaths: [
      '{LOCALAPPDATA}/Programs/Void/Void.exe',
      '{PROGRAMFILES}/Void/Void.exe',
    ],
    macApps: ['/Applications/Void.app'],
  },
  {
    id: 'webstorm',
    name: 'WebStorm',
    category: 'jetbrains',
    color: '#22d3ee',
    short: 'WS',
    cmds: ['webstorm', 'webstorm64'],
    winPaths: [
      '{LOCALAPPDATA}/JetBrains/Toolbox/scripts/webstorm.cmd',
      '{PROGRAMFILES}/JetBrains/WebStorm*/bin/webstorm64.exe',
      '{LOCALAPPDATA}/Programs/WebStorm/bin/webstorm64.exe',
    ],
    macApps: ['/Applications/WebStorm.app'],
  },
  {
    id: 'idea',
    name: 'IntelliJ IDEA',
    category: 'jetbrains',
    color: '#f472b6',
    short: 'IJ',
    cmds: ['idea', 'idea64'],
    winPaths: [
      '{LOCALAPPDATA}/JetBrains/Toolbox/scripts/idea.cmd',
      '{PROGRAMFILES}/JetBrains/IntelliJ IDEA*/bin/idea64.exe',
      '{LOCALAPPDATA}/Programs/IntelliJ IDEA*/bin/idea64.exe',
    ],
    macApps: ['/Applications/IntelliJ IDEA.app'],
  },
  {
    id: 'pycharm',
    name: 'PyCharm',
    category: 'jetbrains',
    color: '#4ade80',
    short: 'PC',
    cmds: ['pycharm', 'pycharm64'],
    winPaths: [
      '{LOCALAPPDATA}/JetBrains/Toolbox/scripts/pycharm.cmd',
      '{PROGRAMFILES}/JetBrains/PyCharm*/bin/pycharm64.exe',
      '{LOCALAPPDATA}/Programs/PyCharm*/bin/pycharm64.exe',
    ],
    macApps: ['/Applications/PyCharm.app'],
  },
  {
    id: 'phpstorm',
    name: 'PhpStorm',
    category: 'jetbrains',
    color: '#c084fc',
    short: 'PS',
    cmds: ['phpstorm', 'phpstorm64'],
    winPaths: [
      '{LOCALAPPDATA}/JetBrains/Toolbox/scripts/phpstorm.cmd',
      '{PROGRAMFILES}/JetBrains/PhpStorm*/bin/phpstorm64.exe',
    ],
    macApps: ['/Applications/PhpStorm.app'],
  },
  {
    id: 'goland',
    name: 'GoLand',
    category: 'jetbrains',
    color: '#38bdf8',
    short: 'GL',
    cmds: ['goland', 'goland64'],
    winPaths: [
      '{LOCALAPPDATA}/JetBrains/Toolbox/scripts/goland.cmd',
      '{PROGRAMFILES}/JetBrains/GoLand*/bin/goland64.exe',
    ],
    macApps: ['/Applications/GoLand.app'],
  },
  {
    id: 'sublime',
    name: 'Sublime Text',
    category: 'editor',
    color: '#fb923c',
    short: 'ST',
    cmds: ['subl'],
    winPaths: [
      '{PROGRAMFILES}/Sublime Text/subl.exe',
      '{PROGRAMFILES}/Sublime Text 3/subl.exe',
    ],
    macApps: ['/Applications/Sublime Text.app'],
  },
  {
    id: 'wt',
    name: 'Windows Terminal',
    category: 'terminal',
    color: '#78787B',
    short: 'WT',
    cmds: ['wt'],
    winPaths: ['{LOCALAPPDATA}/Microsoft/WindowsApps/wt.exe'],
    macApps: [],
  },
  {
    id: 'powershell',
    name: 'PowerShell',
    category: 'terminal',
    color: '#60a5fa',
    short: 'PS',
    cmds: ['pwsh', 'powershell'],
    winPaths: [],
    macApps: [],
  },
];

function expandWinTemplate(tpl) {
  const vars = {
    LOCALAPPDATA: process.env.LOCALAPPDATA || '',
    APPDATA: process.env.APPDATA || '',
    PROGRAMFILES: process.env.ProgramFiles || 'C:\\Program Files',
    PROGRAMFILESX86: process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
    USERPROFILE: process.env.USERPROFILE || '',
  };
  let resolved = tpl.replace(/\{([A-Z0-9_]+)\}/g, (_, k) => vars[k] || '');
  resolved = path.normalize(resolved);

  // Support single wildcard segment like JetBrains/WebStorm*/bin/webstorm64.exe
  if (resolved.includes('*')) {
    const parts = resolved.split(path.sep);
    const starIdx = parts.findIndex((p) => p.includes('*'));
    if (starIdx > 0) {
      const parentDir = parts.slice(0, starIdx).join(path.sep);
      const pattern = parts[starIdx];
      const tail = parts.slice(starIdx + 1);
      try {
        if (fs.existsSync(parentDir)) {
          const prefix = pattern.replace(/\*.*$/, '').toLowerCase();
          const entries = fs.readdirSync(parentDir);
          for (const entry of entries) {
            if (entry.toLowerCase().startsWith(prefix)) {
              const candidate = path.join(parentDir, entry, ...tail);
              if (fs.existsSync(candidate)) return candidate;
            }
          }
        }
      } catch (e) {}
    }
    return null;
  }

  return fs.existsSync(resolved) ? resolved : null;
}

function findInPath(cmdName) {
  const pathEnv = process.env.PATH || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32'
    ? ['', '.exe', '.cmd', '.bat']
    : [''];

  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, cmdName + ext);
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch (e) {}
    }
  }
  return null;
}

function detectInstalledIdes(customIdes = []) {
  const detected = [];

  for (const ide of KNOWN_IDES) {
    let foundPath = null;
    let launchCmd = null;

    if (process.platform === 'win32') {
      for (const tpl of ide.winPaths || []) {
        const hit = expandWinTemplate(tpl);
        if (hit) {
          foundPath = hit;
          break;
        }
      }
      if (!foundPath) {
        for (const cmd of ide.cmds || []) {
          const hit = findInPath(cmd);
          if (hit) {
            foundPath = hit;
            launchCmd = cmd;
            break;
          }
        }
      }
    } else if (process.platform === 'darwin') {
      for (const appPath of ide.macApps || []) {
        if (fs.existsSync(appPath)) {
          foundPath = appPath;
          break;
        }
      }
      if (!foundPath) {
        for (const cmd of ide.cmds || []) {
          const hit = findInPath(cmd);
          if (hit) {
            foundPath = hit;
            launchCmd = cmd;
            break;
          }
        }
      }
    } else {
      for (const cmd of ide.cmds || []) {
        const hit = findInPath(cmd);
        if (hit) {
          foundPath = hit;
          launchCmd = cmd;
          break;
        }
      }
    }

    if (foundPath) {
      detected.push({
        id: ide.id,
        name: ide.name,
        category: ide.category,
        color: ide.color,
        short: ide.short,
        execPath: foundPath,
        cmd: launchCmd || ide.cmds[0],
        isCustom: false,
      });
    }
  }

  // Merge custom IDEs configured by user
  if (Array.isArray(customIdes)) {
    for (const c of customIdes) {
      if (!c || !c.name || !c.command) continue;
      detected.push({
        id: c.id || `custom:${c.name}`,
        name: c.name,
        category: 'custom',
        color: c.color || '#CCFF00',
        short: c.name.slice(0, 2).toUpperCase(),
        execPath: c.command,
        cmd: c.command,
        isCustom: true,
      });
    }
  }

  return detected;
}

function resolveDir(dir) {
  if (!dir) return '';
  let resolved = dir.trim().replace(/^~[/\\]?/, (process.env.USERPROFILE || process.env.HOME || '') + path.sep);
  return path.normalize(resolved);
}

function openDirectoryWithIde({ ideId, dir, customIdes = [] }) {
  const resolvedDir = resolveDir(dir);
  if (!resolvedDir || !fs.existsSync(resolvedDir)) {
    return { ok: false, error: `Directory does not exist: ${resolvedDir || dir}` };
  }

  const available = detectInstalledIdes(customIdes);
  const target = available.find((x) => x.id === ideId);
  if (!target) {
    return { ok: false, error: `IDE not found on this machine (${ideId})` };
  }

  try {
    if (target.id === 'wt') {
      spawn('wt', ['-d', resolvedDir], { detached: true, stdio: 'ignore', shell: true }).unref();
      return { ok: true, name: target.name };
    }
    if (target.id === 'powershell') {
      const psExe = target.execPath || 'powershell';
      spawn(psExe, ['-NoExit', '-Command', `Set-Location -LiteralPath '${resolvedDir.replace(/'/g, "''")}'`], {
        detached: true,
        stdio: 'ignore',
        shell: true,
      }).unref();
      return { ok: true, name: target.name };
    }

    if (process.platform === 'darwin' && target.execPath.endsWith('.app')) {
      spawn('open', ['-a', target.execPath, resolvedDir], { detached: true, stdio: 'ignore' }).unref();
      return { ok: true, name: target.name };
    }

    const execLower = (target.execPath || '').toLowerCase();
    if (execLower.endsWith('.cmd') || execLower.endsWith('.bat') || !path.isAbsolute(target.execPath)) {
      spawn(`"${target.execPath}" "${resolvedDir}"`, [], {
        detached: true,
        stdio: 'ignore',
        shell: true,
        windowsHide: true,
      }).unref();
    } else {
      spawn(target.execPath, [resolvedDir], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      }).unref();
    }
    return { ok: true, name: target.name };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  detectInstalledIdes,
  openDirectoryWithIde,
};
