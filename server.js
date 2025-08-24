#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";
import lunr from "lunr";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const DOCS_DIR = join(__dirname, "docs");

// Estado global
let docs = [];
let index = null;

// Função para limpar conteúdo JSX
function stripJSX(content) {
  return content
    .replace(/^import .+$/gm, "")
    .replace(/^export .+$/gm, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\n\s*\n/g, "\n\n")
    .trim();
}

// Função para carregar docs
function loadDocs() {
  try {
    const files = readdirSync(DOCS_DIR);
    docs = [];

    for (const file of files) {
      if (file.endsWith(".md") || file.endsWith(".mdx")) {
        const content = readFileSync(join(DOCS_DIR, file), "utf-8");
        const clean = stripJSX(content);
        docs.push({ id: file, content: clean });
      }
    }

    console.error(`Carregados ${docs.length} documentos`);

    // Cria índice de busca
    if (docs.length > 0) {
      index = lunr(function () {
        this.ref("id");
        this.field("content");

        docs.forEach((doc) => this.add(doc));
      });
      console.error("Índice de busca criado");
    }
  } catch (error) {
    console.error("Erro ao carregar docs:", error);
    docs = [];
    index = null;
  }
}

const server = new Server(
  {
    name: "tailwind-docs",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "search_docs",
        description: "Busca nos arquivos de documentação do Tailwind CSS",
        inputSchema: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Termo de busca",
            },
          },
          required: ["query"],
        },
      },
      {
        name: "get_doc_page",
        description: "Retorna conteúdo completo de um arquivo",
        inputSchema: {
          type: "object",
          properties: {
            file: {
              type: "string",
              description: "Nome do arquivo (ex: flex.mdx)",
            },
          },
          required: ["file"],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case "search_docs": {
      if (!index || docs.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: "❌ Índice de busca não disponível",
            },
          ],
        };
      }

      const query = args.query || "";
      const results = index.search(query).slice(0, 5);

      if (results.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: `❌ Nenhum resultado para "${query}". Tente: flex, grid, colors, spacing, etc.`,
            },
          ],
        };
      }

      let output = `🔍 **${results.length} resultados para "${query}"**:\n\n`;

      results.forEach((r, i) => {
        const doc = docs.find((d) => d.id === r.ref);
        const snippet = doc ? doc.content.slice(0, 300) + "..." : "N/A";

        output += `**${i + 1}. ${r.ref}** (score: ${r.score.toFixed(2)})\n`;
        output += `${snippet}\n\n---\n\n`;
      });

      return {
        content: [{ type: "text", text: output }],
      };
    }

    case "get_doc_page": {
      const filename = args.file || "";
      const doc = docs.find((d) => d.id === filename);

      if (!doc) {
        const available = docs.slice(0, 10).map((d) => d.id);
        return {
          content: [
            {
              type: "text",
              text: `❌ "${filename}" não encontrado.\n\n**Alguns arquivos disponíveis:**\n${available
                .map((f) => `• ${f}`)
                .join("\n")}\n\n*Total: ${docs.length} arquivos*`,
            },
          ],
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `# 📄 ${filename}\n\n${doc.content}`,
          },
        ],
      };
    }

    default:
      throw new Error(`Ferramenta desconhecida: ${name}`);
  }
});

async function main() {
  loadDocs();

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("✅ Servidor Tailwind Docs conectado!");
}

main().catch(console.error);
