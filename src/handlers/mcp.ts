/**
 * MCP Protocol Handler
 * 
 * Implements the MCP JSON-RPC protocol for tool discovery and execution.
 */

import type { ToolRegistry, ToolResult } from '../tools/registry';
import { validateSearchParams, validateScrapeParams } from '../validators';

// JSON-RPC 2.0 Error Codes
export const JSON_RPC_ERRORS = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
  TOOL_ERROR: -32000,
} as const;

export interface MCPRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params?: Record<string, unknown>;
}

export interface MCPResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: MCPError;
}

export interface MCPError {
  code: number;
  message: string;
  data?: unknown;
}

/**
 * Result of parsing a JSON-RPC request
 */
export type ParseResult = 
  | { success: true; request: MCPRequest }
  | { success: false; error: MCPResponse };

/**
 * Parses a JSON string and validates it as a JSON-RPC 2.0 request.
 * Returns appropriate error codes for parse errors (-32700) and invalid requests (-32600).
 * 
 * @param jsonString - The raw JSON string to parse
 * @returns ParseResult with either the parsed request or an error response
 */
export function parseJsonRpcRequest(jsonString: string): ParseResult {
  // Try to parse JSON
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    return {
      success: false,
      error: {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: JSON_RPC_ERRORS.PARSE_ERROR,
          message: "Parse error: Invalid JSON",
        },
      },
    };
  }

  // Validate JSON-RPC 2.0 structure
  return validateJsonRpcStructure(parsed);
}

/**
 * Validates that a parsed object conforms to JSON-RPC 2.0 request structure.
 * 
 * @param parsed - The parsed JSON object to validate
 * @returns ParseResult with either the validated request or an error response
 */
export function validateJsonRpcStructure(parsed: unknown): ParseResult {
  // Must be an object
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      success: false,
      error: {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: JSON_RPC_ERRORS.INVALID_REQUEST,
          message: "Invalid Request: Request must be an object",
        },
      },
    };
  }

  const obj = parsed as Record<string, unknown>;

  // Extract id first (may be used in error responses)
  const id = obj.id;
  const responseId = (typeof id === 'string' || typeof id === 'number') ? id : null;

  // Must have jsonrpc: "2.0"
  if (obj.jsonrpc !== "2.0") {
    return {
      success: false,
      error: {
        jsonrpc: "2.0",
        id: responseId,
        error: {
          code: JSON_RPC_ERRORS.INVALID_REQUEST,
          message: "Invalid Request: Missing or invalid jsonrpc version (must be \"2.0\")",
        },
      },
    };
  }

  // Must have id (string or number)
  if (typeof id !== 'string' && typeof id !== 'number') {
    return {
      success: false,
      error: {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: JSON_RPC_ERRORS.INVALID_REQUEST,
          message: "Invalid Request: Missing or invalid id (must be string or number)",
        },
      },
    };
  }

  // Must have method (string)
  if (typeof obj.method !== 'string') {
    return {
      success: false,
      error: {
        jsonrpc: "2.0",
        id: responseId,
        error: {
          code: JSON_RPC_ERRORS.INVALID_REQUEST,
          message: "Invalid Request: Missing or invalid method (must be string)",
        },
      },
    };
  }

  // params is optional, but if present must be object
  if (obj.params !== undefined && (typeof obj.params !== 'object' || obj.params === null || Array.isArray(obj.params))) {
    return {
      success: false,
      error: {
        jsonrpc: "2.0",
        id: responseId,
        error: {
          code: JSON_RPC_ERRORS.INVALID_REQUEST,
          message: "Invalid Request: params must be an object if provided",
        },
      },
    };
  }

  return {
    success: true,
    request: {
      jsonrpc: "2.0",
      id: id as string | number,
      method: obj.method,
      params: obj.params as Record<string, unknown> | undefined,
    },
  };
}

/**
 * Creates a JSON-RPC error response.
 * 
 * @param id - Request ID (null if unknown)
 * @param code - Error code
 * @param message - Error message
 * @param data - Optional additional error data
 * @returns MCPResponse with error
 */
export function createErrorResponse(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown
): MCPResponse {
  return {
    jsonrpc: "2.0",
    id,
    error: {
      code,
      message,
      ...(data !== undefined && { data }),
    },
  };
}

/**
 * Creates a JSON-RPC success response.
 * 
 * @param id - Request ID
 * @param result - Result data
 * @returns MCPResponse with result
 */
export function createSuccessResponse(
  id: string | number,
  result: unknown
): MCPResponse {
  return {
    jsonrpc: "2.0",
    id,
    result,
  };
}

/**
 * Server information for MCP initialize response
 */
export interface ServerInfo {
  name: string;
  version: string;
}

/**
 * Server capabilities for MCP initialize response
 */
export interface ServerCapabilities {
  tools?: Record<string, unknown>;
}

/**
 * Initialize result returned by the initialize handler
 */
