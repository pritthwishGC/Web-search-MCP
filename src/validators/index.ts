/**
 * Input Validators
 * 
 * Validates tool inputs before execution.
 */

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationError {
  field: string;
  message: string;
}

/**
 * Validates that a string is a valid HTTP or HTTPS URL.
 * @param url - The URL string to validate
 * @returns ValidationResult with field name "url" and error message for invalid URLs
 */
export function validateUrl(url: unknown): ValidationResult {
  const errors: ValidationError[] = [];

  if (typeof url !== 'string') {
    errors.push({ field: 'url', message: 'URL must be a string' });
    return { valid: false, errors };
  }

  if (url.trim() === '') {
    errors.push({ field: 'url', message: 'URL cannot be empty' });
    return { valid: false, errors };
  }

  // Check for proper URL format with protocol and double slashes
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    errors.push({ field: 'url', message: 'URL must use HTTP or HTTPS protocol' });
    return { valid: false, errors };
  }

  try {
    const parsed = new URL(url);
    // Verify the parsed URL has a valid hostname
    if (!parsed.hostname || parsed.hostname.length === 0) {
      errors.push({ field: 'url', message: 'Invalid URL format' });
    }
  } catch {
    errors.push({ field: 'url', message: 'Invalid URL format' });
  }

  return { valid: errors.length === 0, errors };
}


/**
 * Search parameters interface
 */
export interface SearchParams {
  query: string;
  num_results?: number;
  search_type?: 'search' | 'news' | 'images';
}

/**
 * Validates search parameters for the web_search tool.
 * @param params - The parameters to validate
 * @returns ValidationResult with errors for invalid parameters
 */
export function validateSearchParams(params: unknown): ValidationResult {
  const errors: ValidationError[] = [];

  if (typeof params !== 'object' || params === null) {
    errors.push({ field: 'params', message: 'Parameters must be an object' });
    return { valid: false, errors };
  }

  const p = params as Record<string, unknown>;

  // Validate required query parameter
  if (!('query' in p)) {
    errors.push({ field: 'query', message: 'Missing required parameter: query' });
  } else if (typeof p.query !== 'string') {
    errors.push({ field: 'query', message: 'Query must be a string' });
  } else if (p.query.trim() === '') {
    errors.push({ field: 'query', message: 'Query cannot be empty or whitespace only' });
  }

  // Validate optional num_results parameter
  if ('num_results' in p && p.num_results !== undefined) {
    if (typeof p.num_results !== 'number') {
      errors.push({ field: 'num_results', message: 'num_results must be a number' });
    } else if (p.num_results < 1 || p.num_results > 100) {
      errors.push({ field: 'num_results', message: 'num_results must be between 1 and 100' });
    }
  }

  // Validate optional search_type parameter
  if ('search_type' in p && p.search_type !== undefined) {
    const validTypes = ['search', 'news', 'images'];
    if (typeof p.search_type !== 'string' || !validTypes.includes(p.search_type)) {
      errors.push({ field: 'search_type', message: 'search_type must be one of: search, news, images' });
    }
  }

  return { valid: errors.length === 0, errors };
}


/**
 * Scrape parameters interface
 */
export interface ScrapeParams {
  url: string;
  render_js?: boolean;
  premium?: boolean;
}

/**
 * Validates scrape parameters for the scrape_page tool.
 * @param params - The parameters to validate
 * @returns ValidationResult with errors for invalid parameters
 */
export function validateScrapeParams(params: unknown): ValidationResult {
  const errors: ValidationError[] = [];

  if (typeof params !== 'object' || params === null) {
    errors.push({ field: 'params', message: 'Parameters must be an object' });
    return { valid: false, errors };
  }

  const p = params as Record<string, unknown>;

  // Validate required url parameter
  if (!('url' in p)) {
    errors.push({ field: 'url', message: 'Missing required parameter: url' });
  } else {
    // Use the URL validator for the url field
    const urlResult = validateUrl(p.url);
    if (!urlResult.valid) {
      errors.push(...urlResult.errors);
    }
  }

  // Validate optional render_js parameter
  if ('render_js' in p && p.render_js !== undefined) {
    if (typeof p.render_js !== 'boolean') {
      errors.push({ field: 'render_js', message: 'render_js must be a boolean' });
    }
  }

  // Validate optional premium parameter
  if ('premium' in p && p.premium !== undefined) {
    if (typeof p.premium !== 'boolean') {
      errors.push({ field: 'premium', message: 'premium must be a boolean' });
    }
  }

  return { valid: errors.length === 0, errors };
}