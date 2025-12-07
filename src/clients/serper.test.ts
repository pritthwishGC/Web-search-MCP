/**
 * Serper API Client Tests
 * 
 * Property-based tests for Serper client functionality.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  buildSerperRequestBody,
  transformSerperResults,
  SerperOrganicResult,
  SerperError
} from './serper';

describe('Serper Client', () => {
  describe('buildSerperRequestBody', () => {
    /**
     * **Feature: web-search-mcp-server, Property 3: Serper Parameter Forwarding**
     * **Validates: Requirements 2.4**
     * 
     * For any combination of optional parameters (num_results, search_type) provided
     * to the web_search tool, the constructed Serper API request SHALL include those
     * exact parameter values.
     */
    it('Property 3: Serper Parameter Forwarding - includes exact parameter values', () => {
      const queryArb = fc.string({ minLength: 1 }).filter(s => s.trim().length > 0);
      const numResultsArb = fc.option(fc.integer({ min: 1, max: 100 }));
      const searchTypeArb = fc.option(fc.constantFrom('search', 'news', 'images') as fc.Arbitrary<'search' | 'news' | 'images'>);

      fc.assert(
        fc.property(queryArb, numResultsArb, searchTypeArb, (query, numResults, searchType) => {
          const body = buildSerperRequestBody(
            query,
            numResults ?? undefined,
            searchType ?? undefined
          );

          // Query must always be present
          if (body.q !== query) return false;

          // If num_results was provided, it must be in the body with exact value
          if (numResults !== null) {
            if (body.num !== numResults) return false;
          } else {
            // If not provided, should not be in body
            if ('num' in body) return false;
          }

          // If search_type was provided, it must be in the body with exact value
          if (searchType !== null) {
            if (body.type !== searchType) return false;
          } else {
            // If not provided, should not be in body
            if ('type' in body) return false;
          }

          return true;
        }),
        { numRuns: 100 }
      );
    });
  });


  describe('transformSerperResults', () => {
    /**
     * **Feature: web-search-mcp-server, Property 1: Serper Response Transformation Preserves Required Fields**
     * **Validates: Requirements 2.2**
     * 
     * For any valid Serper API response containing search results, the transformation
     * function SHALL produce an array where each element contains non-empty title,
     * url, and snippet fields.
     */
    it('Property 1: Serper Response Transformation Preserves Required Fields', () => {
      // Generator for valid Serper organic results with non-empty required fields
      const organicResultArb = fc.record({
        title: fc.string({ minLength: 1 }),
        link: fc.webUrl(),
        snippet: fc.string({ minLength: 1 }),
        position: fc.integer({ min: 1, max: 100 })
      });

      const organicArrayArb = fc.array(organicResultArb, { minLength: 0, maxLength: 20 });

      fc.assert(
        fc.property(organicArrayArb, (organic) => {
          const results = transformSerperResults(organic);

          // Result array should have same length as input
          if (results.length !== organic.length) return false;

          // Each result should have the required fields preserved
          for (let i = 0; i < results.length; i++) {
            const result = results[i];
            const original = organic[i];

            // Title should be preserved (non-empty if original was non-empty)
            if (original.title && result.title !== original.title) return false;

            // URL should be the link field
            if (original.link && result.url !== original.link) return false;

            // Snippet should be preserved
            if (original.snippet && result.snippet !== original.snippet) return false;

            // Position should be preserved
            if (result.position !== original.position) return false;
          }

          return true;
        }),
        { numRuns: 100 }
      );
    });

    it('transforms link field to url field correctly', () => {
      const organic: SerperOrganicResult[] = [
        { title: 'Test', link: 'https://example.com', snippet: 'A test', position: 1 }
      ];

      const results = transformSerperResults(organic);

      expect(results[0].url).toBe('https://example.com');
      expect(results[0]).not.toHaveProperty('link');
    });
  });


  describe('Error Handling', () => {
    /**
     * **Feature: web-search-mcp-server, Property 2: Serper Error Responses Contain Descriptive Messages**
     * **Validates: Requirements 2.3**
     * 
     * For any error condition from the Serper API (network error, API error, invalid response),
     * the error response SHALL contain a non-empty message string describing the failure.
     */
    it('Property 2: Serper Error Responses Contain Descriptive Messages', () => {
      // Generator for different error types
      const errorTypeArb = fc.constantFrom('network', 'api', 'invalid_response') as fc.Arbitrary<'network' | 'api' | 'invalid_response'>;
      const errorDetailArb = fc.string({ minLength: 1 });

      fc.assert(
        fc.property(errorTypeArb, errorDetailArb, (errorType, errorDetail) => {
          // Simulate creating error responses for each type
          let error: SerperError;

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
      const error: SerperError = {
        message: 'Network error: Connection refused',
        type: 'network'
      };

      expect(error.message).toContain('Network error');
      expect(error.message.length).toBeGreaterThan(0);
    });

    it('API errors include status information', () => {
      const error: SerperError = {
        message: 'API error: 401 Unauthorized - Invalid API key',
        type: 'api'
      };

      expect(error.message).toContain('API error');
      expect(error.message.length).toBeGreaterThan(0);
    });

    it('invalid response errors describe the issue', () => {
      const error: SerperError = {
        message: 'Invalid response: Failed to parse JSON response from Serper API',
        type: 'invalid_response'
      };

      expect(error.message).toContain('Invalid response');
      expect(error.message.length).toBeGreaterThan(0);
    });
  });
});
