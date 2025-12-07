/**
 * Validator Tests
 * 
 * Tests for input validation functions.
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { validateUrl, validateSearchParams, validateScrapeParams } from './index';

describe('Validators', () => {
  describe('validateUrl', () => {
    /**
     * **Feature: web-search-mcp-server, Property 10: Invalid URL Rejection**
     * **Validates: Requirements 6.2**
     * 
     * For any string that does not match a valid HTTP/HTTPS URL pattern,
     * the scrape_page tool SHALL reject the request with a validation error
     * containing the field name "url".
     */
    it('Property 10: Invalid URL Rejection - rejects invalid URLs with field name "url"', () => {
      // Generator for invalid URLs
      const invalidUrlArb = fc.oneof(
        // Empty strings
        fc.constant(''),
        // Whitespace only
        fc.stringOf(fc.constantFrom(' ', '\t', '\n')).filter(s => s.length > 0),
        // Non-URL strings without protocol
        fc.string().filter(s => !s.startsWith('http://') && !s.startsWith('https://') && s.trim() !== ''),
        // Invalid protocols
        fc.constantFrom('ftp://example.com', 'file:///path', 'mailto:test@test.com', 'javascript:alert(1)'),
        // Malformed URLs
        fc.constantFrom('http://', 'https://', 'http:example.com', 'https:example.com')
      );

      fc.assert(
        fc.property(invalidUrlArb, (invalidUrl) => {
          const result = validateUrl(invalidUrl);
          
          // Must be invalid
          if (result.valid) return false;
          
          // Must have at least one error with field name "url"
          const hasUrlFieldError = result.errors.some(e => e.field === 'url');
          return hasUrlFieldError;
        }),
        { numRuns: 100 }
      );
    });

    it('accepts valid HTTP URLs', () => {
      const validHttpUrls = fc.webUrl({ validSchemes: ['http'] });
      
      fc.assert(
        fc.property(validHttpUrls, (url) => {
          const result = validateUrl(url);
          return result.valid === true && result.errors.length === 0;
        }),
        { numRuns: 100 }
      );
    });

    it('accepts valid HTTPS URLs', () => {
      const validHttpsUrls = fc.webUrl({ validSchemes: ['https'] });
      
      fc.assert(
        fc.property(validHttpsUrls, (url) => {
          const result = validateUrl(url);
          return result.valid === true && result.errors.length === 0;
        }),
        { numRuns: 100 }
      );
    });
  });
});


  describe('validateSearchParams', () => {
    it('accepts valid search parameters', () => {
      const validParams = fc.record({
        query: fc.string({ minLength: 1 }).filter(s => s.trim().length > 0),
        num_results: fc.option(fc.integer({ min: 1, max: 100 })),
        search_type: fc.option(fc.constantFrom('search', 'news', 'images'))
      });

      fc.assert(
        fc.property(validParams, (params) => {
          // Remove undefined optional fields
          const cleanParams: Record<string, unknown> = { query: params.query };
          if (params.num_results !== null) cleanParams.num_results = params.num_results;
          if (params.search_type !== null) cleanParams.search_type = params.search_type;
          
          const result = validateSearchParams(cleanParams);
          return result.valid === true;
        }),
        { numRuns: 100 }
      );
    });

    it('rejects empty or whitespace-only queries', () => {
      const whitespaceQueries = fc.oneof(
        fc.constant(''),
        fc.stringOf(fc.constantFrom(' ', '\t', '\n')).filter(s => s.length > 0)
      );

      fc.assert(
        fc.property(whitespaceQueries, (query) => {
          const result = validateSearchParams({ query });
          return !result.valid && result.errors.some(e => e.field === 'query');
        }),
        { numRuns: 100 }
      );
    });
  });

  describe('validateScrapeParams', () => {
    it('accepts valid scrape parameters', () => {
      const validParams = fc.record({
        url: fc.webUrl(),
        render_js: fc.option(fc.boolean()),
        premium: fc.option(fc.boolean())
      });

      fc.assert(
        fc.property(validParams, (params) => {
          // Remove undefined optional fields
          const cleanParams: Record<string, unknown> = { url: params.url };
          if (params.render_js !== null) cleanParams.render_js = params.render_js;
          if (params.premium !== null) cleanParams.premium = params.premium;
          
          const result = validateScrapeParams(cleanParams);
          return result.valid === true;
        }),
        { numRuns: 100 }
      );
    });
  });

  describe('Missing Parameters Validation', () => {
    /**
     * **Feature: web-search-mcp-server, Property 11: Missing Required Parameters Error**
     * **Validates: Requirements 6.3**
     * 
     * For any tool invocation missing one or more required parameters,
     * the error response SHALL list all missing parameter names.
     */
    it('Property 11: Missing Required Parameters Error - lists all missing parameter names', () => {
      // Test validateSearchParams with missing query
      fc.assert(
        fc.property(
          fc.record({
            num_results: fc.option(fc.integer({ min: 1, max: 100 })),
            search_type: fc.option(fc.constantFrom('search', 'news', 'images'))
          }),
          (params) => {
            // Remove undefined optional fields but don't include query
            const cleanParams: Record<string, unknown> = {};
            if (params.num_results !== null) cleanParams.num_results = params.num_results;
            if (params.search_type !== null) cleanParams.search_type = params.search_type;
            
            const result = validateSearchParams(cleanParams);
            
            // Must be invalid
            if (result.valid) return false;
            
            // Must list 'query' as missing
            const hasQueryError = result.errors.some(
              e => e.field === 'query' && e.message.toLowerCase().includes('missing')
            );
            return hasQueryError;
          }
        ),
        { numRuns: 100 }
      );
    });

    it('Property 11: Missing Required Parameters Error - scrape_page lists missing url', () => {
      // Test validateScrapeParams with missing url
      fc.assert(
        fc.property(
          fc.record({
            render_js: fc.option(fc.boolean()),
            premium: fc.option(fc.boolean())
          }),
          (params) => {
            // Remove undefined optional fields but don't include url
            const cleanParams: Record<string, unknown> = {};
            if (params.render_js !== null) cleanParams.render_js = params.render_js;
            if (params.premium !== null) cleanParams.premium = params.premium;
            
            const result = validateScrapeParams(cleanParams);
            
            // Must be invalid
            if (result.valid) return false;
            
            // Must list 'url' as missing
            const hasUrlError = result.errors.some(
              e => e.field === 'url' && e.message.toLowerCase().includes('missing')
            );
            return hasUrlError;
          }
        ),
        { numRuns: 100 }
      );
    });
  });