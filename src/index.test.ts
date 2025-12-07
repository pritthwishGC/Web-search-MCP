/**
 * Tests for the main worker entry point
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { validateCredentials, type Env } from './index';

describe('Web Search MCP Server', () => {
  describe('validateCredentials', () => {
    /**
     * **Feature: web-search-mcp-server, Property 7: Missing Credentials Error Identification**
     * 
     * *For any* subset of missing API credentials (SERPER_API_KEY, SCRAPINGDOG_API_KEY),
     * the initialization error message SHALL list all missing credential names.
     * 
     * **Validates: Requirements 4.2**
     */
    it('Property 7: Missing Credentials Error Identification - lists all missing credential names', () => {
      const credentialNames = ['SERPER_API_KEY', 'SCRAPINGDOG_API_KEY'] as const;
      
      // Generate all possible subsets of credentials to be present/missing
      fc.assert(
        fc.property(
          fc.record({
            SERPER_API_KEY: fc.option(fc.string({ minLength: 1 }), { nil: undefined }),
            SCRAPINGDOG_API_KEY: fc.option(fc.string({ minLength: 1 }), { nil: undefined })
          }),
          (env) => {
            const result = validateCredentials(env as Partial<Env>);
            
            // Determine which credentials are actually missing
            const actuallyMissing: string[] = [];
            for (const name of credentialNames) {
              if (!env[name]) {
                actuallyMissing.push(name);
              }
            }
            
            // The result should list exactly the missing credentials
            expect(result.missingCredentials.sort()).toEqual(actuallyMissing.sort());
            
            // valid should be true only if no credentials are missing
            expect(result.valid).toBe(actuallyMissing.length === 0);
            
            // Every missing credential should be in the list
            for (const missing of actuallyMissing) {
              expect(result.missingCredentials).toContain(missing);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it('returns valid when all credentials are present', () => {
      const env: Env = {
        SERPER_API_KEY: 'test-serper-key',
        SCRAPINGDOG_API_KEY: 'test-scrapingdog-key'
      };
      
      const result = validateCredentials(env);
      
      expect(result.valid).toBe(true);
      expect(result.missingCredentials).toEqual([]);
    });

    it('lists SERPER_API_KEY when missing', () => {
      const env: Partial<Env> = {
        SCRAPINGDOG_API_KEY: 'test-scrapingdog-key'
      };
      
      const result = validateCredentials(env);
      
      expect(result.valid).toBe(false);
      expect(result.missingCredentials).toContain('SERPER_API_KEY');
    });

    it('lists SCRAPINGDOG_API_KEY when missing', () => {
      const env: Partial<Env> = {
        SERPER_API_KEY: 'test-serper-key'
      };
      
      const result = validateCredentials(env);
      
      expect(result.valid).toBe(false);
      expect(result.missingCredentials).toContain('SCRAPINGDOG_API_KEY');
    });

    it('lists both credentials when both are missing', () => {
      const env: Partial<Env> = {};
      
      const result = validateCredentials(env);
      
      expect(result.valid).toBe(false);
      expect(result.missingCredentials).toContain('SERPER_API_KEY');
      expect(result.missingCredentials).toContain('SCRAPINGDOG_API_KEY');
      expect(result.missingCredentials).toHaveLength(2);
    });
  });
});
