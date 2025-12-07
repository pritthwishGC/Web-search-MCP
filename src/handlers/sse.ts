/**
 * SSE Handler
 * 
 * Manages Server-Sent Events connections and message delivery.
 */

export interface SSESession {
  id: string;
  controller: ReadableStreamDefaultController;
  createdAt: number;
}

export interface SSEHandler {
  createSession(): { session: SSESession; stream: ReadableStream };
  sendEvent(session: SSESession, event: string, data: unknown): void;
  sendRawEvent(session: SSESession, event: string, data: string): void;
  closeSession(session: SSESession): void;
  getSession(id: string): SSESession | undefined;
  hasSession(id: string): boolean;
}

/**
 * Generates a unique session ID using crypto.randomUUID
 */
function generateSessionId(): string {
  return crypto.randomUUID();
}

/**
 * Formats an MCP response as an SSE event string.
 * Format: event: <eventType>\ndata: <json>\n\n
 * 
 * @param event - The event type (e.g., "message", "endpoint")
 * @param data - The data to serialize as JSON
 * @returns Formatted SSE event string
 */
export function formatSSEMessage(event: string, data: unknown): string {
  const jsonData = JSON.stringify(data);
  return `event: ${event}\ndata: ${jsonData}\n\n`;
}

/**
 * SSE Handler implementation that manages sessions and message delivery.
 */
export class SSEHandlerImpl implements SSEHandler {
  private sessions: Map<string, SSESession> = new Map();

  /**
   * Creates a new SSE session with a unique ID and returns both
   * the session object and the readable stream for the response.
   */
  createSession(): { session: SSESession; stream: ReadableStream } {
    const sessionId = generateSessionId();
    const sessions = this.sessions;
    
    // Use TransformStream to get a writer we can use immediately
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    
    const session: SSESession = {
      id: sessionId,
      // Store writer in a way compatible with our interface
      controller: {
        enqueue: (chunk: Uint8Array) => {
          writer.write(chunk);
        },
        close: () => {
          writer.close();
        }
      } as unknown as ReadableStreamDefaultController,
      createdAt: Date.now()
    };

    sessions.set(sessionId, session);
    
    return { session, stream: readable };
  }

  /**
   * Sends an SSE event to the specified session.
   * 
   * @param session - The session to send the event to
   * @param event - The event type
   * @param data - The data to send (will be JSON stringified)
   */
  sendEvent(session: SSESession, event: string, data: unknown): void {
    const message = formatSSEMessage(event, data);
    const encoder = new TextEncoder();
    session.controller.enqueue(encoder.encode(message));
  }

  /**
   * Sends an SSE event with raw string data (no JSON stringification).
   * Used for endpoint URLs that MCP clients expect as plain strings.
   * 
   * @param session - The session to send the event to
   * @param event - The event type
   * @param data - The raw string data to send
   */
  sendRawEvent(session: SSESession, event: string, data: string): void {
    const message = `event: ${event}\ndata: ${data}\n\n`;
    const encoder = new TextEncoder();
    session.controller.enqueue(encoder.encode(message));
  }

  /**
   * Closes an SSE session and cleans up resources.
   * 
   * @param session - The session to close
   */
  closeSession(session: SSESession): void {
    try {
      session.controller.close();
    } catch {
      // Controller may already be closed
    }
    this.sessions.delete(session.id);
  }

  /**
   * Gets a session by ID.
   * 
   * @param id - The session ID
   * @returns The session if found, undefined otherwise
   */
  getSession(id: string): SSESession | undefined {
    return this.sessions.get(id);
  }

  /**
   * Checks if a session exists.
   * 
   * @param id - The session ID
   * @returns True if the session exists
   */
  hasSession(id: string): boolean {
    return this.sessions.has(id);
  }

  /**
   * Gets the count of active sessions.
   */
  get sessionCount(): number {
    return this.sessions.size;
  }
}
