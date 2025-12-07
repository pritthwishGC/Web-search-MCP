/**
 * MCP Protocol Handler Tests
 * 
 * Tests for JSON-RPC request parsing and MCP protocol handling.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  parseJsonRpcRequest,
  validateJsonRpcStructure,
  createErrorResponse,
  createSuccessResponse,
  JSON_RPC_ERRORS,
} from './mcp';

describe('MCP Protocol Handler', () => {
  describe('parseJsonRpcRequest', () => {
    /**
     * **Feature: web-search-mcp-server, Property 9: Malformed Request Error Handling**
     * **Validates: Requirements 5.4**
     * 
     * For any malformed JSON-RPC request (invalid JSON, missing required fields, wrong types),
     * the server SHALL return a valid JSON-RPC error response with an appropriate error code
     * (-32700 for parse errors, -32600 for invalid request, -32601 for method not found).
     */
    it('Property 9: Malformed Request Error Handling - returns valid JSON-RPC error for invalid JSON', () => {
      // Generator for invalid JSON strings (strings that cannot be parsed as JSON)
      const invalidJsonArb = fc.oneof(
        // Truncated JSON
        fc.constant('{'),
        fc.constant('{"jsonrpc"'),
        fc.constant('{"jsonrpc":'),
        // Invalid syntax
        fc.constant('{jsonrpc: "2.0"}'),
        fc.constant("{'jsonrpc': '2.0'}"),
        // Random non-JSON strings that fail to parse
        fc.string().filter(s => {
          try {
            JSON.parse(s);
            return false;
          } catch {
            return true;
          }
        }),
        // Incomplete structures
        fc.constant('['),
        fc.constant('undefined'),
        fc.constant('{]'),
        fc.constant('[}'),
      );

      fc.assert(
        fc.property(invalidJsonArb, (invalidJson) => {
          const result = parseJsonRpcRequest(invalidJson);
          
          // Must fail
          if (result.success) return false;
          
          // Must return valid JSON-RPC error response
          const response = result.error;
          if (response.jsonrpc !== "2.0") return false;
          if (!response.error) return false;
          
          // Must have parse error code (-32700)
          if (response.error.code !== JSON_RPC_ERRORS.PARSE_ERROR) return false;
          
          // Must have non-empty message
          if (typeof response.error.message !== 'string' || response.error.message.length === 0) return false;
          
          return true;
        }),
        { numRuns: 100 }
      );
    });

    it('Property 9: Malformed Request Error Handling - returns valid JSON-RPC error for invalid request structure', () => {
      // Generator for valid JSON but invalid JSON-RPC structure
      const invalidStructureArb = fc.oneof(
        // Missing jsonrpc field
        fc.record({
          id: fc.oneof(fc.string(), fc.integer()),
          method: fc.string(),
        }),
        // Wrong jsonrpc version
        fc.record({
          jsonrpc: fc.constantFrom("1.0", "2.1", "3.0", ""),
          id: fc.oneof(fc.string(), fc.integer()),
          method: fc.string(),
        }),
        // Missing id
        fc.record({
          jsonrpc: fc.constant("2.0"),
          method: fc.string(),
        }),
        // Invalid id type
        fc.record({
          jsonrpc: fc.constant("2.0"),
          id: fc.oneof(fc.constant(null), fc.boolean(), fc.array(fc.integer())),
          method: fc.string(),
        }),
        // Missing method
        fc.record({
          jsonrpc: fc.constant("2.0"),
          id: fc.oneof(fc.string(), fc.integer()),
        }),
        // Invalid method type
        fc.record({
          jsonrpc: fc.constant("2.0"),
          id: fc.oneof(fc.string(), fc.integer()),
          method: fc.oneof(fc.integer(), fc.boolean(), fc.constant(null)),
        }),
        // Invalid params type (array instead of object)
        fc.record({
          jsonrpc: fc.constant("2.0"),
          id: fc.oneof(fc.string(), fc.integer()),
          method: fc.string(),
          params: fc.array(fc.integer()),
        }),
        // Non-object types
        fc.constant(null),
        fc.array(fc.integer()),
        fc.string(),
        fc.integer(),
        fc.boolean(),
      );

      fc.assert(
        fc.property(invalidStructureArb, (invalidStructure) => {
          const jsonString = JSON.stringify(invalidStructure);
          const result = parseJsonRpcRequest(jsonString);
          
          // Must fail
          if (result.success) return false;
          
          // Must return valid JSON-RPC error response
          const response = result.error;
          if (response.jsonrpc !== "2.0") return false;
          if (!response.error) return false;
          
          // Must have invalid request error code (-32600)
          if (response.error.code !== JSON_RPC_ERRORS.INVALID_REQUEST) return false;
          
          // Must have non-empty message
          if (typeof response.error.message !== 'string' || response.error.message.length === 0) return false;
          
          return true;
        }),
        { numRuns: 100 }
      );
    });

    it('accepts valid JSON-RPC 2.0 requests', () => {
      const validRequestArb = fc.record({
        jsonrpc: fc.constant("2.0"),
        id: fc.oneof(fc.string({ minLength: 1 }), fc.integer()),
        method: fc.string({ minLength: 1 }),
        params: fc.option(fc.dictionary(fc.string(), fc.jsonValue())),
      });

      fc.assert(
        fc.property(validRequestArb, (request) => {
          // Build clean request object
          const cleanRequest: Record<string, unknown> = {
            jsonrpc: request.jsonrpc,
            id: request.id,
            method: request.method,
          };
          if (request.params !== null) {
            cleanRequest.params = request.params;
          }
          
          const jsonString = JSON.stringify(cleanRequest);
          const result = parseJsonRpcRequest(jsonString);
          
          // Must succeed
          if (!result.success) return false;
          
          // Must preserve all fields
          if (result.request.jsonrpc !== "2.0") return false;
          if (result.request.id !== request.id) return false;
          if (result.request.method !== request.method) return false;
          
          return true;
        }),
        { numRuns: 100 }
      );
    });
  });

  describe('createErrorResponse', () => {
    it('creates valid error response structure', () => {
      const response = createErrorResponse(1, JSON_RPC_ERRORS.PARSE_ERROR, 'Test error');
      
      expect(response.jsonrpc).toBe("2.0");
      expect(response.id).toBe(1);
      expect(response.error).toBeDefined();
      expect(response.error?.code).toBe(JSON_RPC_ERRORS.PARSE_ERROR);
      expect(response.error?.message).toBe('Test error');
    });

    it('includes data when provided', () => {
      const response = createErrorResponse(1, JSON_RPC_ERRORS.INVALID_PARAMS, 'Test', { field: 'test' });
      
      expect(response.error?.data).toEqual({ field: 'test' });
    });

    it('handles null id', () => {
      const response = createErrorResponse(null, JSON_RPC_ERRORS.PARSE_ERROR, 'Test');
      
      expect(response.id).toBeNull();
    });
  });

  describe('createSuccessResponse', () => {
    it('creates valid success response structure', () => {
      const response = createSuccessResponse(1, { data: 'test' });
      
      expect(response.jsonrpc).toBe("2.0");
      expect(response.id).toBe(1);
      expect(response.result).toEqual({ data: 'test' });
      expect(response.error).toBeUndefined();
    });
  });
});


