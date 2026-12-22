// Lê fotos de verdade e mostra o resultado e o gasto, para comparar modelos antes de vender.
// Uso: npm run testar-foto -- lista.jpg          (AI_MODEL escolhe o modelo)
import { readFileSync } from 'node:fs';
import { tipoDeArquivo } from '../src/auth.js';
import { loadConfig } from '../src/config.js';
import { createLeitor } from '../src/leitor.js';

const { anthropicKey, aiModel } = loadConfig();
const caminhos = process.argv.slice(2);
if (!anthropicKey || !caminhos.length) { console.error('Defina ANTHROPIC_API_KEY e informe pelo menos uma foto.'); process.exit(1); }
const ler = createLeitor({ apiKey: anthropicKey, model: aiModel });
console.log(`Modelo: ${aiModel}`);
for (const caminho of caminhos) {
  const bytes = readFileSync(caminho); const tipo = tipoDeArquivo(bytes);
  if (!tipo) { console.error(`${caminho}: use JPG, PNG, WebP ou PDF.`); process.exitCode = 1; continue; }
  try {
    const { itens, uso } = await ler([{ tipo, bytes }]);
    console.log(`\n${caminho}: ${itens.length} itens, ${uso.entrada} tokens de entrada e ${uso.saida} de saída`);
    for (const i of itens) console.log(`  ${i.qtd} x ${i.nome}   [na lista: ${i.linha}]`);
  } catch (err) { console.error(`${caminho}: ${err.mensagem ?? err.message}`); process.exitCode = 1; }
}
