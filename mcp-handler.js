const TOOLS = [
  {
    name: 'get_overview',
    description: 'Get a concise high-level summary of DevLaunch: running services with URLs/PIDs, errored services, recent projects, and active preferences.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'list_projects',
    description: 'List all projects with their full metadata (path, logo, color, description, tags, pinned, preferredIde, repoUrl, autoStart, collapsed, env, createdAt, lastUsedAt) and service summaries.',
    inputSchema: {
      type: 'object',
      properties: {
        pinnedOnly: { type: 'boolean', description: 'If true, only return pinned projects.' },
        tag: { type: 'string', description: 'Optional tag filter (case-insensitive).' },
        search: { type: 'string', description: 'Optional search text matching project name, description, or path.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'list_services',
    description: 'List configured services with optional filtering by project, status, or search text.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Optional project name filter (case-insensitive).' },
        status: { type: 'string', enum: ['all', 'running', 'stopped', 'error'], description: 'Optional status filter (default: all).' },
        search: { type: 'string', description: 'Optional text matching service name, command, or directory.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'start_service',
    description: 'Start a configured service by ID or Name (optionally scoped by project when multiple projects share a service name).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'The numeric ID of the service.' },
        name: { type: 'string', description: 'The name of the service (optional if ID is given).' },
        project: { type: 'string', description: 'Optional project name to disambiguate services with the same name.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'stop_service',
    description: 'Stop a running service by ID or Name (optionally scoped by project).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'The numeric ID of the service.' },
        name: { type: 'string', description: 'The name of the service (optional if ID is given).' },
        project: { type: 'string', description: 'Optional project name to disambiguate.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'restart_service',
    description: 'Restart a service by ID or Name (optionally scoped by project).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'The numeric ID of the service.' },
        name: { type: 'string', description: 'The name of the service (optional if ID is given).' },
        project: { type: 'string', description: 'Optional project name to disambiguate.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'send_service_input',
    description: 'Write a line of text/input to stdin of a running service process.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'The numeric ID of the service.' },
        name: { type: 'string', description: 'The name of the service (optional if ID is given).' },
        project: { type: 'string', description: 'Optional project name to disambiguate.' },
        input: { type: 'string', description: 'The text/command to send to stdin (newline is appended automatically).' }
      },
      required: ['input'],
      additionalProperties: false
    }
  },
  {
    name: 'get_service_logs',
    description: 'Get console logs of a service by ID or Name, with optional level and text filtering.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'The numeric ID of the service.' },
        name: { type: 'string', description: 'The name of the service (optional if ID is given).' },
        project: { type: 'string', description: 'Optional project name to disambiguate.' },
        limit: { type: 'number', description: 'Maximum number of matching log lines to return from the end (default: 100).' },
        level: { type: 'string', enum: ['all', 'error', 'warn', 'info', 'success', 'plain'], description: 'Filter logs by severity/type (default: all).' },
        search: { type: 'string', description: 'Optional case-insensitive substring filter for log lines.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'clear_service_logs',
    description: 'Clear the in-memory console log buffer of a service.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'The numeric ID of the service.' },
        name: { type: 'string', description: 'The name of the service (optional if ID is given).' },
        project: { type: 'string', description: 'Optional project name to disambiguate.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'add_service',
    description: 'Add a new service configuration to DevLaunch.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name of the service.' },
        project: { type: 'string', description: 'Project category name.' },
        cmd: { type: 'string', description: 'Command line string to run.' },
        dir: { type: 'string', description: 'CWD directory path to execute the command. Always use forward slashes (e.g., C:/projects/my-app) even on Windows.' },
        localUrl: { type: 'string', description: 'Local URL (optional).' },
        networkUrl: { type: 'string', description: 'Network URL (optional).' },
        color: { type: 'string', description: 'Hex accent color (optional, e.g. #CCFF00).' }
      },
      required: ['name', 'project', 'cmd', 'dir'],
      additionalProperties: false
    }
  },
  {
    name: 'update_service',
    description: 'Update configuration fields of an existing service (name, project, cmd, dir, localUrl, networkUrl, color).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'The numeric ID of the service.' },
        name: { type: 'string', description: 'Current service name (optional if ID is given).' },
        project: { type: 'string', description: 'Current project name to disambiguate (optional).' },
        newName: { type: 'string', description: 'New service name.' },
        newProject: { type: 'string', description: 'Move service to another project.' },
        cmd: { type: 'string', description: 'Updated command string.' },
        dir: { type: 'string', description: 'Updated CWD path (prefer forward slashes).' },
        localUrl: { type: 'string', description: 'Updated local URL.' },
        networkUrl: { type: 'string', description: 'Updated network URL.' },
        color: { type: 'string', description: 'Updated hex accent color.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'delete_service',
    description: 'Delete a service configuration from DevLaunch and stop it if running (does not delete files on disk).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'The numeric ID of the service.' },
        name: { type: 'string', description: 'The name of the service (optional if ID is given).' },
        project: { type: 'string', description: 'Optional project name to disambiguate.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'update_project',
    description: 'Configure or rename a project in DevLaunch: path, logo, color, description, tags, pinned, preferredIde, repoUrl, autoStart, collapsed, createdAt, env.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'Target project name.' },
        newName: { type: 'string', description: 'Rename the project across all its services and metadata.' },
        path: { type: 'string', description: 'Root project directory path (prefer forward slashes).' },
        logo: { type: 'string', description: 'Logo image (data:image/... base64, web URL, emoji/text, or empty string to clear).' },
        color: { type: 'string', description: 'Hex accent color for the project.' },
        syncColorToServices: { type: 'boolean', description: 'If true, also apply color to all services in this project.' },
        description: { type: 'string', description: 'Short project description or notes.' },
        tags: {
          oneOf: [
            { type: 'array', items: { type: 'string' } },
            { type: 'string' }
          ],
          description: 'Project tags as string array or comma-separated string.'
        },
        pinned: { type: 'boolean', description: 'Pin or unpin project to top of the list.' },
        preferredIde: { type: 'string', description: 'Default IDE ID for this project (see list_ides), or empty string to ask via dropdown.' },
        repoUrl: { type: 'string', description: 'Repository or documentation URL.' },
        autoStart: { type: 'boolean', description: 'Automatically start services in this project when DevLaunch launches.' },
        collapsed: { type: 'boolean', description: 'Collapse or expand project service list in UI.' },
        createdAt: { type: 'string', description: 'Project date (YYYY-MM-DD or ISO string) used for Date sorting.' },
        env: {
          oneOf: [
            { type: 'string' },
            { type: 'object', additionalProperties: { type: 'string' } }
          ],
          description: 'Project-level environment variables (KEY=VALUE multiline string or object) injected into services on start.'
        }
      },
      required: ['project'],
      additionalProperties: false
    }
  },
  {
    name: 'delete_project',
    description: 'Remove a project and its configured services from DevLaunch (stops running services first; never deletes files on disk).',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'The name of the project to remove from DevLaunch.' }
      },
      required: ['project'],
      additionalProperties: false
    }
  },
  {
    name: 'start_project',
    description: 'Start all stopped services belonging to a project.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'The name of the project.' }
      },
      required: ['project'],
      additionalProperties: false
    }
  },
  {
    name: 'stop_project',
    description: 'Stop all running services belonging to a project.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'The name of the project.' }
      },
      required: ['project'],
      additionalProperties: false
    }
  },
  {
    name: 'restart_project',
    description: 'Restart all services belonging to a project.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'The name of the project.' }
      },
      required: ['project'],
      additionalProperties: false
    }
  },
  {
    name: 'list_ides',
    description: 'List all IDEs/editors detected on the machine plus configured custom IDEs.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'open_project_ide',
    description: 'Open a project root folder in an IDE (uses project preferredIde or global defaultIde if ideId is omitted).',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'The name of the project.' },
        ideId: { type: 'string', description: 'Optional IDE ID from list_ides (or "explorer" to open folder in file manager).' }
      },
      required: ['project'],
      additionalProperties: false
    }
  },
  {
    name: 'get_app_settings',
    description: 'Read DevLaunch global UI, startup, and IDE preferences (sortBy, sortDir, defaultIde, customIdes, backupDir, mcpPort, mcpEnabled, recentCollapsed, projectsCollapsed, openAtLogin).',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    }
  },
  {
    name: 'update_app_settings',
    description: 'Update DevLaunch global preferences (sortBy, sortDir, defaultIde, customIdes, recentCollapsed, projectsCollapsed, openAtLogin).',
    inputSchema: {
      type: 'object',
      properties: {
        sortBy: { type: 'string', enum: ['custom', 'name', 'recent', 'date', 'running'], description: 'Project sort mode.' },
        sortDir: { type: 'string', enum: ['asc', 'desc'], description: 'Sort direction.' },
        defaultIde: { type: 'string', description: 'Global default IDE ID (empty string for dropdown).' },
        customIdes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              name: { type: 'string' },
              command: { type: 'string' }
            },
            required: ['name', 'command']
          },
          description: 'List of custom IDE entries.'
        },
        recentCollapsed: { type: 'boolean', description: 'Collapse or expand the Recent section in sidebar.' },
        projectsCollapsed: { type: 'boolean', description: 'Collapse or expand the Projects section in sidebar.' },
        openAtLogin: { type: 'boolean', description: 'Launch DevLaunch automatically on Windows/OS startup.' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'set_project_path',
    description: 'Set or update the root directory path of a project.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'The name of the project.' },
        path: { type: 'string', description: 'The absolute root directory path of the project. Always use forward slashes (e.g., C:/projects/my-app) even on Windows.' }
      },
      required: ['project', 'path'],
      additionalProperties: false
    }
  },
  {
    name: 'set_project_logo',
    description: 'Set or update the logo icon of a project. Can be a base64 data URL, a web URL, or a text letter/string.',
    inputSchema: {
      type: 'object',
      properties: {
        project: { type: 'string', description: 'The name of the project.' },
        logo: { type: 'string', description: 'The logo image (base64 data URL starting with data:image/, a web URL, or a text letter. Set null/empty string to reset to default).' }
      },
      required: ['project', 'logo'],
      additionalProperties: false
    }
  }
];

