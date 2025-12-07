/**
 * Serper API Client
 * 
 * Handles web search requests to Serper API.
 */

const SERPER_API_URL = 'https://google.serper.dev/search';

export interface SerperSearchParams {
  q: string;
  num?: number;
  type?: "search" | "news" | "images";
}

export interface SerperOrganicResult {
  title: string;
  link: string;
  snippet: string;
  position: number;
}

export interface SerperApiResponse {
  organic?: SerperOrganicResult[];
  searchParameters?: {
    q: string;
    type?: string;
    num?: number;
  };
}

/**
 * Standardized search result format
 */
export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  position: number;
}

/**
 * Error response from Serper operations
 */
export interface SerperError {
  message: string;
  type: 'network' | 'api' | 'invalid_response';
}

/**
 * Result type for Serper operations
 */
export type SerperResult<T> = 
  | { success: true; data: T }
  | { success: false; error: SerperError };


/**
 * Transforms Serper organic results to standardized SearchResult format.
 * Extracts title, link (as url), snippet, and position fields.
 * 
 * @param organic - Array of Serper organic results
 * @returns Array of standardized SearchResult objects
 */
export function transformSerperResults(organic: SerperOrganicResult[]): SearchResult[] {
  return organic.map((result) => ({
    title: result.title || '',
    url: result.link || '',
    snippet: result.snippet || '',
    position: result.position
  }));
}

/**
 * Builds the request body for Serper API.
 * Forwards all provided parameters to the API.
 * 
 * @param query - Search query string
 * @param numResults - Optional number of results (1-100)
 * @param searchType - Optional search type (search, news, images)
 * @returns Request body object for Serper API
 */
export function buildSerperRequestBody(
  query: string,
  numResults?: number,
  searchType?: "search" | "news" | "images"
): Record<string, unknown> {
  const body: Record<string, unknown> = { q: query };
  
  if (numResults !== undefined) {
    body.num = numResults;
  }
  
  if (searchType !== undefined) {
    body.type = searchType;
  }
  
  return body;
}

/**
 * Serper API Client implementation.
 * Handles web search requests to Serper API.
 */
export class SerperClient {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  /**
   * Performs a web search using Serper API.
   * 
   * @param query - Search query string
   * @param numResults - Optional number of results (default: 10)
   * @param searchType - Optional search type (default: "search")
   * @returns Promise resolving to search results or error
   */
  async search(
    query: string,
    numResults?: number,
    searchType?: "search" | "news" | "images"
  ): Promise<SerperResult<SearchResult[]>> {
    const requestBody = buildSerperRequestBody(query, numResults, searchType);

    try {
      const response = await fetch(SERPER_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': this.apiKey
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        return {
          success: false,
          error: {
            message: `API error: ${response.status} ${response.statusText} - ${errorText}`,
            type: 'api'
          }
        };
      }

      let data: SerperApiResponse;
      try {
        data = await response.json() as SerperApiResponse;
      } catch {
        return {
          success: false,
          error: {
            message: 'Invalid response: Failed to parse JSON response from Serper API',
            type: 'invalid_response'
          }
        };
      }

      // Validate response structure
      if (!data || typeof data !== 'object') {
        return {
          success: false,
          error: {
            message: 'Invalid response: Response is not an object',
            type: 'invalid_response'
          }
        };
      }

      const organic = data.organic || [];
      const results = transformSerperResults(organic);

      return {
        success: true,
        data: results
      };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown network error';
      return {
        success: false,
        error: {
          message: `Network error: ${errorMessage}`,
          type: 'network'
        }
      };
    }
  }
}
