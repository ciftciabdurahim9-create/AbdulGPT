const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StreamableHTTPClientTransport
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");

async function mcpWebSearch(query) {
  const serverUrl = process.env.MCP_SERVER_URL;
  const token = process.env.MCP_TOKEN;

  if (!serverUrl || !token) {
    throw new Error("MCP bağlantı ayarları eksik.");
  }

  const temizSorgu = String(query || "").trim().slice(0, 300);

  if (temizSorgu.length < 2) {
    throw new Error("Arama sorgusu geçersiz.");
  }

  const url = new URL(serverUrl);

  if (
    url.protocol !== "https:" &&
    url.hostname !== "localhost"
  ) {
    throw new Error("MCP bağlantısı HTTPS kullanmalı.");
  }

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 20000);

  const client = new Client({
    name: "abdulgpt",
    version: "1.0.0"
  });

  let transport;

  try {
    transport = new StreamableHTTPClientTransport(url, {
      requestInit: {
        headers: {
          Authorization: `Bearer ${token}`
        },
        signal: controller.signal
      }
    });

    await client.connect(transport);

    const result = await client.callTool({
      name: "abdulgpt_web_search",
      arguments: {
        query: temizSorgu
      }
    });

    if (result?.isError) {
      throw new Error("MCP arama aracı hata verdi.");
    }

    const raw = (result?.content || [])
      .filter(item => item.type === "text")
      .map(item => item.text)
      .join("\n");

    if (!raw) {
      throw new Error("MCP boş yanıt döndürdü.");
    }

    let parsed;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("MCP yanıtı okunamadı.");
    }

    return {
      answer: typeof parsed.answer === "string"
        ? parsed.answer
        : null,

      results: Array.isArray(parsed.results)
        ? parsed.results.slice(0, 5).map(item => ({
            title: String(item.title || "").slice(0, 300),
            url: String(item.url || "").slice(0, 1000),
            content: String(item.content || "").slice(0, 1200)
          }))
        : []
    };

  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("MCP isteği zaman aşımına uğradı.");
    }

    throw new Error("MCP internet araması başarısız.");
  } finally {
    clearTimeout(timeout);

    try {
      await client.close();
    } catch (_) {}

    try {
      await transport?.close();
    } catch (_) {}
  }
}

module.exports = {
  mcpWebSearch
};
