# Revisão local de importação e exportação — 26/12/2026

## Ambiente e preservação

Testes de interface conduzidos no navegador integrado do chat, em http://127.0.0.1:3011. Uma tentativa anterior em Brave separado foi interrompida a pedido do usuário. Não foi considerada uma execução completa aprovada.

Banco exclusivamente PostgreSQL do Docker em loopback, porta 5433. Os testes usam esquema descartável separado. Nenhuma operação desta revisão foi executada nos bancos Neon ou nos projetos Vercel.

A carteira fictícia anterior permanece em `public`: 27 ativos, 972 registros mensais de posições, 278 operações e 260 movimentos de caixa. A conta descartável ao final tinha 1 ativo, 1 posição, 1 compra e 3 movimentos de caixa, incluindo a conversão. Os testes de integração criaram e removeram seus próprios esquemas. Só `public` e o esquema da sessão visual ativa permaneceram na inspeção.

## Correções

- Caixa e Conversões usam as moedas habilitadas, incluindo totais zerados. Validado com uma, duas e três moedas. Com uma moeda, a aba e o resumo de conversões ficam ocultos; a ação de converter já fica desabilitada.
- Corrigida a revisão bloqueada por Next dev normalizar o endereço interno 127.0.0.1 para localhost. A equivalência só vale em desenvolvimento, com host, protocolo e porta correspondentes. Produção continua exigindo origem exata; pedidos cross-site são rejeitados.
- Escolher outro arquivo limpa linhas, vínculos e confirmação anteriores. Um arquivo inválido não deixa a prévia anterior disponível para importação.
- Saldo insuficiente mostra mensagem específica em português.
- O formulário de bond recebe o identificador sem o prefixo BOND:. Campos pendentes e alguns rótulos foram corrigidos; ausência de valor nominal não acusa uma quantidade válida como inválida.
- O exemplo de bond usa um ISIN válido, mantendo a conclusão obrigatória do contrato na prévia.

## Testes automatizados

65 testes unitários aprovados em formato CSV/XLSX, símbolos, componentes, resumos, proteção de origem, moedas, lookup e contratos de bonds. Verificações de tipos, lint dos arquivos alterados e diff fazem parte da verificação final.

A bateria `scripts/test-transaction-import.ts` passou em esquema descartável Docker, cobrindo:

- Prévia com rollback; token ligado ao plano e ao usuário; confirmação final.
- Compras, vendas, depósitos, saques, impostos/taxas, conversões, dividendos, cupons e resgates.
- Ações brasileiras, ativos dos EUA, fundos em EUR, cripto, Tesouro Direto, CDB e bond internacional.
- Bond histórico vencido, resgate datado e venda parcial.
- Falta de saldo, posição insuficiente, propriedade de outro usuário, histórico incompleto e correspondências ambíguas.
- Exportação de sete colunas e reimportação com substituição exata; preservação de notas e taxas em terceira moeda.

## Testes visuais no navegador integrado

| Caso | Resultado observado |
| --- | --- |
| Depósito válido | Revisão, confirmação explícita, gravação e mensagem de sucesso |
| Compra B3:PETR4 | Vínculo correto, confirmação e posição atualizada |
| Download | Sete colunas, símbolo B3:PETR4 sem sufixo do provedor, notas literais |
| Reimportar download com substituição | Reconheceu três linhas existentes; confirmou sem duplicar |
| Conversão BRL para USD | USD comprado 20, BRL vendido 100, taxa BRL 1; EUR permaneceu zero |
| Uma/duas/três moedas | Resumos e aba Conversões acompanham a seleção |
| Valor negativo, data ausente/futura, movimento desconhecido | Revisão bloqueada |
| Bolsa incorreta | Pendente; não importado automaticamente |
| Ativo já cadastrado sem bolsa | Reconhecido |
| Ativo novo sem bolsa | Pendente de conclusão |
| Taxa ausente na compra | Revisão bloqueada |
| Conversão para a mesma moeda | Revisão bloqueada |
| CDB/bond incompleto | Conclusão obrigatória, sem gravação automática |
| Bond com prefixo | Formulário mostrou apenas o ISIN no campo ISIN/CUSIP |
| Remover linha inválida | Liberou a revisão das demais linhas |
| Saque maior que saldo | Rejeitado com mensagem de saldo insuficiente |
| Venda maior que posição | Rejeitada com mensagem específica |
| Arquivo vazio, cabeçalho ausente, coluna desconhecida | Rejeitados |
| Arquivo inválido após arquivo válido | Prévia anterior limpa; nenhuma revisão disponível |
| XLSX válido | Revisão concluída; aguardou confirmação explícita |
| XLSX com fórmula | Rejeitado, sem avaliação da fórmula |
| XLSX corrompido | Rejeitado |
| CSV de 26 MiB | Rejeitado pelo limite de 25 MB |
| Notas com quebra de linha | Leitura aceita; preservação exata também coberta por teste unitário |
| Exemplo baixado pelo próprio site | Leitura aceita; ativos novos exigem dados na prévia |

