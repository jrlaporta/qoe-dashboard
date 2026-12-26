# Arquitetura e design — Dashboard de Evolução QOE

## Arquitetura

Aplicação web full-stack em React/TypeScript com Express, tRPC e Drizzle ORM, usando o banco MySQL gerenciado do projeto. O frontend consulta o backend por tRPC; o upload de Excel usa uma rota multipart autenticada no Express. O pacote `xlsx` transforma a planilha em registros normalizados `data + cidade + porta + score`.

Tabelas principais:

- `users`: usuários do login do projeto, já fornecida pelo template.
- `qoe_imports`: auditoria de cada importação por mês, arquivo, usuário, quantidade de linhas, dias e status.
- `qoe_scores`: fatos diários por cidade/porta, com chave única por `data + cidade + porta`.

O painel carrega apenas agregados do mês vigente e uma lista compacta de portas prioritárias. Ao clicar em cidade/dia, consulta o detalhamento e calcula os comparativos com a janela anterior, incluindo dados do mês anterior quando necessário. O histórico fica no banco; a interface sempre seleciona a última importação válida por padrão.

## Design

Três direções consideradas:

1. **Operação de rede** — azul petróleo, superfícies claras e acentos âmbar; linguagem de centro de controle. Probabilidade 0,06.
2. **Observatório de performance** — marinho profundo, cartões de dados e verde-lima para recuperação. Probabilidade 0,08.
3. **Planilha executiva** — neutros quentes, azul cobalto e vermelho de alerta. Probabilidade 0,07.

Escolhida: **Operação de rede**.

### Design Movement

Dashboard operacional editorial: precisão de central de operações com hierarquia de relatório executivo, sem aparência de template administrativo genérico.

### Core Principles

- Sinal primeiro: quedas, ofensores e anomalias são visíveis antes da informação secundária.
- Contexto no clique: toda métrica relevante leva a uma lista acionável.
- Densidade controlada: tabelas informativas com espaçamento suficiente para leitura rápida.
- Confiança: data da atualização, período e regras aparecem sempre próximos dos dados.

### Color Philosophy

Marinho e azul petróleo sugerem infraestrutura e estabilidade. Verde é reservado para recuperação e desempenho saudável; âmbar indica atenção; vermelho coral é usado apenas para ofensores e quedas relevantes. O fundo quase branco mantém a leitura longa confortável.

### Layout Paradigm

Cabeçalho de comando no topo, faixa de indicadores em cartões compactos, gráfico principal ocupando a largura e uma bancada dividida entre ranking de cidades e fila de portas prioritárias. O detalhamento surge como painel de trabalho abaixo, preservando o contexto da seleção.

### Signature Elements

- Etiqueta de período em formato de “janela ativa”.
- Linha de referência QOE 80 nos gráficos.
- Delta com seta e cor sem depender apenas de cor: sempre acompanhado de sinal e texto.

### Interaction Philosophy

Clicar em cidade, dia ou porta reduz o espaço de busca e mantém filtros visíveis. A seleção é persistente durante a sessão, com estados vazios e mensagens de histórico insuficiente explícitos.

### Animation

Transições curtas de 150–220ms em foco, filtros e atualização dos cartões. Nenhuma animação decorativa contínua; gráficos entram com fade/slide discreto somente na primeira carga.

### Typography System

Inter para interface e números; títulos em peso 700, métricas em 700/800, corpo em 400/500. Rótulos de tabela em 11–12px com espaçamento de letras levemente aumentado.

### Brand Essence

O painel é o ponto de decisão para equipes que precisam encontrar rapidamente onde a rede perdeu qualidade. Personalidade: preciso, atento, acionável.

### Brand Voice

- “Onde a performance caiu?”
- “Selecione uma cidade para abrir as portas prioritárias.”

### Wordmark & Logo

Marca textual “QOE / MONITOR” com um pequeno sinal de três barras descendentes/ascendentes, representando tendência e intervenção.

### Signature Brand Color

Azul petróleo `#0B3558`.
