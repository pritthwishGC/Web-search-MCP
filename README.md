# Web Search MCP Server

A Model Context Protocol (MCP) server that provides web search and page scraping capabilities, deployed on Cloudflare Workers.

## Features

- **Web Search** - Search the web using Serper API (Google Search)
- **Page Scraping** - Extract content from web pages using ScrapingDog API
- **Cloudflare Workers** - Serverless deployment with global edge distribution
- **MCP Compatible** - Works with any MCP-compatible client (Claude, Kiro, etc.)

## Tools

### `web_search`
Search the web using Google via Serper API.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `query` | string | Yes | The search query |
| `num_results` | number | No | Number of results (1-100, default: 10) |
| `search_type` | string | No | Type: `search`, `news`, or `images` |

### `scrape_page`
Extract content from a web page.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `url` | string | Yes | The URL to scrape |
| `render_js` | boolean | No | Enable JavaScript rendering |
| `premium` | boolean | No | Use premium proxies for difficult sites |

## Project Structure

```
├── src/
│   ├── index.ts              # Main entry point & request router
│   ├── clients/
│   │   ├── serper.ts         # Serper API client
│   │   ├── serper.test.ts
│   │   ├── scrapingdog.ts    # ScrapingDog API client
│   │   └── scrapingdog.test.ts
│   ├── handlers/
│   │   ├── mcp.ts            # MCP JSON-RPC handler
│   │   ├── mcp.test.ts
│   │   ├── sse.ts            # SSE session handler
│   │   └── sse.test.ts
│   ├── tools/
│   │   ├── registry.ts       # Tool registry
│   │   ├── web-search.ts     # Web search tool
│   │   └── scrape-page.ts    # Scrape page tool
│   └── validators/
│       ├── index.ts          # Input validators
│       └── index.test.ts
├── wrangler.toml             # Cloudflare Workers config
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## Prerequisites

- Node.js 18+
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/)
- [Serper API Key](https://serper.dev/) - For web search
- [ScrapingDog API Key](https://www.scrapingdog.com/) - For page scraping
- Cloudflare account

## Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/pritthwishGC/Web-search-MCP.git
   cd Web-search-MCP
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up local environment variables**
   
   Create a `.dev.vars` file in the root directory:
   ```
   SERPER_API_KEY=your_serper_api_key_here
   SCRAPINGDOG_API_KEY=your_scrapingdog_api_key_here
   ```

4. **Run locally**
   ```bash
   npm run dev
   ```

## Deployment

1. **Login to Cloudflare**
   ```bash
   npx wrangler login
   ```

2. **Set API secrets**
   ```bash
   npx wrangler secret put SERPER_API_KEY
   # Enter your Serper API key when prompted

   npx wrangler secret put SCRAPINGDOG_API_KEY
   # Enter your ScrapingDog API key when prompted
   ```

3. **Deploy**
   ```bash
   npm run deploy
   ```

   Your MCP server will be available at:
   ```
   https://web-search-mcp-server.<your-subdomain>.workers.dev
   ```

## Updating API Keys

### Via CLI (Recommended)
```bash
# Update Serper API key
npx wrangler secret put SERPER_API_KEY

# Update ScrapingDog API key
npx wrangler secret put SCRAPINGDOG_API_KEY
```

### Via Cloudflare Dashboard
1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com)
2. Navigate to **Workers & Pages** → **web-search-mcp-server**
3. Click **Settings** → **Variables and Secrets**
4. Edit the secret values and save

No redeployment needed — secrets update immediately.

## MCP Client Configuration

Add this to your MCP client configuration:

```json
{
  "mcpServers": {
    "web-search": {
      "url": "https://web-search-mcp-server.<your-subdomain>.workers.dev/mcp"
    }
  }
}
```

### Kiro IDE
- **Workspace config**: `.kiro/settings/mcp.json`
- **User config**: `~/.kiro/settings/mcp.json`

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/mcp` | MCP JSON-RPC endpoint (stateless HTTP transport) |
| `GET` | `/sse` | SSE connection endpoint |
| `POST` | `/message` | MCP message endpoint (SSE transport) |
| `GET` | `/health` | Health check |

## Running Tests

```bash
# Run tests once
npm test

# Run tests in watch mode
npm run test:watch
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start local development server |
| `npm run deploy` | Deploy to Cloudflare Workers |
| `npm test` | Run tests |
| `npm run test:watch` | Run tests in watch mode |

## Environment Variables

| Variable | Description |
|----------|-------------|
| `SERPER_API_KEY` | API key for Serper (Google Search) |
| `SCRAPINGDOG_API_KEY` | API key for ScrapingDog (Web Scraping) |

## License

MIT

## Author

[pritthwishGC](https://github.com/pritthwishGC)
