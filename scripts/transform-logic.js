/**
 * Transform Logic — Loyalty Points Intelligence Pipeline
 *
 * Shared utilities used by the n8n Code Nodes for both Livelo and Esfera
 * loyalty program scrapers. Extracted here for testability and reuse.
 *
 * Responsibilities:
 *   1. HTML entity decoding (&#9992; → aircraft symbol)
 *   2. Numeric point extraction from formatted strings
 *   3. Blacklist-based partner filtering
 *   4. Group-by-point-value with alphabetical secondary sort
 *   5. Ranked report formatting
 */

// ---------------------------------------------------------------------------
// 1. HTML Entity Decoder
// ---------------------------------------------------------------------------

/**
 * Decodes common HTML entities found in scraped loyalty program pages.
 * Handles decimal (&#65;), hex (&#x41;), and named (&amp;) entities.
 *
 * @param  {string} str — raw text potentially containing HTML entities
 * @return {string}     — decoded plain text
 */
function decodificarEntidades(str) {
  if (!str) return '';

  return str
    .replace(/&#(\d+);/g,   (_, dec) => String.fromCharCode(dec))
    .replace(/&#x([a-f0-9]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/gi,  '&')
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi,   '<')
    .replace(/&gt;/gi,   '>');
}

// ---------------------------------------------------------------------------
// 2. Numeric Point Extractor
// ---------------------------------------------------------------------------

/**
 * Extracts the first integer from a formatted point string.
 * Handles Brazilian thousand-separator format ("1.500 pontos" → 1500).
 *
 * @param  {string} texto — e.g. "1.500 pontos a cada R$ 1,00"
 * @return {number}       — integer point value, or 0 if none found
 */
function extrairPontos(texto) {
  if (!texto) return 0;

  // Remove thousand separators (dots) used in Brazilian number formatting
  const textoLimpo = texto.replace(/\./g, '');
  const match = textoLimpo.match(/\d+/);

  return match ? parseInt(match[0], 10) : 0;
}

// ---------------------------------------------------------------------------
// 3. Blacklist Filter
// ---------------------------------------------------------------------------

/**
 * Checks whether a partner name matches any term in the blacklist.
 * Matching is case-insensitive and substring-based.
 *
 * @param  {string}   nome      — partner display name
 * @param  {string[]} blacklist — lowercased exclusion terms
 * @return {boolean}            — true if the partner should be excluded
 */
function estaNaBlacklist(nome, blacklist) {
  if (!nome || !blacklist.length) return false;

  const nomeMinusculo = nome.toLowerCase();
  return blacklist.some(termo => nomeMinusculo.includes(termo));
}

// ---------------------------------------------------------------------------
// 4. Group, Sort & Rank
// ---------------------------------------------------------------------------

/**
 * Groups partner entries by point value, sorts groups descending,
 * and sorts partners alphabetically within each group.
 *
 * @param  {Array<{ nome: string, texto: string, valor: number }>} entradas
 * @param  {string} programa — loyalty program name (for report header)
 * @return {{ relatorioFormatado: string, rankingEstruturado: Array }}
 */
function agruparERanquear(entradas, programa) {
  // Group by point value
  const grupos = {};
  entradas.forEach(item => {
    if (!grupos[item.valor]) grupos[item.valor] = [];
    grupos[item.valor].push(item);
  });

  // Sort point values descending
  const pontuacoesOrdenadas = Object.keys(grupos).sort((a, b) => b - a);

  // Build ranked report
  const hoje = new Date().toLocaleDateString('pt-BR');
  let relatorioFormatado = `*Pontos ${programa} - ${hoje}*\n\n`;

  const rankingEstruturado = [];

  pontuacoesOrdenadas.forEach(ponto => {
    if (ponto === '0') return;

    const palavraPonto = ponto === '1' ? 'ponto' : 'pontos';
    relatorioFormatado += `${ponto} ${palavraPonto}\n`;

    // Alphabetical sort within group
    grupos[ponto].sort((a, b) => a.nome.localeCompare(b.nome));

    grupos[ponto].forEach(item => {
      relatorioFormatado += `  ${item.nome} - ${item.texto}\n`;

      rankingEstruturado.push({
        pontos: ponto,
        parceiro: item.nome,
        detalhe: item.texto,
      });
    });

    relatorioFormatado += '\n';
  });

  return { relatorioFormatado, rankingEstruturado };
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

module.exports = {
  decodificarEntidades,
  extrairPontos,
  estaNaBlacklist,
  agruparERanquear,
};
