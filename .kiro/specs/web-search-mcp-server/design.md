# Design Document

## Overview

This design describes a Model Context Protocol (MCP) server that provides web search and scraping capabilities through Serper API and ScrapingDog API integrations. The server is deployed on Cloudflare Workers and communicates with clients via HTTP/SSE transport, enabling connectivity from any IDE that supports MCP.

The server exposes two primary tools:
- `web_search`: Performs web searches using Serper API
- `scrape_page`: Extracts content from web pages using ScrapingDog API

## Architecture

```mermaid
flowchart TB
    subgraph IDE["IDE / MCP Client"]
        Client[MCP Client]
    end
    
    subgraph CF["Cloudflare Workers"]
        Router[Request Router]
        SSE[SSE Handler]
        MCP[MCP Protocol Handler]
        Tools[Tool Registry]
        
        Router --> SSE
        SSE --> MCP
        MCP --> Tools
    end
    
    subgraph External["External APIs"]
        Serper[Serper API]
        ScrapingDog[ScrapingDog API]
    end
    
    Client <-->|HTTP/SSE| Router
    Tools -->|Search| Serper
    Tools -->|Scrape| ScrapingDog
```

### Request Flow

```mermaid
sequenceDiagram
    participant Client as MCP Client
    participant Worker as CF Worker
    participant SSE as SSE Handler
    participant MCP as MCP Handler
    participant API as External API

    Client->>Worker: HTTP GET /sse
    Worker->>SSE: Establish SSE connection
    SSE-->>Client: SSE: endpoint event (POST URL)
    
    Client->>Worker: HTTP POST /message (initialize)
    Worker->>MCP: Parse MCP request
    MCP-->>SSE: Queue response
    SSE-->>Client: SSE: message event (capabilities)
    
    Client->>Worker: HTTP POST /message (tools/call)
    Worker->>MCP: Parse tool call
    MCP->>API: External API request
    API-->>MCP: API response
    MCP-->>SSE: Queue response
    SSE-->>Client: SSE: message event (result)
```

## Components and Interfaces

### 1. Request Router

Handles incoming HTTP requests and routes them to appropriate handlers.

```typescript
interface RouterConfig {
  sseEndpoint: string;      // "/sse"
  messageEndpoint: string;  // "/message"
}

// Routes:
// GET /sse - Establish SSE connection
// POST /message - Handle MCP messages
// GET /health - Health check endpoint
```

### 2. SSE Handler

Manages Server-Sent Events connections and message delivery.

```typescript
interface SSESession {
  id: string;
  controller: ReadableStreamDefaultController;
  createdAt: number;
}

interface SSEHandler {
  createSession(): SSESession;
  sendEvent(session: SSESession, event: string, data: unknown): void;
  closeSession(session: SSESession): void;
}
```

### 3. MCP Protocol Handler

Implements the MCP JSON-RPC protocol for tool discovery and execution.

```typescript
interface MCPRequest {
  jsonrpc: "2.0";
  id: string | number;
  method: string;
  params?: Record<string, unknown>;
}

interface MCPResponse {
  jsonrpc: "2.0";
  id: string | number;
  result?: unknown;
  error?: MCPError;
}

interface MCPError {
  code: number;
  message: string;
  data?: unknown;
}

interface MCPHandler {
  handleInitialize(params: InitializeParams): InitializeResult;
  handleToolsList(): ToolsListResult;
  handleToolsCall(params: ToolCallParams): Promise<ToolCallResult>;
}
```

### 4. Tool Registry

Manages available tools and their execution.

```typescript
interface Tool {
  name: string;
  description: string;
  inputSchema: JSONSchema;
  execute(params: Record<string, unknown>): Promise<ToolResult>;
}

interface ToolRegistry {
  tools: Map<string, Tool>;
  register(tool: Tool): void;
  get(name: string): Tool | undefined;
  list(): ToolDefinition[];
}
```

### 5. Serper API Client

Handles web search requests to Serper API.

```typescript
interface SerperSearchParams {
  q: string;
  num?: number;        // Number of results (default: 10)
  type?: "search" | "news" | "images";
}

interface SerperSearchResult {
  title: string;
  link: string;
  snippet: string;
  position: number;
}

interface SerperClient {
  search(params: SerperSearchParams): Promise<SerperSearchResult[]>;
}
```

