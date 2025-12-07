/**
 * Web Search Tool
 * 
 * Performs web searches using Serper API.
 */

import type { Tool, ToolResult } from './registry';
import { SerperClient, type SearchResult } from '../clients/serper';
import { validateSearchParams } from '../validators';

/**
 * Input schema for the web_search tool
 */
export const webSearchInputSchema = {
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
};

/**
 * Formats search results as MCP tool response.
 * 
 * @param results - Array of search results
 * @returns Formatted tool result
 */
export function formatSearchResults(results: SearchResult[]): ToolResult {
  const text = results.length > 0
    ? results.map((r, i) => 
        `${i + 1}. ${r.title}\n   URL: ${r.url}\n   ${r.snippet}`
      ).join('\n\n')
    : 'No results found.';

  return {
    content: [{
      type: "text",
      text
    }]
  };
}

/**
 * Creates a web_search tool instance.
 * 
 * @param apiKey - Serper API key
 * @returns Tool instance for web search
 */
export function createWebSearchTool(apiKey: string): Tool {
  const client = new SerperClient(apiKey);

  return {
    name: "web_search",
    description: "Search the web using Google via Serper API",
    inputSchema: webSearchInputSchema,
    
    async execute(params: Record<string, unknown>): Promise<ToolResult> {
      // Validate parameters
      const validation = validateSearchParams(params);
      if (!validation.valid) {
        const errorMessages = validation.errors.map(e => `${e.field}: ${e.message}`).join(', ');
        return {
          content: [{
            type: "text",
            text: `Validation error: ${errorMessages}`
          }],
          isError: true
        };
      }

      const query = params.query as string;
      const numResults = params.num_results as number | undefined;
      const searchType = params.search_type as "search" | "news" | "images" | undefined;

      // Call Serper API
      const result = await client.search(query, numResults, searchType);

      if (!result.success) {
        return {
          content: [{
            type: "text",
            text: `Search failed: ${result.error.message}`
          }],
          isError: true
        };
      }

      return formatSearchResults(result.data);
    }
  };
}
