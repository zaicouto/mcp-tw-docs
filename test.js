import { promises as fs } from "fs";
import path from "path";
import lunr from "lunr";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = path.resolve(__dirname);
const DOCS_DIR = path.join(ROOT_DIR, "docs");

// Função auxiliar: remove JSX/tags HTML básicas
function stripJSX(content) {
  return content.replace(/<[^>]+>/g, ""); // remove qualquer <tag ...>
}

// Carrega todos os arquivos Markdown/MDX
async function loadDocs() {
  try {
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
  } catch (error) {
    console.error("Erro ao carregar docs:", error);
    return [];
  }
}

// Cria índice de busca com lunr.js
async function createIndex(docs) {
  return lunr(function () {
    this.ref("id");
    this.field("content");

    docs.forEach((doc) => this.add(doc));
  });
}

// Teste direto das funções
async function test() {
  console.log("🔄 Testando carregamento de documentos...");
  
  const docs = await loadDocs();
  console.log(`📄 ${docs.length} documentos carregados`);
  
  if (docs.length > 0) {
    console.log(`📝 Primeiro documento: ${docs[0].id} (${docs[0].content.length} caracteres)`);
    
    console.log("🔄 Criando índice de busca...");
    const index = await createIndex(docs);
    
    console.log("🔍 Testando busca por 'flex'...");
    const results = index.search("flex").slice(0, 3);
    console.log(`✅ ${results.length} resultados encontrados:`);
    
    results.forEach((r, i) => {
      const doc = docs.find((d) => d.id === r.ref);
      console.log(`  ${i + 1}. ${r.ref} (score: ${r.score.toFixed(2)})`);
      console.log(`     ${doc?.content.slice(0, 100)}...`);
    });
    
    console.log("\n🔍 Testando busca por arquivo específico...");
    const flexDoc = docs.find(d => d.id === "flex.mdx");
    if (flexDoc) {
      console.log(`✅ Arquivo flex.mdx encontrado (${flexDoc.content.length} caracteres)`);
      console.log(`     Prévia: ${flexDoc.content.slice(0, 200)}...`);
    } else {
      console.log("❌ Arquivo flex.mdx não encontrado");
    }
    
  } else {
    console.log("❌ Nenhum documento carregado");
  }
}

test().catch(console.error);
