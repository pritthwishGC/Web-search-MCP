# 🔍 Web Search MCP Server

<p align="center">
  <img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Cloudflare Workers"/>
  <img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/MCP-Protocol-blueviolet?style=for-the-badge" alt="MCP"/>
</p>

<p align="center">
  A powerful <b>Model Context Protocol (MCP)</b> server that brings web search and page scraping capabilities to your AI assistants! 🚀
</p>

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🌐 **Web Search** | Search the web using Google via Serper API |
| 📄 **Page Scraping** | Extract content from any webpage using ScrapingDog |
| ⚡ **Edge Deployment** | Runs on Cloudflare Workers for ultra-low latency |
| 🔌 **MCP Compatible** | Works with Claude, Kiro, and any MCP client |
| 🔒 **Secure** | API keys stored as encrypted secrets |

---

## 🛠️ Tools

### 🔎 `web_search`
Search the web using Google via Serper API.

```json
{
  "query": "latest AI news",
  "num_results": 10,
  "search_type": "search"
}
```

| Parameter | Type | Required | Description |
|-----------|------|:--------:|-------------|
| `query` | string | ✅ | The search query |
| `num_results` | number | ❌ | Results count (1-100, default: 10) |
| `search_type` | string | ❌ | `search` \| `news` \| `images` |

---

### 📄 `scrape_page`
Extract content from a web page.

```json
{
  "url": "https://example.com",
  "render_js": true,
  "premium": false
}
```

| Parameter | Type | Required | Description |
|-----------|------|:--------:|-------------|
| `url` | string | ✅ | The URL to scrape |
| `render_js` | boolean | ❌ | Enable JavaScript rendering |
| `premium` | boolean | ❌ | Use premium proxies |

---

## 📁 Project Structure

```
📦 Web-search-MCP
├── 📂 src/
│   ├── 📄 index.ts              # 🚀 Main entry & router
│   ├── 📂 clients/
│   │   ├── 📄 serper.ts         # 🔍 Serper API client
│   │   └── 📄 scrapingdog.ts    # 🐕 ScrapingDog client
│   ├── 📂 handlers/
│   │   ├── 📄 mcp.ts            # 📡 MCP JSON-RPC handler
│   │   └── 📄 sse.ts            # 📺 SSE session handler
│   ├── 📂 tools/
│   │   ├── 📄 registry.ts       # 📋 Tool registry
│   │   ├── 📄 web-search.ts     # 🔎 Search tool
│   │   └── 📄 scrape-page.ts    # 📄 Scrape tool
│   └── 📂 validators/
│       └── 📄 index.ts          # ✅ Input validators
├── 📄 wrangler.toml             # ⚙️ Cloudflare config
├── 📄 package.json
├── 📄 tsconfig.json
└── 📄 vitest.config.ts
```

---

## 📋 Prerequisites

Before you begin, ensure you have:

- ✅ **Node.js 18+** installed
- ✅ **Cloudflare account** ([Sign up free](https://dash.cloudflare.com/sign-up))
- ✅ **Serper API Key** ([Get one here](https://serper.dev/))
- ✅ **ScrapingDog API Key** ([Get one here](https://www.scrapingdog.com/))

---

## 🚀 Quick Start

### 1️⃣ Clone & Install

```bash
git clone https://github.com/pritthwishGC/Web-search-MCP.git
cd Web-search-MCP
npm install
```

### 2️⃣ Configure Local Environment

Create a `.dev.vars` file:

```env
SERPER_API_KEY=your_serper_api_key_here
SCRAPINGDOG_API_KEY=your_scrapingdog_api_key_here
```

### 3️⃣ Run Locally

```bash
npm run dev
```

🎉 Server running at `http://localhost:8787`

---

## ☁️ Deployment

### Step 1: Login to Cloudflare
```bash
npx wrangler login
```

### Step 2: Set Your API Secrets 🔐
```bash
npx wrangler secret put SERPER_API_KEY
# 📝 Enter your Serper API key when prompted

npx wrangler secret put SCRAPINGDOG_API_KEY
# 📝 Enter your ScrapingDog API key when prompted
```

### Step 3: Deploy 🚀
```bash
npm run deploy
```

✅ Your MCP server is now live at:
```
https://web-search-mcp-server.<your-subdomain>.workers.dev
```

---

## 🔑 Updating API Keys

### 💻 Via CLI (Recommended)

```bash
# 🔄 Update Serper API key
npx wrangler secret put SERPER_API_KEY

# 🔄 Update ScrapingDog API key  
npx wrangler secret put SCRAPINGDOG_API_KEY
```

### 🌐 Via Cloudflare Dashboard

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com)
2. Navigate to **Workers & Pages** → **web-search-mcp-server**
3. Click **Settings** → **Variables and Secrets**
4. Click ✏️ **Edit** next to the secret
5. Enter new value and **Save**

> 💡 **No redeployment needed!** Secrets update immediately.

---

## 🔌 MCP Client Configuration

Add this to your MCP client config:

```json
{
  "mcpServers": {
    "web-search": {
      "url": "https://web-search-mcp-server.<your-subdomain>.workers.dev/mcp"
    }
  }
}
```

### 📍 Config File Locations

| Client | Location |
|--------|----------|
| 🟦 **Kiro (Workspace)** | `.kiro/settings/mcp.json` |
| 🟦 **Kiro (User)** | `~/.kiro/settings/mcp.json` |
| 🟣 **Claude Desktop** | `claude_desktop_config.json` |

---

## 🌐 API Endpoints

| Method | Path | Description |
|:------:|------|-------------|
| `POST` | `/mcp` | 📡 MCP JSON-RPC endpoint |
| `GET` | `/sse` | 📺 SSE connection |
| `POST` | `/message` | 💬 MCP messages (SSE) |
| `GET` | `/health` | 💚 Health check |

---

## 🧪 Testing

```bash
# Run tests once
npm test

# Run tests in watch mode
npm run test:watch
```

---

## 📜 Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | 🔧 Start local dev server |
| `npm run deploy` | 🚀 Deploy to Cloudflare |
| `npm test` | 🧪 Run tests |
| `npm run test:watch` | 👀 Watch mode |

---

## 🔐 Environment Variables

| Variable | Description |
|----------|-------------|
| `SERPER_API_KEY` | 🔍 Serper API key for Google Search |
| `SCRAPINGDOG_API_KEY` | 🐕 ScrapingDog API key for scraping |

---

## 📄 License

MIT © [pritthwishGC](https://github.com/pritthwishGC)

---

<p align="center">
  Made with ❤️ for the MCP community
</p>

<p align="center">
  ⭐ Star this repo if you find it useful!
</p>
