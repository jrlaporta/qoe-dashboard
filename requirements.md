# Requisitos — Dashboard de Evolução QOE

## Objetivo

Disponibilizar um painel web em português para acompanhar a evolução da nota média de QOE por cidade e por porta, com foco em identificar perda de performance.

## Fonte e atualização

- A fonte é uma planilha Excel na qual cada coluna numérica representa um dia do mês.
- O upload informa o mês de referência no formato `AAAA-MM`; o nome do arquivo pode ser usado apenas como identificação.
- A aplicação deve manter o histórico no banco de dados e abrir sempre com a última importação válida.
- Uma nova planilha atualiza somente o mês informado e não apaga meses anteriores.
- A importação deve validar o arquivo, ignorar células vazias, rejeitar dados sem cidade/porta identificáveis e registrar auditoria básica.

## Regra de negócio

- Uma porta é **ofensora** quando sua média de QOE do período analisado é menor que 80.
- Comparativo diário: nota atual menos a nota do dia anterior.
- Comparativo semanal: média dos últimos 7 dias menos a média dos 7 dias anteriores.
- No início do mês, os cálculos podem usar dados dos últimos dias do mês anterior.
- Quando não houver histórico suficiente, o painel deve informar que o comparativo ainda não está disponível.

## Dashboard

- Mostrar automaticamente o mês mais recente importado.
- Exibir nota média geral, total de portas, ofensores, percentual de ofensores, variação diária e variação semanal.
- Mostrar evolução diária da nota média com referência visual em 80.
- Mostrar ranking de cidades por nota, queda, quantidade de ofensores e percentual de ofensores.
- Permitir selecionar um dia e clicar em uma cidade.
- Ao selecionar cidade/dia, mostrar as portas prioritárias com nota atual, nota anterior, variação diária, média semanal atual, média semanal anterior, variação semanal e status.
- Classificar portas como ofensora, nova ofensora, piorando, em recuperação ou recuperada quando houver dados comparáveis.
- Permitir exportar a visão detalhada filtrada para CSV no navegador.

## Acesso

- A aplicação usa o login protegido do projeto e mantém endpoints de dados protegidos no servidor.
- Somente usuário autenticado pode consultar dados; upload é reservado ao usuário administrador.

## Fora do escopo inicial

- Agendamento automático de leitura de e-mail ou pasta compartilhada.
- Alertas por e-mail/WhatsApp.
- Mapa geográfico.
- Integrações externas de BI.
