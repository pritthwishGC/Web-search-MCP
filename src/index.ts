/**
 * Web Search MCP Server
 * 
 * A Model Context Protocol server that provides web search and scraping capabilities
 * through Serper API and ScrapingDog API integrations.
 */

import { SSEHandlerImpl } from './handlers/sse';
import { MCPHandler, parseJsonRpcRequest, createErrorResponse, JSON_RPC_ERRORS } from './handlers/mcp';
import { ToolRegistry } from './tools/registry';
import { createWebSearchTool } from './tools/web-search';
import { createScrapePageTool } from './tools/scrape-page';

export interface Env {
  SERPER_API_KEY: string;
  SCRAPINGDOG_API_KEY: string;
}

/**
 * Credential validation result
 */
export interface CredentialValidationResult {
  valid: boolean;
  missingCredentials: string[];
}

/**
 * Validates that required API credentials are present in the environment.
 * Returns a result indicating which credentials are missing.
 * 
 * @param env - Environment variables
 * @returns Validation result with list of missing credentials
 */
export function validateCredentials(env: Partial<Env>): CredentialValidationResult {
  const missingCredentials: string[] = [];
  
  if (!env.SERPER_API_KEY) {
    missingCredentials.push('SERPER_API_KEY');
  }
  
  if (!env.SCRAPINGDOG_API_KEY) {
    missingCredentials.push('SCRAPINGDOG_API_KEY');
  }
  
  return {
    valid: missingCredentials.length === 0,
    missingCredentials
  };
}

/**
 * Creates an error response for missing credentials.
 * 
 * @param missingCredentials - List of missing credential names
 * @returns Response with error details
 */
function createCredentialsErrorResponse(missingCredentials: string[]): Response {
  const errorMessage = `Missing required credentials: ${missingCredentials.join(', ')}`;
  return new Response(JSON.stringify({
    error: errorMessage,
    missingCredentials
  }), {
    status: 500,
    headers: { 'Content-Type': 'application/json' }
  });
}

/**
 * Handles health check requests.
 * 
 * @returns Response with server status
 */
function handleHealthCheck(): Response {
  return new Response(JSON.stringify({
    status: 'ok',
    server: 'web-search-mcp-server',
    version: '1.0.0'
  }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}

/**
 * Handles SSE connection requests.
 * Establishes a persistent SSE connection and sends the endpoint event.
 * 
 * @param sseHandler - SSE handler instance
 * @param request - Incoming request
 * @returns Response with SSE stream
 */
function handleSSEConnection(sseHandler: SSEHandlerImpl, request: Request): Response {
  const { session, stream } = sseHandler.createSession();
  
  // Get the base URL from the request to construct the message endpoint
  const url = new URL(request.url);
  const messageEndpoint = `${url.origin}/message?sessionId=${session.id}`;
  
  // Send the endpoint event to tell the client where to POST messages
  // Note: Send raw URL without JSON stringification for MCP clients
  sseHandler.sendRawEvent(session, 'endpoint', messageEndpoint);
  
  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    }
  });
}

/**
 * Handles MCP message requests.
 * Parses the JSON-RPC request and routes to the MCP handler.
 * 
 * @param mcpHandler - MCP handler instance
 * @param sseHandler - SSE handler instance
 * @param request - Incoming request
 * @returns Response with MCP result
 */