class McpHandler {
  constructor() {
    this.state = 'UNINITIALIZED'; // UNINITIALIZED | INITIALIZED
  }

  async handleMessage(request, context) {
    if (!request || typeof request !== 'object' || request.jsonrpc !== '2.0') {
      return {
        jsonrpc: '2.0',
        id: request ? request.id : null,
        error: { code: -32700, message: 'Parse error: invalid JSON-RPC payload' }
      };
    }

    const { id, method, params } = request;

    if (id === undefined || id === null) {
      if (method === 'notifications/initialized') {
        this.state = 'INITIALIZED';
        return null;
      }
      return null;
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (this.state === 'UNINITIALIZED') {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: (params && params.protocolVersion) || '2024-11-05',
            capabilities: {
              tools: {}
            },
            serverInfo: {
              name: 'devlaunch-mcp',
              version: '1.3.0'
            }
          }
        };
      } else {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32002, message: 'Server not initialized. Call initialize first.' }
        };
      }
    }

    try {
      switch (method) {
        case 'tools/list':
          return {
            jsonrpc: '2.0',
            id,
            result: {
              tools: TOOLS
            }
          };

        case 'tools/call':
          if (!params || typeof params !== 'object' || !params.name) {
            return {
              jsonrpc: '2.0',
              id,
              error: { code: -32602, message: 'Invalid params: name required' }
            };
          }
          return await this.callTool(id, params.name, params.arguments || {}, context);

        default:
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Method not found: ${method}` }
          };
      }
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: `Internal error: ${err.message}` }
      };
    }
  }

  async callTool(id, toolName, args, context) {
    const resolveService = async () => {
      const services = await context.listServices();
      if (args.id !== undefined && args.id !== null) {
        const s = services.find(x => Number(x.id) === Number(args.id));
        return s ? { service: s } : { error: `Service not found with ID: ${args.id}` };
      }
      if (args.name) {
        let matches = services.filter(s => s.name.toLowerCase() === String(args.name).toLowerCase());
        if (args.project) {
          matches = matches.filter(s => s.project.toLowerCase() === String(args.project).toLowerCase());
        }
        if (matches.length === 1) return { service: matches[0] };
        if (matches.length > 1) {
          const list = matches.map(m => `${m.project} / ${m.name} (id: ${m.id})`).join(', ');
          return { error: `Multiple services named '${args.name}' found. Specify 'project' or 'id': ${list}` };
        }
        return { error: `Service not found with Name: ${args.name}${args.project ? ` in project '${args.project}'` : ''}` };
      }
      return { error: 'Either id or name is required to identify a service.' };
    };

    switch (toolName) {
      case 'get_overview': {
        const overview = await context.getOverview();
        return this.toolData(id, overview, JSON.stringify(overview, null, 2));
      }

      case 'list_projects': {
        let projects = await context.listProjects();
        if (args.pinnedOnly) {
          projects = projects.filter(p => p.pinned);
        }
        if (args.tag) {
          const t = String(args.tag).toLowerCase();
          projects = projects.filter(p => (p.tags || []).some(x => x.toLowerCase() === t));
        }
        if (args.search) {
          const q = String(args.search).toLowerCase();
          projects = projects.filter(p =>
            p.name.toLowerCase().includes(q) ||
            (p.description || '').toLowerCase().includes(q) ||
            (p.path || '').toLowerCase().includes(q)
          );
        }
        return this.toolData(id, { projects }, JSON.stringify(projects, null, 2));
      }

      case 'list_services': {
        let services = await context.listServices();
        if (args.project) {
          const projLower = String(args.project).toLowerCase();
          services = services.filter(s => (s.project || '').toLowerCase() === projLower);
        }
        if (args.status && args.status !== 'all') {
          services = services.filter(s => s.status === args.status);
        }
        if (args.search) {
          const q = String(args.search).toLowerCase();
          services = services.filter(s =>
            (s.name || '').toLowerCase().includes(q) ||
            (s.cmd || '').toLowerCase().includes(q) ||
            (s.dir || '').toLowerCase().includes(q)
          );
        }
        return this.toolData(id, { services }, JSON.stringify(services, null, 2));
      }

      case 'start_service': {
        const { service, error } = await resolveService();
        if (error) return this.toolError(id, error);
        const success = await context.startService(service.id);
        if (success) {
          return this.toolSuccess(id, `Service '${service.name}' (${service.project}) started successfully.`);
        }
        return this.toolError(id, `Failed to start service '${service.name}'. It might already be running or blocked.`);
      }

      case 'stop_service': {
        const { service, error } = await resolveService();
        if (error) return this.toolError(id, error);
        await context.stopService(service.id);
        return this.toolSuccess(id, `Service '${service.name}' (${service.project}) stopped successfully.`);
      }

      case 'restart_service': {
        const { service, error } = await resolveService();
        if (error) return this.toolError(id, error);
        const success = await context.restartService(service.id);
        if (success) {
          return this.toolSuccess(id, `Service '${service.name}' (${service.project}) restarted successfully.`);
        }
        return this.toolError(id, `Failed to restart service '${service.name}'.`);
      }

      case 'send_service_input': {
        const { service, error } = await resolveService();
        if (error) return this.toolError(id, error);
        const ok = await context.sendServiceInput(service.id, args.input);
        if (ok) {
          return this.toolSuccess(id, `Input sent to '${service.name}' (${service.project}).`);
        }
        return this.toolError(id, `Cannot send input: service '${service.name}' is not running or has no writable stdin.`);
      }

      case 'get_service_logs': {
        const { service, error } = await resolveService();
        if (error) return this.toolError(id, error);
        let logs = await context.getLogs(service.id);
        if (args.level && args.level !== 'all') {
          logs = logs.filter(l => l.type === args.level);
        }
        if (args.search) {
          const q = String(args.search).toLowerCase();
          logs = logs.filter(l => (l.text || '').toLowerCase().includes(q));
        }
        const limit = Number(args.limit) || 100;
        const slicedLogs = logs.slice(-limit);
        const textLogs = slicedLogs.map(l => `[${l.time}] [${l.type}] ${l.text}`).join('\n');
        return this.toolData(id, { logs: slicedLogs }, textLogs || 'No matching logs available.');
      }

      case 'clear_service_logs': {
        const { service, error } = await resolveService();
        if (error) return this.toolError(id, error);
        const cleared = await context.clearLogs(service.id);
        return this.toolSuccess(id, cleared ? `Logs cleared for '${service.name}'.` : `No active log buffer for '${service.name}'.`);
      }

      case 'add_service': {
        const { name, project, cmd, dir, localUrl, networkUrl, color } = args;
        const newService = await context.addService({ name, project, cmd, dir, localUrl, networkUrl, color });
        if (newService) {
          return this.toolData(id, { service: newService }, `Service '${name}' added successfully with ID ${newService.id}.`);
        }
        return this.toolError(id, `Failed to add service. Duplicate name or invalid configurations.`);
      }

      case 'update_service': {
        const { service, error } = await resolveService();
        if (error) return this.toolError(id, error);
        const updated = await context.updateService(service.id, args);
        if (updated) {
          return this.toolData(id, { service: updated }, `Service '${updated.name}' updated successfully.`);
        }
        return this.toolError(id, `Failed to update service '${service.name}'.`);
      }

      case 'delete_service': {
        const { service, error } = await resolveService();
        if (error) return this.toolError(id, error);
        await context.deleteService(service.id);
        return this.toolSuccess(id, `Service '${service.name}' (${service.project}) deleted successfully.`);
      }

      case 'update_project': {
        const updated = await context.updateProject(args.project, args);
        if (updated) {
          return this.toolData(id, { project: updated }, `Project '${updated.name}' updated successfully.`);
        }
        return this.toolError(id, `Failed to update project '${args.project}'.`);
      }

      case 'delete_project': {
        const ok = await context.deleteProject(args.project);
        if (ok) {
          return this.toolSuccess(id, `Project '${args.project}' and its service configs removed from DevLaunch.`);
        }
        return this.toolError(id, `Project '${args.project}' not found or deletion denied.`);
      }

      case 'start_project': {
        const res = await context.projectAction(args.project, 'start');
        return this.toolData(id, res, `Started ${res.affected} service(s) in project '${args.project}'.`);
      }

      case 'stop_project': {
        const res = await context.projectAction(args.project, 'stop');
        return this.toolData(id, res, `Stopped ${res.affected} service(s) in project '${args.project}'.`);
      }

      case 'restart_project': {
        const res = await context.projectAction(args.project, 'restart');
        return this.toolData(id, res, `Restarted ${res.affected} service(s) in project '${args.project}'.`);
      }

      case 'list_ides': {
        const ides = await context.listIdes();
        return this.toolData(id, { ides }, JSON.stringify(ides, null, 2));
      }

      case 'open_project_ide': {
        const res = await context.openProjectIde(args.project, args.ideId);
        if (res && res.ok) {
          return this.toolSuccess(id, `Opened project '${args.project}' with ${res.name || args.ideId || 'default IDE'}.`);
        }
        return this.toolError(id, (res && res.error) || `Failed to open project '${args.project}'.`);
      }

      case 'get_app_settings': {
        const settings = await context.getAppSettings();
        return this.toolData(id, { settings }, JSON.stringify(settings, null, 2));
      }

      case 'update_app_settings': {
        const settings = await context.updateAppSettings(args);
        if (settings) {
          return this.toolData(id, { settings }, `App settings updated successfully.`);
        }
        return this.toolError(id, `Failed to update app settings.`);
      }

      case 'set_project_path': {
        const { project, path } = args;
        const success = await context.setProjectPath(project, path);
        if (success) {
          return this.toolSuccess(id, `Project path for '${project}' set to '${path}' successfully.`);
        }
        return this.toolError(id, `Failed to set project path.`);
      }

      case 'set_project_logo': {
        const { project, logo } = args;
        const success = await context.setProjectLogo(project, logo);
        if (success) {
          return this.toolSuccess(id, `Project logo for '${project}' updated successfully.`);
        }
        return this.toolError(id, `Failed to update project logo.`);
      }

      default:
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Tool not found: ${toolName}` }
        };
    }
  }

  toolData(id, structuredContent, text) {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text }],
        structuredContent,
        isError: false
      }
    };
  }

  toolSuccess(id, text) {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text }],
        isError: false
      }
    };
  }

  toolError(id, text) {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        content: [{ type: 'text', text }],
        isError: true
      }
    };
  }
}

module.exports = McpHandler;
