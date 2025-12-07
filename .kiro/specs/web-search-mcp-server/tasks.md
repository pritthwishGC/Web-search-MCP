# Implementation Plan

- [x] 1. Set up Cloudflare Workers project structure





  - Initialize Wrangler project with TypeScript configuration
  - Configure wrangler.toml with environment variables for API keys
  - Set up Vitest and fast-check for testing
  - Create directory structure for handlers, tools, clients, and validators
  - _Requirements: 1.1, 4.1_

- [x] 2. Implement input validators





  - [x] 2.1 Create URL validation function


    - Implement validateUrl() that checks for valid HTTP/HTTPS URL format
    - Return ValidationResult with field name and error message for invalid URLs
    - _Requirements: 6.2_
  - [x] 2.2 Write property test for URL validation


    - **Property 10: Invalid URL Rejection**
    - **Validates: Requirements 6.2**
  - [x] 2.3 Create search parameters validation function


    - Implement validateSearchParams() for query, num_results, search_type
    - Reject empty or whitespace-only queries
    - _Requirements: 6.1, 6.3_

  - [x] 2.4 Create scrape parameters validation function

    - Implement validateScrapeParams() for url, render_js, premium
    - Use URL validator for url field
    - _Requirements: 6.2, 6.3_

  - [x] 2.5 Write property test for missing parameters validation

    - **Property 11: Missing Required Parameters Error**
    - **Validates: Requirements 6.3**

- [x] 3. Implement Serper API client





  - [x] 3.1 Create Serper client with search method


    - Implement SerperClient class with search() method
    - Accept query, num_results, and search_type parameters
    - Include API key in X-API-KEY header
    - _Requirements: 2.1, 4.3_
  - [x] 3.2 Write property test for parameter forwarding


    - **Property 3: Serper Parameter Forwarding**
    - **Validates: Requirements 2.4**

  - [x] 3.3 Implement response transformation
    - Transform Serper organic results to standardized SearchResult format
    - Extract title, link (as url), snippet, and position fields
    - _Requirements: 2.2_
  - [x] 3.4 Write property test for response transformation

    - **Property 1: Serper Response Transformation Preserves Required Fields**
    - **Validates: Requirements 2.2**

  - [x] 3.5 Implement error handling
    - Catch network errors, API errors, and invalid responses
    - Return descriptive error messages for each failure type
    - _Requirements: 2.3_
  - [x] 3.6 Write property test for error handling

    - **Property 2: Serper Error Responses Contain Descriptive Messages**
    - **Validates: Requirements 2.3**

- [x] 4. Implement ScrapingDog API client





  - [x] 4.1 Create ScrapingDog client with scrape method


    - Implement ScrapingDogClient class with scrape() method
    - Accept url, render_js, and premium parameters
    - Include API key in query parameter
    - _Requirements: 3.1, 4.3_

  - [x] 4.2 Write property test for parameter forwarding

    - **Property 6: ScrapingDog Parameter Forwarding**
    - **Validates: Requirements 3.4**
  - [x] 4.3 Implement response transformation


    - Extract main text content from HTML response
    - Return clean content with original URL and content length
    - _Requirements: 3.2_

  - [x] 4.4 Write property test for response transformation

    - **Property 4: ScrapingDog Response Transformation Produces Clean Content**
    - **Validates: Requirements 3.2**
  - [x] 4.5 Implement error handling


    - Catch network errors, API errors, and invalid responses
    - Return descriptive error messages for each failure type
    - _Requirements: 3.3_
  - [x] 4.6 Write property test for error handling


    - **Property 5: ScrapingDog Error Responses Contain Descriptive Messages**
    - **Validates: Requirements 3.3**

- [x] 5. Checkpoint - Ensure all tests pass





  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement MCP protocol handler





  - [x] 6.1 Create JSON-RPC request parser


    - Parse incoming JSON and validate JSON-RPC 2.0 structure
    - Return appropriate error codes for parse errors (-32700) and invalid requests (-32600)
    - _Requirements: 5.4_

  - [x] 6.2 Write property test for malformed request handling

    - **Property 9: Malformed Request Error Handling**
    - **Validates: Requirements 5.4**
  - [x] 6.3 Implement initialize handler


    - Return server info and capabilities including tools list
    - _Requirements: 1.3_


  - [x] 6.4 Implement tools/list handler
    - Return array of tool definitions with names, descriptions, and input schemas

    - _Requirements: 1.3_
  - [x] 6.5 Implement tools/call handler

    - Route tool calls to appropriate tool executor
    - Validate parameters before execution
    - Return tool results or errors
    - _Requirements: 2.1, 3.1, 6.3_

- [x] 7. Implement tool registry and executors





  - [x] 7.1 Create tool registry


    - Implement ToolRegistry class with register(), get(), and list() methods
    - _Requirements: 1.3_


  - [x] 7.2 Implement web_search tool executor
    - Wire up Serper client with parameter validation
    - Format results as MCP tool response
    - _Requirements: 2.1, 2.2_
  - [x] 7.3 Implement scrape_page tool executor


    - Wire up ScrapingDog client with parameter validation
    - Format results as MCP tool response
    - _Requirements: 3.1, 3.2_

- [x] 8. Implement SSE handler






  - [x] 8.1 Create SSE session management

    - Implement session creation with unique IDs
    - Track active sessions and their controllers
    - _Requirements: 1.2, 5.3_

  - [x] 8.2 Implement SSE message formatting
    - Format MCP responses as SSE events with event and data fields
    - Ensure proper SSE syntax (event: message\ndata: <json>\n\n)
    - _Requirements: 5.2_

  - [x] 8.3 Write property test for SSE message formatting

    - **Property 8: SSE Message Formatting**
    - **Validates: Requirements 5.2**

  - [x] 8.4 Implement session cleanup on disconnect

    - Clean up session resources when client disconnects
    - _Requirements: 5.3_

- [x] 9. Implement request router and main worker






  - [x] 9.1 Create request router

    - Route GET /sse to SSE handler
    - Route POST /message to MCP handler
    - Route GET /health to health check
    - _Requirements: 1.1, 5.1_

  - [x] 9.2 Implement credential validation on startup

    - Check for SERPER_API_KEY and SCRAPINGDOG_API_KEY in environment
    - Return initialization error listing missing credentials
    - _Requirements: 4.1, 4.2_
  - [x] 9.3 Write property test for missing credentials error


    - **Property 7: Missing Credentials Error Identification**
    - **Validates: Requirements 4.2**

  - [x] 9.4 Wire up all components in main worker entry point

    - Initialize tool registry with web_search and scrape_page tools
    - Connect SSE handler, MCP handler, and router
    - Export fetch handler for Cloudflare Workers
    - _Requirements: 1.1, 1.2, 1.3_

- [x] 10. Final Checkpoint - Ensure all tests pass





  - Ensure all tests pass, ask the user if questions arise.
