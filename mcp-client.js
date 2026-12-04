
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StreamableHTTPClientTransport
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");

async function mcpWebSearch(query) {
  const baseUrl = String(process.env.MCP_SERVER_URL || "")
    .trim()
    .replace(/\/+$/, "");

  const token = String(process.env.MCP_TOKEN || "").trim();

  if (!baseUrl) {
    throw new Error("MCP_SERVER_URL eksik.");
  }

  if (!token) {
    throw new Error("MCP_TOKEN eksik.");
  }

  if (typeof query !== "string" || query.trim().length < 2) {
    throw new Error("Geçersiz arama sorgusu.");
  }

  const client = new Client({
    name: "abdulgpt-backend",
    version: "1.0.0"
  });

  const transport = new StreamableHTTPClientTransport(
    new URL(baseUrl + "/mcp"),
    {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    }
  );

  try {
    await client.connect(transport);

    const result = await client.callTool({
      name: "abdulgpt_web_search",
      arguments: {
        query: query.trim().slice(0, 300)
      }
    });

    if (result?.isError) {
      throw new Error("MCP arama işlemi başarısız.");
    }

    const textContent = result?.content?.find(
      item => item.type === "text"
    );

    if (!textContent?.text) {
      throw new Error("MCP yanıtı boş.");
    }

    const data = JSON.parse(textContent.text);

    return {
      answer: data.answer || null,
      results: Array.isArray(data.results)
        ? data.results.slice(0, 5)
        : [],
      warning: data.warning || null
    };

  } finally {
    await client.close().catch(() => {});
  }
}

module.exports = { mcpWebSearch };