export interface InitializeResult {
  protocolVersion: string;
  capabilities: ServerCapabilities;
  serverInfo: ServerInfo;
}

/**
 * Tool definition for tools/list response
 */
export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

/**
 * Tools list result
 */
export interface ToolsListResult {
  tools: ToolDefinition[];
}

/**
 * Tool call parameters
 */
export interface ToolCallParams {
  name: string;
  arguments?: Record<string, unknown>;
}

/**
 * MCP Protocol Handler class
 * Handles MCP JSON-RPC protocol messages for tool discovery and execution.
 */
export class MCPHandler {
  private toolRegistry: ToolRegistry;
  private serverInfo: ServerInfo;

  constructor(toolRegistry: ToolRegistry, serverInfo?: Partial<ServerInfo>) {
    this.toolRegistry = toolRegistry;
    this.serverInfo = {
      name: serverInfo?.name ?? 'web-search-mcp-server',
      version: serverInfo?.version ?? '1.0.0',
    };
  }

  /**
   * Handles the initialize request.
   * Returns server info and capabilities including tools list.
   * 
   * @returns InitializeResult with server capabilities
   */
  handleInitialize(): InitializeResult {
    return {
      protocolVersion: '2024-11-05',
      capabilities: {
        tools: {},
      },
      serverInfo: this.serverInfo,
    };
  }

  /**
   * Handles the tools/list request.
   * Returns array of tool definitions with names, descriptions, and input schemas.
   * 
   * @returns ToolsListResult with available tools
   */
  handleToolsList(): ToolsListResult {
    const tools = this.toolRegistry.list();
    return { tools };
  }

  /**
   * Handles the tools/call request.
   * Routes tool calls to appropriate tool executor, validates parameters,
   * and returns tool results or errors.
   * 
   * @param params - Tool call parameters including name and arguments
   * @returns Promise resolving to tool result or error response
   */
  async handleToolsCall(params: ToolCallParams): Promise<{ result?: unknown; error?: MCPError }> {
    const { name, arguments: args = {} } = params;

    // Get the tool from registry
    const tool = this.toolRegistry.get(name);
    if (!tool) {
      return {
        error: {
          code: JSON_RPC_ERRORS.METHOD_NOT_FOUND,
          message: `Tool not found: ${name}`,
        },
      };
    }

    // Validate parameters based on tool name
    const validationResult = this.validateToolParams(name, args);
    if (!validationResult.valid) {
      return {
        error: {
          code: JSON_RPC_ERRORS.INVALID_PARAMS,
          message: 'Invalid parameters',
          data: {
            missingParams: validationResult.errors
              .filter(e => e.message.toLowerCase().includes('missing'))
              .map(e => e.field),
            errors: validationResult.errors,
          },
        },
      };
    }

    // Execute the tool
    try {
      const result = await tool.execute(args);
      return { result };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';
      return {
        error: {
          code: JSON_RPC_ERRORS.TOOL_ERROR,
          message: `Tool execution failed: ${errorMessage}`,
        },
      };
    }
  }

  /**
   * Validates tool parameters based on tool name.
   * 
   * @param toolName - Name of the tool
   * @param params - Parameters to validate
   * @returns Validation result
   */
  private validateToolParams(toolName: string, params: Record<string, unknown>): { valid: boolean; errors: Array<{ field: string; message: string }> } {
    switch (toolName) {
      case 'web_search':
        return validateSearchParams(params);
      case 'scrape_page':
        return validateScrapeParams(params);
      default:
        // For unknown tools, assume valid (tool registry handles existence check)
        return { valid: true, errors: [] };
    }
  }

  /**
   * Main request handler that routes MCP requests to appropriate handlers.
   * 
   * @param request - Parsed MCP request
   * @returns Promise resolving to MCP response
   */
  async handleRequest(request: MCPRequest): Promise<MCPResponse> {
    const { id, method, params } = request;

    switch (method) {
      case 'initialize':
        return createSuccessResponse(id, this.handleInitialize());

      case 'tools/list':
        return createSuccessResponse(id, this.handleToolsList());

      case 'tools/call': {
        if (!params || typeof params.name !== 'string') {
          return createErrorResponse(id, JSON_RPC_ERRORS.INVALID_PARAMS, 'Missing required parameter: name');
        }
        const toolCallParams: ToolCallParams = {
          name: params.name,
          arguments: params.arguments as Record<string, unknown> | undefined,
        };
        const result = await this.handleToolsCall(toolCallParams);
        if (result.error) {
          return createErrorResponse(id, result.error.code, result.error.message, result.error.data);
        }
        return createSuccessResponse(id, result.result);
      }

      case 'notifications/initialized':
        // This is a notification, no response needed but we return success for consistency
        return createSuccessResponse(id, {});

      default:
        return createErrorResponse(id, JSON_RPC_ERRORS.METHOD_NOT_FOUND, `Method not found: ${method}`);
    }
  }
}
