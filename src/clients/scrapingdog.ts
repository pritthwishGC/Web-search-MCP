/**
 * ScrapingDog API Client
 * 
 * Handles web scraping requests to ScrapingDog API.
 */

const SCRAPINGDOG_API_URL = 'https://api.scrapingdog.com/scrape';

export interface ScrapingDogParams {
  url: string;
  render_js?: boolean;
  premium?: boolean;
}

/**
 * Standardized scrape result format
 */
export interface ScrapeResult {
  content: string;
  url: string;
  contentLength: number;
}

/**
 * Error response from ScrapingDog operations
 */
export interface ScrapingDogError {
  message: string;
  type: 'network' | 'api' | 'invalid_response';
}

/**
 * Result type for ScrapingDog operations
 */
export type ScrapingDogResult<T> = 
  | { success: true; data: T }
  | { success: false; error: ScrapingDogError };

/**
 * Builds the query parameters for ScrapingDog API.
 * Forwards all provided parameters to the API.
 * 
 * @param apiKey - ScrapingDog API key
 * @param url - URL to scrape
 * @param renderJs - Optional flag to enable JavaScript rendering
 * @param premium - Optional flag to use premium proxies
 * @returns URLSearchParams object for ScrapingDog API
 */
export function buildScrapingDogParams(
  apiKey: string,
  url: string,
  renderJs?: boolean,
  premium?: boolean
): URLSearchParams {
  const params = new URLSearchParams();
  params.set('api_key', apiKey);
  params.set('url', url);
  
  if (renderJs !== undefined) {
    params.set('dynamic', renderJs ? 'true' : 'false');
  }
  
  if (premium !== undefined) {
    params.set('premium', premium ? 'true' : 'false');
  }
  
  return params;
}


/**
 * Extracts main text content from HTML response.
 * Removes HTML tags and returns clean text content.
 * 
 * @param html - Raw HTML content from ScrapingDog API
 * @returns Clean text content
 */
export function extractTextContent(html: string): string {
  if (!html || typeof html !== 'string') {
    return '';
  }
  
  // Remove script and style elements
  let text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
  text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
  
  // Remove HTML tags
  text = text.replace(/<[^>]+>/g, ' ');
  
  // Decode common HTML entities
  text = text.replace(/&nbsp;/g, ' ');
  text = text.replace(/&amp;/g, '&');
  text = text.replace(/&lt;/g, '<');
  text = text.replace(/&gt;/g, '>');
  text = text.replace(/&quot;/g, '"');
  text = text.replace(/&#39;/g, "'");
  
  // Normalize whitespace
  text = text.replace(/\s+/g, ' ').trim();
  
  return text;
}

/**
 * Transforms ScrapingDog HTML response to standardized ScrapeResult format.
 * 
 * @param html - Raw HTML content from ScrapingDog API
 * @param originalUrl - The original URL that was scraped
 * @returns Standardized ScrapeResult object
 */
export function transformScrapingDogResponse(html: string, originalUrl: string): ScrapeResult {
  const content = extractTextContent(html);
  return {
    content,
    url: originalUrl,
    contentLength: content.length
  };
}

/**
 * ScrapingDog API Client implementation.
 * Handles web scraping requests to ScrapingDog API.
 */
export class ScrapingDogClient {
  private apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  /**
   * Scrapes a web page using ScrapingDog API.
   * 
   * @param url - URL to scrape
   * @param renderJs - Optional flag to enable JavaScript rendering (default: false)
   * @param premium - Optional flag to use premium proxies (default: false)
   * @returns Promise resolving to scrape result or error
   */
  async scrape(
    url: string,
    renderJs?: boolean,
    premium?: boolean
  ): Promise<ScrapingDogResult<ScrapeResult>> {
    const queryParams = buildScrapingDogParams(this.apiKey, url, renderJs, premium);
    const requestUrl = `${SCRAPINGDOG_API_URL}?${queryParams.toString()}`;

    try {
      const response = await fetch(requestUrl, {
        method: 'GET',
        headers: {
          'Accept': 'text/html'
        }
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

      let html: string;
      try {
        html = await response.text();
      } catch {
        return {
          success: false,
          error: {
            message: 'Invalid response: Failed to read response body from ScrapingDog API',
            type: 'invalid_response'
          }
        };
      }

      // Validate response - should have some content
      if (!html || typeof html !== 'string') {
        return {
          success: false,
          error: {
            message: 'Invalid response: Empty or invalid response from ScrapingDog API',
            type: 'invalid_response'
          }
        };
      }

      const result = transformScrapingDogResponse(html, url);

      return {
        success: true,
        data: result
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