async function handleMCPMessage(
  mcpHandler: MCPHandler,
  sseHandler: SSEHandlerImpl,
  request: Request
): Promise<Response> {
  // Get session ID from query params
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('sessionId');
  
  // Parse request body
  let body: string;
  try {
    body = await request.text();
  } catch {
    const errorResponse = createErrorResponse(null, JSON_RPC_ERRORS.PARSE_ERROR, 'Failed to read request body');
    return new Response(JSON.stringify(errorResponse), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  // Parse JSON-RPC request
  const parseResult = parseJsonRpcRequest(body);
  if (!parseResult.success) {
    // If we have a session, send via SSE
    if (sessionId) {
      const session = sseHandler.getSession(sessionId);
      if (session) {
        sseHandler.sendEvent(session, 'message', parseResult.error);
      }
    }
    return new Response(JSON.stringify(parseResult.error), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  // Handle the MCP request
  const response = await mcpHandler.handleRequest(parseResult.request);
  
  // If we have a session, send via SSE
  if (sessionId) {
    const session = sseHandler.getSession(sessionId);
    if (session) {
      sseHandler.sendEvent(session, 'message', response);
    }
  }
  
  return new Response(JSON.stringify(response), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}

/**
 * Handles direct MCP POST requests (stateless HTTP transport).
 * This is the simpler transport that works well with Cloudflare Workers.
 * 
 * @param mcpHandler - MCP handler instance
 * @param request - Incoming request
 * @returns Response with MCP result
 */
async function handleDirectMCPRequest(
  mcpHandler: MCPHandler,
  request: Request
): Promise<Response> {
  // Parse request body
  let body: string;
  try {
    body = await request.text();
  } catch {
    const errorResponse = createErrorResponse(null, JSON_RPC_ERRORS.PARSE_ERROR, 'Failed to read request body');
    return new Response(JSON.stringify(errorResponse), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  // Parse JSON-RPC request
  const parseResult = parseJsonRpcRequest(body);
  if (!parseResult.success) {
    return new Response(JSON.stringify(parseResult.error), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }
  
  // Handle the MCP request
  const response = await mcpHandler.handleRequest(parseResult.request);
  
  return new Response(JSON.stringify(response), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}

/**
 * Request router that routes incoming requests to appropriate handlers.
 * 
 * Routes:
 * - GET /sse - Establish SSE connection
 * - POST /sse - Direct MCP request (stateless HTTP transport for Cloudflare Workers)
 * - POST /message - Handle MCP messages (SSE transport)
 * - GET /health - Health check endpoint
 * 
 * @param request - Incoming request
 * @param env - Environment variables
 * @param sseHandler - SSE handler instance
 * @param mcpHandler - MCP handler instance
 * @returns Response
 */
export async function routeRequest(
  request: Request,
  env: Env,
  sseHandler: SSEHandlerImpl,
  mcpHandler: MCPHandler
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  
  // Health check endpoint
  if (path === '/health' && method === 'GET') {
    return handleHealthCheck();
  }
  
  // SSE connection endpoint (GET for SSE stream, POST for direct MCP)
  if (path === '/sse') {
    if (method === 'GET') {
      return handleSSEConnection(sseHandler, request);
    }
    if (method === 'POST') {
      return handleDirectMCPRequest(mcpHandler, request);
    }
  }
  
  // Also support POST to /mcp for cleaner stateless endpoint
  if (path === '/mcp' && method === 'POST') {
    return handleDirectMCPRequest(mcpHandler, request);
  }
  
  // MCP message endpoint (for SSE transport)
  if (path === '/message' && method === 'POST') {
    return handleMCPMessage(mcpHandler, sseHandler, request);
  }
  
  // 404 for unknown routes
  return new Response(JSON.stringify({
    error: 'Not Found',
    message: `Unknown route: ${method} ${path}`
  }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' }
  });
}

/**
 * Initializes the tool registry with web_search and scrape_page tools.
 * 
 * @param env - Environment variables with API keys
 * @returns Configured ToolRegistry
 */
export function initializeToolRegistry(env: Env): ToolRegistry {
  const registry = new ToolRegistry();
  
  // Register web_search tool
  const webSearchTool = createWebSearchTool(env.SERPER_API_KEY);
  registry.register(webSearchTool);
  
  // Register scrape_page tool
  const scrapePageTool = createScrapePageTool(env.SCRAPINGDOG_API_KEY);
  registry.register(scrapePageTool);
  
  return registry;
}

// Shared instances for the worker
let sseHandler: SSEHandlerImpl | null = null;
let mcpHandler: MCPHandler | null = null;
let toolRegistry: ToolRegistry | null = null;

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Validate credentials on every request
    const credentialValidation = validateCredentials(env);
    if (!credentialValidation.valid) {
      return createCredentialsErrorResponse(credentialValidation.missingCredentials);
    }
    
    // Initialize handlers if not already done
    if (!sseHandler) {
      sseHandler = new SSEHandlerImpl();
    }
    
    if (!toolRegistry) {
      toolRegistry = initializeToolRegistry(env);
    }
    
    if (!mcpHandler) {
      mcpHandler = new MCPHandler(toolRegistry);
    }
    
    // Route the request
    return routeRequest(request, env, sseHandler, mcpHandler);
  },
};
