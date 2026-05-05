# Pipeline de Inteligência de Pontos de Fidelidade

[![Stack](https://img.shields.io/badge/stack-n8n%20%7C%20Node.js%20%7C%20Redis%20%7C%20PostgreSQL%20%7C%20Docker-blue)](https://n8n.io)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

> [English](README.md) | **Português**

Um pipeline automatizado de inteligência para programas de fidelidade, construído sobre o [n8n](https://n8n.io). Ele faz scraping de taxas de conversão de pontos de múltiplos programas diariamente, transforma HTML bruto e JSON em relatórios ranqueados e os entrega em um grupo de WhatsApp — resiliente a mudanças de layout e inconsistências de API.

---

## Impacto de Negócio

Esta arquitetura substitui uma **rotina diária manual e propensa a erros** de verificação de sites de fidelidade por um **pipeline de inteligência 100% automatizado e 24/7**:

- **Zero entrada manual de dados** — elimina erros de transcrição e oportunidades perdidas
- **Relatórios diários ranqueados** — parceiros ordenados por valor de pontos, entregues no horário programado
- **Scraping resiliente a layout** — parser DOM simulado sobrevive a redesigns de site melhor que seletores CSS frágeis
- **Tolerância a erros de API** — trata inconsistências conhecidas (ex: `amout` vs `amount`) via fallback
- **Higiene por blacklist** — parceiros irrelevantes (agências de viagem, parques temáticos, etc.) filtrados automaticamente

O resultado: estrategistas de fidelidade sempre sabem as melhores oportunidades de acúmulo sem abrir um navegador.

---

## Visão Geral da Arquitetura

```
Cron Trigger (Diário às 11:00)     Manual Trigger
        │                                │
        └────────────┬───────────────────┘
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
┌──────────────┐          ┌──────────────┐
│ Livelo       │          │ Esfera       │
│ HTTP GET     │          │ HTTP GET     │
│ (página HTML)│          │ (API JSON)   │
└──────┬───────┘          └──────┬───────┘
       │                         │
       ▼                         ▼
┌──────────────┐          ┌──────────────┐
│ Format       │          │ Format       │
│ Parser HTML  │          │ Parser JSON  │
│ + Transform  │          │ + Transform  │
└──────┬───────┘          └──────┬───────┘
       │                         │
       ▼                         ▼
┌──────────────┐          ┌──────────────┐
│ Espera 10s   │          │ Espera 0s    │
│ (rate limit) │          │              │
└──────┬───────┘          └──────┬───────┘
       │                         │
       ▼                         ▼
┌──────────────┐          ┌──────────────┐
│ Enviar       │          │ Enviar       │
│ Relatório    │          │ Relatório    │
│ WhatsApp     │          │ WhatsApp     │
└──────────────┘          └──────────────┘
       │                         │
       └────────────┬────────────┘
                    ▼
                   END
```

---

## Por que Esta Arquitetura?

### Resiliência Contra Mudanças de Layout

Sites de programas de fidelidade mudam sua estrutura HTML com frequência. Scraping tradicional baseado em seletores CSS ou XPath quebra a cada redesign. Este pipeline usa um **parser DOM simulado com rastreamento de profundidade** (`getFirstTagContent`) que:

- Localiza elementos por atributos `data-testid` (mais estáveis que classes CSS)
- Rastreia a profundidade de aninhamento de `<div>` para extrair conteúdo sem depender de um caminho DOM fixo
- Fallback elegante: se um tipo de cartão de paridade estiver ausente (BAU, PROMOTION, CLUB), o parser continua com o próximo

### Normalização de Dupla Fonte

Livelo retorna HTML bruto; Esfera retorna JSON estruturado. O pipeline normaliza ambos no mesmo formato de relatório ranqueado via funções compartilhadas em `transform-logic.js`:

| Etapa | Caminho Livelo | Caminho Esfera |
|------|-------------|-------------|
| Obter | HTTP GET → HTML | HTTP GET → JSON |
| Parsear | `data-testid` rastreador de profundidade | `items[].externalInfo` |
| Filtrar | Blacklist + tipo de cartão | Blacklist + `accumulationProductType` |
| Transformar | `extrairPontos()` + `agruparERanquear()` | Mesmas funções compartilhadas |
| Entregar | WhatsApp via Evolution API | Mesmo |

### Rate Limiting via Wait Nodes

O scraper Livelo inclui um nó de espera de 10 segundos antes de enviar a mensagem. Isso evita padrões agressivos de scraping e permite que a Evolution API processe mensagens sequencialmente.

---

## Estrutura do Projeto

```
.
├── workflows/
│   └── loyalty-points-pipeline.json    # Workflow n8n sanitizado
├── scripts/
│   ├── transform-logic.js              # Compartilhado: decode, extrair, agrupar, formatar
│   └── transform-logic.test.js         # Testes unitários (17 casos)
├── docker-compose.yml                  # n8n + PostgreSQL 16 + Redis 7
├── .env.example                        # Template de variáveis de ambiente
├── .gitignore
├── README.md                           # Versão em Inglês
└── README.pt.md                        # Este arquivo (Português)
```

---

## Início Rápido

### Pré-requisitos

- Docker & Docker Compose
- Uma instância Evolution API (gateway WhatsApp)
- URLs de programas de fidelidade (alvos de scraping)

### 1. Clonar & Configurar

```bash
git clone https://github.com/seu-usuario/n8n-loyalty-intelligence-pipeline.git
cd n8n-loyalty-intelligence-pipeline

cp .env.example .env
# Edite .env com suas chaves de API, JID do grupo e URLs de scraping
```

### 2. Iniciar a Stack

```bash
docker compose up -d
```

### 3. Importar o Workflow

1. Abra `http://localhost:5678` e faça login
2. Navegue para **Configurações → Credenciais** e configure:
   - Evolution API
   - Redis (host: `redis`, senha do `.env`)
   - PostgreSQL (host: `postgres`, credenciais do `.env`)
3. Vá para **Workflows → Importar de Arquivo** e selecione `workflows/loyalty-points-pipeline.json`
4. **Vincular credenciais**: O diálogo de importação solicitará o mapeamento. Selecione as credenciais configuradas no passo 2.
5. Ative o workflow

### 4. Executar Testes

```bash
node --test scripts/transform-logic.test.js
```

---

## Principais Nós do Workflow

| Nó | Tipo | Função |
|------|------|---------|
| Cron Trigger (Diário às 11:00) | Schedule | Executa o pipeline todos os dias às 11:00 |
| Manual Trigger | Manual | Execução sob demanda para testes |
| Livelo Request | HTTP Request | Busca listagem de parceiros como HTML bruto |
| Esfera Request | HTTP Request | Busca listagem de parceiros como JSON |
| Format Message - Livelo | Code (JS) | Parseia HTML via DOM simulado, extrai pontos, filtra, ranqueia |
| Format Message - Esfera | Code (JS) | Parseia JSON, filtra por tipo, extrai pontos, ranqueia |
| Wait Livelo | Wait | Atraso de 10s para rate limiting |
| Send Livelo Report | Evolution API | Envia relatório ranqueado para grupo WhatsApp |
| Send Esfera Report | Evolution API | Envia relatório ranqueado para grupo WhatsApp |

---

## Lógica de Transformação Compartilhada

Ambos os Code Nodes delegam a `scripts/transform-logic.js`:

| Função | Responsabilidade |
|----------|---------------|
| `decodificarEntidades(str)` | Converte entidades HTML (`&#9992;` → `✈`, `&amp;` → `&`) |
| `extrairPontos(texto)` | Extrai pontos inteiros de strings formatadas (`1.500 pontos` → `1500`) |
| `estaNaBlacklist(nome, list)` | Busca por substring case-insensitive na lista de exclusão |
| `agruparERanquear(entradas, programa)` | Agrupa por valor de pontos decrescente, ordena alfabeticamente, formata relatório |

Extrair essas funções para um módulo testável garante que a lógica do pipeline seja verificável independentemente do runtime do n8n.

---

## Personalização

### Adaptando para Outros Programas de Fidelidade

1. **Adicione um novo nó HTTP Request** apontando para a URL de listagem de parceiros
2. **Adicione um nó Format Message** com lógica de parsing específica para a estrutura HTML/JSON daquele programa
3. **Conecte** através da mesma função `agruparERanquear()` para formatação consistente de relatório
4. **Adicione uma variável de blacklist** para o novo programa e filtre adequadamente

### Ajustando o Horário

Edite o nó Cron Trigger no n8n ou modifique `rule.interval` no JSON do workflow para alterar a frequência de execução.

### Alterando o Canal de Entrega

Os nós Evolution API podem ser trocados por qualquer canal de mensagem suportado pelo n8n — Telegram, Slack, email ou webhooks personalizados.

---

## Destaques Técnicos

- **Parser HTML por rastreamento de profundidade**: Evita caminhos DOM frágeis contando a profundidade de aninhamento de `<div>` em vez de depender de seletores fixos
- **Resiliência a erros de API**: O parser Esfera trata o erro de digitação conhecido `amout`/`amount` via acesso a propriedade com fallback
- **Blacklist via variáveis de ambiente**: Exclusões de parceiros são configuráveis sem modificar o código do workflow
- **Trigger duplo**: Cron para relatórios diários programados + Manual para execuções ad-hoc
- **Módulo de transformação compartilhado**: Lógica testável e reutilizável extraída dos Code Nodes do n8n

---

## Stack

| Componente | Tecnologia | Função |
|-----------|-----------|------|
| Orquestrador | [n8n](https://n8n.io) | Automação de workflow e agendamento |
| Scraping | Node.js (n8n Code Nodes) | Parsing de HTML, extração de dados |
| Fila / Cache | Redis 7 | Rate limiting, caching |
| Persistência | PostgreSQL 16 | Logs de execução, estado do workflow |
| Mensageria | Evolution API | Entrega via WhatsApp |
| Infraestrutura | Docker Compose | Desenvolvimento local e deployment |

---

## Licença

MIT — veja [LICENSE](LICENSE) para detalhes.

---

*Este projeto é uma versão sanitizada e pronta para portfólio de um pipeline em produção que monitora valores de pontos de programas de fidelidade diariamente.*
