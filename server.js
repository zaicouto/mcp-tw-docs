import { McpServer as Server } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { promises as fs } from "fs";
import path from "path";
import lunr from "lunr";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Agora __dirname é a pasta onde está o server.js
// Se quiser a raiz do repositório (pasta acima de src ou do próprio server.js):
const ROOT_DIR = path.resolve(__dirname); // ou path.resolve(__dirname, "..")

const DOCS_DIR = path.join(ROOT_DIR, "docs");

// Função auxiliar: remove JSX/tags HTML básicas
function stripJSX(content) {
  return content.replace(/<[^>]+>/g, ""); // remove qualquer <tag ...>
}

// Carrega todos os arquivos Markdown/MDX
async function loadDocs() {
  const files = await fs.readdir(DOCS_DIR);
  const docs = [];
  for (const file of files) {
    if (file.endsWith(".md") || file.endsWith(".mdx")) {
      const content = await fs.readFile(path.join(DOCS_DIR, file), "utf-8");
      const cleanContent = stripJSX(content);
      docs.push({ id: file, content: cleanContent });
    }
  }
  return docs;
}

// Cria índice de busca com lunr.js
async function createIndex(docs) {
  return lunr(function () {
    this.ref("id");
    this.field("content");

    docs.forEach((doc) => this.add(doc));
  });
}

const server = new Server(
  {
    name: "docs-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      registerTools: {},
    },
  }
);

let docs = [];
let index = null;

async function init() {
  docs = await loadDocs();
  index = await createIndex(docs);
}
await init();

// Ferramenta: buscar nos docs
server.registerTool("search_docs", "Busca nos arquivos de documentação", {
  input: {
    type: "object",
    properties: {
      query: { type: "string" },
    },
    required: ["query"],
  },
  async execute({ query }) {
    const results = index.search(query).slice(0, 5); // top 5 resultados
    return {
      results: results.map((r) => ({
        file: r.ref,
        snippet:
          docs.find((d) => d.id === r.ref)?.content.slice(0, 200) + "...",
      })),
    };
  },
});

// Ferramenta: obter página inteira
server.registerTool(
  "get_doc_page",
  "Retorna o conteúdo de um arquivo de documentação",
  {
    input: {
      type: "object",
      properties: {
        file: { type: "string" },
      },
      required: ["file"],
    },
    async execute({ file }) {
      const doc = docs.find((d) => d.id === file);
      if (!doc) return { error: "Arquivo não encontrado" };
      return { content: doc.content };
    },
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
