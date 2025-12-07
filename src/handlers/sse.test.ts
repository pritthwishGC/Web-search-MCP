/**
 * SSE Handler Tests
 * 
 * Property-based tests for SSE handler functionality.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { formatSSEMessage, SSEHandlerImpl } from './sse';

describe('SSE Handler', () => {
  describe('formatSSEMessage', () => {
    /**
     * **Feature: web-search-mcp-server, Property 8: SSE Message Formatting**
     * **Validates: Requirements 5.2**
     * 
     * For any MCP response object, the SSE formatter SHALL produce a string matching
     * the pattern `event: message\ndata: <valid-json>\n\n` where the JSON is parseable
     * and equivalent to the input.
     */
    it('Property 8: SSE Message Formatting - produces valid SSE format with parseable JSON', () => {
      // Generator for event types
      const eventTypeArb = fc.string({ minLength: 1 }).filter(s => !s.includes('\n') && !s.includes('\r'));
      
      // Generator for JSON-serializable data (MCP response objects)
      const mcpResponseArb = fc.oneof(
        // Simple values
        fc.string(),
        fc.integer(),
        fc.boolean(),
        fc.constant(null),
        // Objects (typical MCP responses)
        fc.record({
          jsonrpc: fc.constant('2.0'),
          id: fc.oneof(fc.string(), fc.integer()),
          result: fc.option(fc.jsonValue()),
          error: fc.option(fc.record({
            code: fc.integer(),
            message: fc.string()
          }))
        }),
        // Arrays
        fc.array(fc.jsonValue(), { maxLength: 10 })
      );

      fc.assert(
        fc.property(eventTypeArb, mcpResponseArb, (event, data) => {
          const formatted = formatSSEMessage(event, data);

          // Must match SSE format: event: <type>\ndata: <json>\n\n
          const pattern = /^event: .+\ndata: .+\n\n$/;
          if (!pattern.test(formatted)) return false;

          // Extract the event type from the formatted string
          const eventMatch = formatted.match(/^event: (.+)\n/);
          if (!eventMatch || eventMatch[1] !== event) return false;

          // Extract the data portion
          const dataMatch = formatted.match(/\ndata: (.+)\n\n$/);
          if (!dataMatch) return false;

          // The JSON must be parseable
          let parsed: unknown;
          try {
            parsed = JSON.parse(dataMatch[1]);
          } catch {
            return false;
          }

          // The parsed JSON must be equivalent to the input
          if (JSON.stringify(parsed) !== JSON.stringify(data)) return false;

          return true;
        }),
        { numRuns: 100 }
      );
    });

    it('formats message event correctly', () => {
      const data = { jsonrpc: '2.0', id: 1, result: { success: true } };
      const formatted = formatSSEMessage('message', data);

      expect(formatted).toBe('event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"success":true}}\n\n');
    });

    it('formats endpoint event correctly', () => {
      const data = '/message?sessionId=abc123';
      const formatted = formatSSEMessage('endpoint', data);

      expect(formatted).toBe('event: endpoint\ndata: "/message?sessionId=abc123"\n\n');
    });
  });

  describe('SSEHandlerImpl', () => {
    describe('session management', () => {
      it('creates sessions with unique IDs', () => {
        const handler = new SSEHandlerImpl();
        const { session: session1 } = handler.createSession();
        const { session: session2 } = handler.createSession();

        expect(session1.id).not.toBe(session2.id);
        expect(session1.id).toMatch(/^[0-9a-f-]{36}$/); // UUID format
        expect(session2.id).toMatch(/^[0-9a-f-]{36}$/);
      });

      it('tracks created sessions', () => {
        const handler = new SSEHandlerImpl();
        const { session } = handler.createSession();

        expect(handler.hasSession(session.id)).toBe(true);
        expect(handler.getSession(session.id)).toBe(session);
      });

      it('returns undefined for non-existent sessions', () => {
        const handler = new SSEHandlerImpl();

        expect(handler.hasSession('non-existent')).toBe(false);
        expect(handler.getSession('non-existent')).toBeUndefined();
      });

      it('tracks session count', () => {
        const handler = new SSEHandlerImpl();
        expect(handler.sessionCount).toBe(0);

        handler.createSession();
        expect(handler.sessionCount).toBe(1);

        handler.createSession();
        expect(handler.sessionCount).toBe(2);
      });

      it('sets createdAt timestamp', () => {
        const handler = new SSEHandlerImpl();
        const before = Date.now();
        const { session } = handler.createSession();
        const after = Date.now();

        expect(session.createdAt).toBeGreaterThanOrEqual(before);
        expect(session.createdAt).toBeLessThanOrEqual(after);
      });
    });

    describe('session cleanup', () => {
      it('removes session on closeSession', () => {
        const handler = new SSEHandlerImpl();
        const { session } = handler.createSession();

        expect(handler.hasSession(session.id)).toBe(true);
        handler.closeSession(session);
        expect(handler.hasSession(session.id)).toBe(false);
      });

      it('decrements session count on close', () => {
        const handler = new SSEHandlerImpl();
        const { session } = handler.createSession();
        handler.createSession();

        expect(handler.sessionCount).toBe(2);
        handler.closeSession(session);
        expect(handler.sessionCount).toBe(1);
      });
    });
  });
});