import { ToolRegistry } from '../tools/registry';
import { MCPHandler } from './mcp';

describe('MCPHandler', () => {
  // Create a mock tool registry for testing
  const createMockRegistry = () => {
    const registry = new ToolRegistry();
    
    // Register a mock tool
    registry.register({
      name: 'test_tool',
      description: 'A test tool',
      inputSchema: {
        type: 'object',
        properties: {
          param1: { type: 'string' },
        },
        required: ['param1'],
      },
      execute: async (params: Record<string, unknown>) => ({
        content: [{ type: 'text' as const, text: `Executed with: ${JSON.stringify(params)}` }],
      }),
    });
    
    return registry;
  };

  describe('handleInitialize', () => {
    it('returns server info and capabilities', () => {
      const registry = createMockRegistry();
      const handler = new MCPHandler(registry);
      
      const result = handler.handleInitialize();
      
      expect(result.protocolVersion).toBe('2024-11-05');
      expect(result.capabilities).toBeDefined();
      expect(result.capabilities.tools).toBeDefined();
      expect(result.serverInfo.name).toBe('web-search-mcp-server');
      expect(result.serverInfo.version).toBe('1.0.0');
    });

    it('uses custom server info when provided', () => {
      const registry = createMockRegistry();
      const handler = new MCPHandler(registry, { name: 'custom-server', version: '2.0.0' });
      
      const result = handler.handleInitialize();
      
      expect(result.serverInfo.name).toBe('custom-server');
      expect(result.serverInfo.version).toBe('2.0.0');
    });
  });

  describe('handleToolsList', () => {
    it('returns array of tool definitions', () => {
      const registry = createMockRegistry();
      const handler = new MCPHandler(registry);
      
      const result = handler.handleToolsList();
      
      expect(result.tools).toBeInstanceOf(Array);
      expect(result.tools.length).toBe(1);
      expect(result.tools[0].name).toBe('test_tool');
      expect(result.tools[0].description).toBe('A test tool');
      expect(result.tools[0].inputSchema).toBeDefined();
    });
  });

  describe('handleToolsCall', () => {
    it('executes tool and returns result', async () => {
      const registry = createMockRegistry();
      const handler = new MCPHandler(registry);
      
      const result = await handler.handleToolsCall({
        name: 'test_tool',
        arguments: { param1: 'test' },
      });
      
      expect(result.error).toBeUndefined();
      expect(result.result).toBeDefined();
    });

    it('returns error for unknown tool', async () => {
      const registry = createMockRegistry();
      const handler = new MCPHandler(registry);
      
      const result = await handler.handleToolsCall({
        name: 'unknown_tool',
        arguments: {},
      });
      
      expect(result.error).toBeDefined();
      expect(result.error?.code).toBe(JSON_RPC_ERRORS.METHOD_NOT_FOUND);
    });
  });

  describe('handleRequest', () => {
    it('routes initialize request correctly', async () => {
      const registry = createMockRegistry();
      const handler = new MCPHandler(registry);
      
      const response = await handler.handleRequest({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
      });
      
      expect(response.jsonrpc).toBe('2.0');
      expect(response.id).toBe(1);
      expect(response.result).toBeDefined();
      expect(response.error).toBeUndefined();
    });

    it('routes tools/list request correctly', async () => {
      const registry = createMockRegistry();
      const handler = new MCPHandler(registry);
      
      const response = await handler.handleRequest({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/list',
      });
      
      expect(response.result).toBeDefined();
      const result = response.result as { tools: unknown[] };
      expect(result.tools).toBeInstanceOf(Array);
    });

    it('routes tools/call request correctly', async () => {
      const registry = createMockRegistry();
      const handler = new MCPHandler(registry);
      
      const response = await handler.handleRequest({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'test_tool',
          arguments: { param1: 'test' },
        },
      });
      
      expect(response.result).toBeDefined();
      expect(response.error).toBeUndefined();
    });

    it('returns method not found for unknown methods', async () => {
      const registry = createMockRegistry();
      const handler = new MCPHandler(registry);
      
      const response = await handler.handleRequest({
        jsonrpc: '2.0',
        id: 4,
        method: 'unknown/method',
      });
      
      expect(response.error).toBeDefined();
      expect(response.error?.code).toBe(JSON_RPC_ERRORS.METHOD_NOT_FOUND);
    });
  });
});
