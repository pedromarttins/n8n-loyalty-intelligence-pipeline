/**
 * Unit tests for transform-logic.js
 *
 * Usage: node --test scripts/transform-logic.test.js
 */

const { describe, it } = require('node:test');
const assert = require('node:assert');
const {
  decodificarEntidades,
  extrairPontos,
  estaNaBlacklist,
  agruparERanquear,
} = require('./transform-logic.js');

// ---------------------------------------------------------------------------
// decodificarEntidades
// ---------------------------------------------------------------------------

describe('decodificarEntidades', () => {
  it('decodes decimal HTML entities', () => {
    // &#9992; = ✈ (airplane)
    assert.strictEqual(decodificarEntidades('Voar &#9992; hoje'), 'Voar ✈ hoje');
  });

  it('decodes hex HTML entities', () => {
    // &#x2708; = ✈
    assert.strictEqual(decodificarEntidades('&#x2708;'), '✈');
  });

  it('decodes named entities (&amp;, &quot;, &lt;, &gt;)', () => {
    assert.strictEqual(
      decodificarEntidades('A &amp; B &quot;C&quot; &lt;D&gt;'),
      'A & B "C" <D>'
    );
  });

  it('returns empty string for falsy input', () => {
    assert.strictEqual(decodificarEntidades(''), '');
    assert.strictEqual(decodificarEntidades(null), '');
    assert.strictEqual(decodificarEntidades(undefined), '');
  });

  it('handles mixed entities in Brazilian partner names', () => {
    // Simulates an airline partner name with an aircraft icon encoded as entity
    const input = 'Azul Linhas A&#233;reas &#9992;';
    const result = decodificarEntidades(input);
    assert.ok(result.includes('Azul'));
    assert.ok(result.includes('✈'));
  });
});

// ---------------------------------------------------------------------------
// extrairPontos
// ---------------------------------------------------------------------------

describe('extrairPontos', () => {
  it('extracts integer from simple point string', () => {
    assert.strictEqual(extrairPontos('10 pontos'), 10);
  });

  it('handles Brazilian thousand-separator format', () => {
    // "1.500" with dot separator → 1500
    assert.strictEqual(extrairPontos('1.500 pontos'), 1500);
  });

  it('handles multi-thousand values', () => {
    assert.strictEqual(extrairPontos('10.000 pontos por real'), 10000);
  });

  it('extracts first number when multiple numbers exist', () => {
    // "a cada R$ 100, ganhe 500 pontos" → 100
    assert.strictEqual(extrairPontos('a cada R$ 100, ganhe 500 pontos'), 100);
  });

  it('returns 0 for empty or non-numeric input', () => {
    assert.strictEqual(extrairPontos(''), 0);
    assert.strictEqual(extrairPontos(null), 0);
    assert.strictEqual(extrairPontos('sem pontos'), 0);
  });

  it('handles API typo fallback (amout → points)', () => {
    // Simulates Esfera API typo where amount is misspelled as "amout"
    // The upstream code handles this; here we just verify extraction
    assert.strictEqual(extrairPontos('amout: 500'), 500);
  });
});

// ---------------------------------------------------------------------------
// estaNaBlacklist
// ---------------------------------------------------------------------------

describe('estaNaBlacklist', () => {
  const blacklist = ['travel agency', 'theme park', 'consorcio'];

  it('flags blacklisted partner by substring match', () => {
    assert.strictEqual(estaNaBlacklist('Decolar Travel Agency', blacklist), true);
  });

  it('is case-insensitive', () => {
    assert.strictEqual(estaNaBlacklist('THEME PARK TICKETS', blacklist), true);
  });

  it('returns false for non-blacklisted partner', () => {
    assert.strictEqual(estaNaBlacklist('Banco do Brasil', blacklist), false);
  });

  it('returns false for empty name or empty blacklist', () => {
    assert.strictEqual(estaNaBlacklist('', blacklist), false);
    assert.strictEqual(estaNaBlacklist('Partner', []), false);
  });
});

// ---------------------------------------------------------------------------
// agruparERanquear
// ---------------------------------------------------------------------------

describe('agruparERanquear', () => {
  it('groups partners by point value descending, then alphabetically', () => {
    const entradas = [
      { nome: 'Banco A', texto: '10 pontos', valor: 10 },
      { nome: 'Varejo C', texto: '5 pontos', valor: 5 },
      { nome: 'Banco B', texto: '10 pontos', valor: 10 },
    ];

    const { rankingEstruturado, relatorioFormatado } = agruparERanquear(entradas, 'Test');

    // First group: 10 points, alphabetically sorted
    assert.strictEqual(rankingEstruturado[0].parceiro, 'Banco A');
    assert.strictEqual(rankingEstruturado[0].pontos, '10');
    assert.strictEqual(rankingEstruturado[1].parceiro, 'Banco B');
    assert.strictEqual(rankingEstruturado[1].pontos, '10');
    // Second group: 5 points
    assert.strictEqual(rankingEstruturado[2].parceiro, 'Varejo C');
    assert.strictEqual(rankingEstruturado[2].pontos, '5');

    // Report contains header
    assert.ok(relatorioFormatado.includes('Pontos Test'));
  });

  it('skips zero-point entries', () => {
    const entradas = [
      { nome: 'Parceiro X', texto: '0 pontos', valor: 0 },
      { nome: 'Parceiro Y', texto: '10 pontos', valor: 10 },
    ];

    const { rankingEstruturado } = agruparERanquear(entradas, 'Test');
    assert.strictEqual(rankingEstruturado.length, 1);
    assert.strictEqual(rankingEstruturado[0].parceiro, 'Parceiro Y');
  });

  it('returns empty ranking for empty input', () => {
    const { rankingEstruturado } = agruparERanquear([], 'Test');
    assert.strictEqual(rankingEstruturado.length, 0);
  });

  it('handles singular "ponto" vs plural "pontos"', () => {
    const entradas = [
      { nome: 'Parceiro Unico', texto: '1 ponto', valor: 1 },
    ];

    const { relatorioFormatado } = agruparERanquear(entradas, 'Test');
    assert.ok(relatorioFormatado.includes('1 ponto'));
    assert.ok(!relatorioFormatado.includes('1 pontos'));
  });
});