### 6. ScrapingDog API Client

Handles web scraping requests to ScrapingDog API.

```typescript
interface ScrapingDogParams {
  url: string;
  render_js?: boolean;  // Enable JavaScript rendering
  premium?: boolean;    // Use premium proxies
}

interface ScrapingDogResult {
  content: string;
  url: string;
  statusCode: number;
}

interface ScrapingDogClient {
  scrape(params: ScrapingDogParams): Promise<ScrapingDogResult>;
}
```

### 7. Input Validator

Validates tool inputs before execution.

```typescript
interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

interface ValidationError {
  field: string;
  message: string;
}

interface Validator {
  validateSearchParams(params: unknown): ValidationResult;
  validateScrapeParams(params: unknown): ValidationResult;
}
```

## Data Models

### Tool Definitions

```typescript
// web_search tool
const webSearchTool: ToolDefinition = {
  name: "web_search",
  description: "Search the web using Google via Serper API",
  inputSchema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "The search query"
      },
      num_results: {
        type: "number",
        description: "Number of results to return (1-100)",
        default: 10
      },
      search_type: {
        type: "string",
        enum: ["search", "news", "images"],
        default: "search"
      }
    },
    required: ["query"]
  }
};

// scrape_page tool
const scrapePageTool: ToolDefinition = {
  name: "scrape_page",
  description: "Extract content from a web page using ScrapingDog API",
  inputSchema: {
    type: "object",
    properties: {
      url: {
        type: "string",
        description: "The URL to scrape"
      },
      render_js: {
        type: "boolean",
        description: "Enable JavaScript rendering",
        default: false
      },
      premium: {
        type: "boolean", 
        description: "Use premium proxies for difficult sites",
        default: false
      }
    },
    required: ["url"]
  }
};
```

### Response Formats

```typescript
// Standardized search result
interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  position: number;
}

// Standardized scrape result
interface ScrapeResult {
  content: string;
  url: string;
  contentLength: number;
}

// Tool execution result
interface ToolResult {
  content: Array<{
    type: "text";
    text: string;
  }>;
  isError?: boolean;
}
```

### Environment Configuration

```typescript
interface Env {
  SERPER_API_KEY: string;
  SCRAPINGDOG_API_KEY: string;
}
```



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Serper Response Transformation Preserves Required Fields

*For any* valid Serper API response containing search results, the transformation function SHALL produce an array where each element contains non-empty title, url, and snippet fields.

**Validates: Requirements 2.2**

### Property 2: Serper Error Responses Contain Descriptive Messages

*For any* error condition from the Serper API (network error, API error, invalid response), the error response SHALL contain a non-empty message string describing the failure.

**Validates: Requirements 2.3**

### Property 3: Serper Parameter Forwarding

*For any* combination of optional parameters (num_results, search_type) provided to the web_search tool, the constructed Serper API request SHALL include those exact parameter values.

**Validates: Requirements 2.4**

### Property 4: ScrapingDog Response Transformation Produces Clean Content

*For any* valid ScrapingDog API response containing HTML content, the transformation function SHALL produce a result with non-empty content string and the original URL.

**Validates: Requirements 3.2**

### Property 5: ScrapingDog Error Responses Contain Descriptive Messages

*For any* error condition from the ScrapingDog API (network error, API error, invalid response), the error response SHALL contain a non-empty message string describing the failure.

**Validates: Requirements 3.3**

### Property 6: ScrapingDog Parameter Forwarding

*For any* combination of optional parameters (render_js, premium) provided to the scrape_page tool, the constructed ScrapingDog API request SHALL include those exact parameter values.

**Validates: Requirements 3.4**

### Property 7: Missing Credentials Error Identification

*For any* subset of missing API credentials (SERPER_API_KEY, SCRAPINGDOG_API_KEY), the initialization error message SHALL list all missing credential names.

**Validates: Requirements 4.2**

### Property 8: SSE Message Formatting

*For any* MCP response object, the SSE formatter SHALL produce a string matching the pattern `event: message\ndata: <valid-json>\n\n` where the JSON is parseable and equivalent to the input.

**Validates: Requirements 5.2**

### Property 9: Malformed Request Error Handling

