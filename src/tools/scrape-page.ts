/**
 * Scrape Page Tool
 * 
 * Extracts content from web pages using ScrapingDog API.
 */

import type { Tool, ToolResult } from './registry';
import { ScrapingDogClient, type ScrapeResult } from '../clients/scrapingdog';
import { validateScrapeParams } from '../validators';

/**
 * Input schema for the scrape_page tool
 */
export const scrapePageInputSchema = {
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
};

/**
 * Formats scrape result as MCP tool response.
 * 
 * @param result - Scrape result
 * @returns Formatted tool result
 */
export function formatScrapeResult(result: ScrapeResult): ToolResult {
  const text = result.content.length > 0
    ? `URL: ${result.url}\nContent Length: ${result.contentLength} characters\n\n${result.content}`
    : `URL: ${result.url}\nNo content extracted from the page.`;

  return {
    content: [{
      type: "text",
      text
    }]
  };
}

/**
 * Creates a scrape_page tool instance.
 * 
 * @param apiKey - ScrapingDog API key
 * @returns Tool instance for page scraping
 */
export function createScrapePageTool(apiKey: string): Tool {
  const client = new ScrapingDogClient(apiKey);

  return {
    name: "scrape_page",
    description: "Extract content from a web page using ScrapingDog API",
    inputSchema: scrapePageInputSchema,
    
    async execute(params: Record<string, unknown>): Promise<ToolResult> {
      // Validate parameters
      const validation = validateScrapeParams(params);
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

      const url = params.url as string;
      const renderJs = params.render_js as boolean | undefined;
      const premium = params.premium as boolean | undefined;

      // Call ScrapingDog API
      const result = await client.scrape(url, renderJs, premium);

      if (!result.success) {
        return {
          content: [{
            type: "text",
            text: `Scrape failed: ${result.error.message}`
          }],
          isError: true
        };
      }

      return formatScrapeResult(result.data);
    }
  };
}
