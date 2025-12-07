/**
 * Local development server for MCP SSE transport
 * Run with: node server.js
 */

const http = require('http');
const { URL } = require('url');

// Load environment variables from .dev.vars
const fs = require('fs');
const path = require('path');

let env = {};
try {
  const devVars = fs.readFileSync(path.join(__dirname, '.dev.vars'), 'utf8');
  devVars.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const [key, ...valueParts] = trimmed.split('=');
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join('=').trim();
      }
    }
  });
} catch (e) {
  console.error('Warning: Could not load .dev.vars file');
}

const SERPER_API_KEY = env.SERPER_API_KEY || process.env.SERPER_API_KEY;
const SCRAPINGDOG_API_KEY = env.SCRAPINGDOG_API_KEY || process.env.SCRAPINGDOG_API_KEY;

// Session storage
const sessions = new Map();

// Generate UUID
function generateId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

// Tool definitions
const tools = [
  {
    name: 'web_search',
    description: 'Search the web using Google via Serper API',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'The search query' },
        num_results: { type: 'number', description: 'Number of results (1-100)', default: 10 },
        search_type: { type: 'string', enum: ['search', 'news', 'images'], default: 'search' }
      },
      required: ['query']
    }
  },
  {
    name: 'scrape_page',
    description: 'Extract content from a web page using ScrapingDog API',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'The URL to scrape' },
        render_js: { type: 'boolean', description: 'Enable JavaScript rendering', default: false },
        premium: { type: 'boolean', description: 'Use premium proxies', default: false }
      },
      required: ['url']
    }
  }
];

// Execute web_search tool
async function executeWebSearch(args) {
  const { query, num_results = 10, search_type = 'search' } = args;
  
  if (!query || query.trim() === '') {
    throw new Error('Query is required and cannot be empty');
  }

  const response = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': SERPER_API_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      q: query,
      num: num_results,
      type: search_type
    })
  });

  if (!response.ok) {
    throw new Error(`Serper API error: ${response.status}`);
  }

  const data = await response.json();
  const results = (data.organic || []).map(item => ({
    title: item.title,
    url: item.link,
    snippet: item.snippet,
    position: item.position
  }));

  return {
    content: [{ type: 'text', text: JSON.stringify(results, null, 2) }]
  };
}

// Execute scrape_page tool
async function executeScrapePage(args) {
  const { url, render_js = false, premium = false } = args;
  
  if (!url || !url.match(/^https?:\/\//)) {
    throw new Error('Valid HTTP/HTTPS URL is required');
  }

  const params = new URLSearchParams({
    api_key: SCRAPINGDOG_API_KEY,
    url: url,
    dynamic: render_js ? 'true' : 'false',
    premium: premium ? 'true' : 'false'
  });

  const response = await fetch(`https://api.scrapingdog.com/scrape?${params}`);

  if (!response.ok) {
    throw new Error(`ScrapingDog API error: ${response.status}`);
  }

  const html = await response.text();
  // Simple text extraction - remove HTML tags
  const content = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

  return {
    content: [{ type: 'text', text: content.substring(0, 50000) }]
  };
}

// Handle MCP request
async function handleMCPRequest(method, params, id) {
  switch (method) {
    case 'initialize':
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'web-search-mcp-server', version: '1.0.0' }
        }
      };

    case 'notifications/initialized':
      return { jsonrpc: '2.0', id, result: {} };

    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools } };

    case 'tools/call':
      try {
        const { name, arguments: args = {} } = params;
        let result;
        if (name === 'web_search') {
          result = await executeWebSearch(args);
        } else if (name === 'scrape_page') {
          result = await executeScrapePage(args);
        } else {
          throw new Error(`Unknown tool: ${name}`);
        }
        return { jsonrpc: '2.0', id, result };
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message: err.message }
        };
      }

    default:
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` }
      };
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Health check
  if (url.pathname === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', server: 'web-search-mcp-server', version: '1.0.0' }));
    return;
  }

  // SSE endpoint
  if (url.pathname === '/sse' && req.method === 'GET') {
    const sessionId = generateId();
    
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });

    // Store the response object for this session
    sessions.set(sessionId, res);

    // Send endpoint event
    const messageEndpoint = `http://127.0.0.1:8787/message?sessionId=${sessionId}`;
    res.write(`event: endpoint\ndata: ${messageEndpoint}\n\n`);

    // Keep connection alive
    const keepAlive = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 30000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sessions.delete(sessionId);
      console.log(`Session ${sessionId} closed`);
    });

    console.log(`SSE session ${sessionId} established`);
    return;
  }

  // Message endpoint
  if (url.pathname === '/message' && req.method === 'POST') {
    const sessionId = url.searchParams.get('sessionId');
    
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const request = JSON.parse(body);
        const response = await handleMCPRequest(request.method, request.params, request.id);
        
        // Send via SSE if session exists
        const session = sessions.get(sessionId);
        if (session) {
          session.write(`event: message\ndata: ${JSON.stringify(response)}\n\n`);
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(response));
      } catch (err) {
        const errorResponse = {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error' }
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(errorResponse));
      }
    });
    return;
  }

  // 404
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found', message: `Unknown route: ${req.method} ${url.pathname}` }));
});

const PORT = 8787;
server.listen(PORT, '127.0.0.1', () => {
  console.log(`MCP Server running at http://127.0.0.1:${PORT}`);
  console.log('Endpoints:');
  console.log(`  GET  /health  - Health check`);
  console.log(`  GET  /sse     - SSE connection`);
  console.log(`  POST /message - MCP messages`);
  console.log('');
  console.log('API Keys loaded:', SERPER_API_KEY ? '✓ SERPER' : '✗ SERPER', SCRAPINGDOG_API_KEY ? '✓ SCRAPINGDOG' : '✗ SCRAPINGDOG');
});