*For any* malformed JSON-RPC request (invalid JSON, missing required fields, wrong types), the server SHALL return a valid JSON-RPC error response with an appropriate error code (-32700 for parse errors, -32600 for invalid request, -32601 for method not found).

**Validates: Requirements 5.4**

### Property 10: Invalid URL Rejection

*For any* string that does not match a valid HTTP/HTTPS URL pattern, the scrape_page tool SHALL reject the request with a validation error containing the field name "url".

**Validates: Requirements 6.2**

### Property 11: Missing Required Parameters Error

*For any* tool invocation missing one or more required parameters, the error response SHALL list all missing parameter names.

**Validates: Requirements 6.3**

## Error Handling

### Error Categories

| Category | HTTP Status | JSON-RPC Code | Description |
|----------|-------------|---------------|-------------|
| Parse Error | 200 | -32700 | Invalid JSON in request body |
| Invalid Request | 200 | -32600 | Missing required JSON-RPC fields |
| Method Not Found | 200 | -32601 | Unknown MCP method |
| Invalid Params | 200 | -32602 | Tool parameter validation failed |
| Internal Error | 200 | -32603 | Unexpected server error |
| Tool Error | 200 | -32000 | External API failure |

### Error Response Format

```typescript
interface ErrorResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  error: {
    code: number;
    message: string;
    data?: {
      details?: string;
      missingParams?: string[];
      field?: string;
    };
  };
}
```

### External API Error Handling

1. **Network Errors**: Wrap in tool error with "Network error: <details>"
2. **API Rate Limits**: Return tool error with "Rate limit exceeded" message
3. **API Authentication Errors**: Return tool error with "API authentication failed"
4. **Timeout Errors**: Return tool error with "Request timeout" after 30 seconds

## Testing Strategy

### Testing Framework

- **Unit Testing**: Vitest for TypeScript unit tests
- **Property-Based Testing**: fast-check library for property-based tests
- **Integration Testing**: Miniflare for Cloudflare Workers local testing

### Unit Tests

Unit tests will cover:
- Individual component initialization
- Request routing logic
- SSE connection establishment
- MCP protocol message parsing
- Tool registration and lookup

### Property-Based Tests

Each correctness property will be implemented as a property-based test using fast-check:

1. **Property tests MUST** use the format: `**Feature: web-search-mcp-server, Property {number}: {property_text}**`
2. **Property tests MUST** run a minimum of 100 iterations
3. **Property tests MUST** use smart generators that constrain inputs to valid ranges

#### Generator Strategy

```typescript
// Search result generator
const searchResultArb = fc.record({
  title: fc.string({ minLength: 1 }),
  link: fc.webUrl(),
  snippet: fc.string({ minLength: 1 }),
  position: fc.integer({ min: 1, max: 100 })
});

// Serper response generator
const serperResponseArb = fc.record({
  organic: fc.array(searchResultArb, { minLength: 0, maxLength: 20 })
});

// URL generator (valid and invalid)
const validUrlArb = fc.webUrl();
const invalidUrlArb = fc.oneof(
  fc.string().filter(s => !s.startsWith('http')),
  fc.constant(''),
  fc.constant('not-a-url'),
  fc.constant('ftp://invalid.com')
);

// MCP request generator
const mcpRequestArb = fc.record({
  jsonrpc: fc.constant("2.0"),
  id: fc.oneof(fc.string(), fc.integer()),
  method: fc.string(),
  params: fc.option(fc.dictionary(fc.string(), fc.jsonValue()))
});
```

### Test Organization

```
src/
├── handlers/
│   ├── sse.ts
│   ├── sse.test.ts
│   ├── mcp.ts
│   └── mcp.test.ts
├── tools/
│   ├── web-search.ts
│   ├── web-search.test.ts
│   ├── scrape-page.ts
│   └── scrape-page.test.ts
├── clients/
│   ├── serper.ts
│   ├── serper.test.ts
│   ├── scrapingdog.ts
│   └── scrapingdog.test.ts
├── validators/
│   ├── index.ts
│   └── index.test.ts
└── index.ts
```

### Test Coverage Requirements

- All correctness properties must have corresponding property-based tests
- Edge cases (empty inputs, missing credentials) covered by unit tests
- Integration tests verify end-to-end SSE communication flow
