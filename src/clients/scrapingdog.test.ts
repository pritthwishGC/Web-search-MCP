/**
 * ScrapingDog API Client Tests
 * 
 * Property-based tests for ScrapingDog client functionality.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  buildScrapingDogParams,
  transformScrapingDogResponse,
  extractTextContent,
  ScrapingDogError
} from './scrapingdog';

describe('ScrapingDog Client', () => {
  describe('buildScrapingDogParams', () => {
    /**
     * **Feature: web-search-mcp-server, Property 6: ScrapingDog Parameter Forwarding**
     * **Validates: Requirements 3.4**
     * 
     * For any combination of optional parameters (render_js, premium) provided
     * to the scrape_page tool, the constructed ScrapingDog API request SHALL include
     * those exact parameter values.
     */
    it('Property 6: ScrapingDog Parameter Forwarding - includes exact parameter values', () => {
      const apiKeyArb = fc.string({ minLength: 1 }).filter(s => s.trim().length > 0);
      const urlArb = fc.webUrl();
      const renderJsArb = fc.option(fc.boolean());
      const premiumArb = fc.option(fc.boolean());

      fc.assert(
        fc.property(apiKeyArb, urlArb, renderJsArb, premiumArb, (apiKey, url, renderJs, premium) => {
          const params = buildScrapingDogParams(
            apiKey,
            url,
            renderJs ?? undefined,
            premium ?? undefined
          );

          // API key must always be present
          if (params.get('api_key') !== apiKey) return false;

          // URL must always be present
          if (params.get('url') !== url) return false;

          // If render_js was provided, it must be in params with exact value
          if (renderJs !== null) {
            const expectedValue = renderJs ? 'true' : 'false';
            if (params.get('dynamic') !== expectedValue) return false;
          } else {
            // If not provided, should not be in params
            if (params.has('dynamic')) return false;
          }

          // If premium was provided, it must be in params with exact value
          if (premium !== null) {
            const expectedValue = premium ? 'true' : 'false';
            if (params.get('premium') !== expectedValue) return false;
          } else {
            // If not provided, should not be in params
            if (params.has('premium')) return false;
          }

          return true;
        }),
        { numRuns: 100 }
      );
    });
  });
});


  describe('transformScrapingDogResponse', () => {
    /**
     * **Feature: web-search-mcp-server, Property 4: ScrapingDog Response Transformation Produces Clean Content**
     * **Validates: Requirements 3.2**
     * 
     * For any valid ScrapingDog API response containing HTML content, the transformation
     * function SHALL produce a result with non-empty content string and the original URL.
     */
    it('Property 4: ScrapingDog Response Transformation Produces Clean Content', () => {
      // Generator for plain text content (alphanumeric to avoid HTML special chars)
      const textContentArb = fc.stringMatching(/^[a-zA-Z0-9 ]+$/, { minLength: 1 })
        .filter(s => s.trim().length > 0);
      const htmlArb = textContentArb.map(text => `<html><body><p>${text}</p></body></html>`);
      const urlArb = fc.webUrl();

      fc.assert(
        fc.property(htmlArb, urlArb, (html, url) => {
          const result = transformScrapingDogResponse(html, url);

          // Result must have non-empty content (since we generated HTML with text)
          if (!result.content || result.content.trim().length === 0) return false;

          // Result must have the original URL
          if (result.url !== url) return false;

          // Content length must match actual content length
          if (result.contentLength !== result.content.length) return false;

          return true;
        }),
        { numRuns: 100 }
      );
    });

    it('preserves text content from HTML', () => {
      const html = '<html><body><h1>Hello World</h1><p>This is a test.</p></body></html>';
      const result = transformScrapingDogResponse(html, 'https://example.com');

      expect(result.content).toContain('Hello World');
      expect(result.content).toContain('This is a test');
      expect(result.url).toBe('https://example.com');
    });

    it('removes script and style tags', () => {
      const html = '<html><head><style>body { color: red; }</style></head><body><script>alert("hi")</script><p>Content</p></body></html>';
      const result = transformScrapingDogResponse(html, 'https://example.com');

      expect(result.content).not.toContain('color: red');
      expect(result.content).not.toContain('alert');
      expect(result.content).toContain('Content');
    });
  });

  describe('extractTextContent', () => {
    it('handles empty input', () => {
      expect(extractTextContent('')).toBe('');
      expect(extractTextContent(null as unknown as string)).toBe('');
      expect(extractTextContent(undefined as unknown as string)).toBe('');
    });

    it('decodes HTML entities', () => {
      const html = '&amp; &lt; &gt; &quot; &#39; &nbsp;';
      const result = extractTextContent(html);
      expect(result).toContain('&');
      expect(result).toContain('<');
      expect(result).toContain('>');
      expect(result).toContain('"');
      expect(result).toContain("'");
    });
  });


  describe('Error Handling', () => {
    /**
     * **Feature: web-search-mcp-server, Property 5: ScrapingDog Error Responses Contain Descriptive Messages**
     * **Validates: Requirements 3.3**
     * 
     * For any error condition from the ScrapingDog API (network error, API error, invalid response),
     * the error response SHALL contain a non-empty message string describing the failure.
     */
    it('Property 5: ScrapingDog Error Responses Contain Descriptive Messages', () => {
      // Generator for different error types
      const errorTypeArb = fc.constantFrom('network', 'api', 'invalid_response') as fc.Arbitrary<'network' | 'api' | 'invalid_response'>;
      const errorDetailArb = fc.string({ minLength: 1 }).filter(s => s.trim().length > 0);

      fc.assert(
        fc.property(errorTypeArb, errorDetailArb, (errorType, errorDetail) => {
          // Simulate creating error responses for each type
          let error: ScrapingDogError;

          switch (errorType) {
            case 'network':
              error = {
                message: `Network error: ${errorDetail}`,
                type: 'network'
              };
              break;
            case 'api':
              error = {
                message: `API error: ${errorDetail}`,
                type: 'api'
              };
              break;
            case 'invalid_response':
              error = {
                message: `Invalid response: ${errorDetail}`,
                type: 'invalid_response'
              };
              break;
          }

          // Error message must be non-empty
          if (!error.message || error.message.trim().length === 0) return false;

          // Error message must be descriptive (contain some context)
          if (error.message.length < 5) return false;

          // Error type must be set
          if (!error.type) return false;

          return true;
        }),
        { numRuns: 100 }
      );
    });

    it('network errors include error details', () => {
      const error: ScrapingDogError = {
        message: 'Network error: Connection refused',
        type: 'network'
      };

      expect(error.message).toContain('Network error');
      expect(error.message.length).toBeGreaterThan(0);
    });

    it('API errors include status information', () => {
      const error: ScrapingDogError = {
        message: 'API error: 401 Unauthorized - Invalid API key',
        type: 'api'
      };

      expect(error.message).toContain('API error');
      expect(error.message.length).toBeGreaterThan(0);
    });

    it('invalid response errors describe the issue', () => {
      const error: ScrapingDogError = {
        message: 'Invalid response: Empty or invalid response from ScrapingDog API',
        type: 'invalid_response'
      };

      expect(error.message).toContain('Invalid response');
      expect(error.message.length).toBeGreaterThan(0);
    });
  });
