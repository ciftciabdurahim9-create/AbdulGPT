const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StreamableHTTPClientTransport
} = require("@modelcontextprotocol/sdk/client/streamableHttp.js");

const MCP_SERVER_URL = process.env.MCP_SERVER_URL;
const MCP_TOKEN = process.env.MCP_TOKEN;

async function abdulgptWebSearch(query) {
  if (!MCP_SERVER_URL || !MCP_TOKEN) {
    throw new Error("MCP bağlantı ayarları eksik.");
  }

  const temizSorgu = String(query || "").trim().slice(0, 1000);

  if (!temizSorgu) {
    throw new Error("Arama sorgusu boş olamaz.");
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
    const url = new URL(MCP_SERVER_URL);

    if (url.protocol !== "https:" && url.hostname !== "localhost") {
      throw new Error("MCP adresi HTTPS kullanmalı.");
    }

    transport = new StreamableHTTPClientTransport(url, {
      requestInit: {
        headers: {
          Authorization: `Bearer ${MCP_TOKEN}`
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

    const text = Array.isArray(result?.content)
      ? result.content
          .filter(item => item.type === "text")
          .map(item => item.text)
          .join("\n")
      : "";

    return {
      ok: !result?.isError,
      result: String(text).slice(0, 20000)
    };
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("MCP isteği zaman aşımına uğradı.");
    }

    throw new Error("MCP arama hizmetine şu anda ulaşılamıyor.");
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
  abdulgptWebSearch
};