Não foi simulado todo provedor, país e contrato possível pela interface. Os fluxos de contratos completos foram cobertos pela integração; a interface foi usada para verificar pendências e bloqueios. Esta revisão não representa garantia absoluta para qualquer arquivo futuro.

## Limpeza

Removidos somente caches de compilação inativos:

- `.next-compact-check`: 1.009.334.441 bytes.
- `.next-import-check`: 1.378.898.996 bytes.
- `.next-vscode`: 658.358.012 bytes.

Total lógico liberado: 3.046.591.449 bytes, aproximadamente 3,05 GB. Mantidos fonte, migrações, configurações, credenciais, dependências, backups, imagens/volumes Docker e bancos. Nenhum arquivo de código foi eliminado como “não usado” sem comprovação suficiente.

A sessão visual descartável foi encerrada na limpeza posterior descrita abaixo; seu esquema foi removido.


## Limpeza posterior e retorno à carteira anterior

Concluído a pedido do usuário:

- Servidor descartável 3011 encerrado normalmente; esquema `upload_browser_1798309507855` removido pelo encerramento da ferramenta.
- Inspeção PostgreSQL confirmou somente o esquema da aplicação `public`. Bancos existentes: `postgres` (padrão do PostgreSQL) e `portfolio_local` (carteira fictícia preservada). Nenhum banco Neon/Vercel foi acessado.
- Servidor normal iniciado com `scripts/docker-local.sh start`, usando `.env.docker`, porta 3000 e somente o cache ativo `.next-docker`.
- Login e tela de posições verificados no navegador integrado: 27 posições; caixas USD 2.153,18, EUR 963,69 e BRL 2.041,23.
- Removidos os arquivos sintéticos CSV/XLSX temporários, resultados/logs/capturas desta rodada e os três downloads gerados pela conta descartável. Os CSVs originais fornecidos pelo usuário foram preservados.
- Removidos caches inativos `.next` das cópias antiga, hotfix e atual, além de `.next-upload-review`, cache regenerável de instalação do Graphify e metadados incrementais do TypeScript.
- Preservados backups, credenciais locais, volume/imagem Docker ativos, ferramentas necessárias, dependências em uso, testes de regressão, histórico Git e todas as alterações de fonte pendentes.
- As cópias `my-portifolio` e `selic-sync-hotfix` têm alterações não consolidadas; não foram excluídas. A segunda compartilha dependências com a primeira. O interpretador Python aparente duplicado é um link, não outra instalação.
- A revisão automática rejeitou uma proposta ampla de excluir logs/imagens/HTML em `work` e `release-private`, pois não havia comprovação individual de descarte. Essa exclusão ampla não foi executada. A limpeza foi restringida aos caminhos comprovadamente temporários listados abaixo.

Total lógico desta segunda limpeza: **5.641.844.023 bytes (~5,64 GB)**. Somando a primeira limpeza: **8.688.435.472 bytes (~8,69 GB)**. O valor lógico inclui um arquivo esparso de teste; não é uma medição da variação do espaço livre do disco.

Caminhos removidos nesta rodada (relativos ao checkout ou à pasta de trabalho indicada):

- `.next`: 1,992,560,460 bytes.
- `.next-upload-review`: 413,488,380 bytes.
- `artifacts/transaction-review`: 627,894 bytes.
- `../my-portifolio/.next`: 2,153,722,005 bytes.
- `../selic-sync-hotfix/.next`: 919,597,522 bytes.
- `../graphify-cache`: 133,391,741 bytes.
- `/private/tmp/portfolio-upload-review`: 27,278,554 bytes.
- `tsconfig.tsbuildinfo`: 1,175,715 bytes.
- `/Users/victor/Downloads/portfolio-2026-12-26.csv`: 282 bytes.
- `/Users/victor/Downloads/portfolio-example.csv`: 735 bytes.
- `/Users/victor/Downloads/portfolio-example (1).csv`: 735 bytes.
