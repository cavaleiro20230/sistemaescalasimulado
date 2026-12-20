# Manual do Usuário - Sistema de Gestão de Escalas (FEMAR)

Este guia prático tem como objetivo orientar todos os usuários sobre as funcionalidades, fluxos de trabalho e boas práticas do sistema de escala semanal.

---

## 1. Visão Geral do Sistema
O sistema foi desenvolvido para organizar o regime de trabalho híbrido (Presencial vs. Home Office). Ele garante que a equipe esteja distribuída de forma eficiente, mantendo um registro histórico e auditável de todas as alocações.

### 1.1. Perfis de Acesso
O que você vê no sistema depende do seu perfil:
- **Colaborador:** Apenas visualiza a escala do seu próprio setor.
- **Coordenador:** Monta a escala do seu setor, mas precisa de aprovação superior para publicar.
- **Gerente de Área:** Monta, edita e publica a escala do seu setor diretamente.
- **Administrador (RH/TI):** Gerencia todos os setores, usuários, permissões e configurações globais.

---

## 2. Acesso e Segurança

### 2.1. Login
Existem duas formas de entrar no sistema:
1. **Login de Rede (AD/LDAP):** Se o seu usuário foi importado do sistema da empresa, use seu usuário e senha padrão do computador.
2. **Login Local:** Se você é um usuário externo ou administrativo específico, use a senha definida pelo administrador.

### 2.2. Alteração de Senha
Você pode alterar sua senha a qualquer momento clicando no seu **nome (canto superior direito)** > **Alterar Senha**. 
*Nota: Se você usa o login de rede, a senha deve ser alterada no sistema principal da empresa (Active Directory).*

---

## 3. Gestão da Escala (Para Gestores e Coordenadores)

A tabela principal é o seu centro de trabalho.

### 3.1. Datas da Escala
Na barra lateral esquerda, selecione a **Data de Início** (geralmente a segunda-feira). O sistema calculará automaticamente a data de fim.

### 3.2. Editando a Grade
- **Alterar Status:** Clique na caixa de seleção de um dia (Seg a Sex) e escolha entre `FEMAR` (Presencial), `HOME` (Remoto), `FOLGA`, `CURSO`, etc.
- **Adicionar Comentários:** Clique no ícone de balão azul ao lado do status. Use para justificar exceções (ex: "Trabalho externo no cliente X").
- **Ações em Massa:** Selecione vários colaboradores pelas caixas de seleção na esquerda. Uma barra aparecerá no rodapé permitindo mudar o status de todos de uma só vez.

### 3.3. Ferramentas Inteligentes (IA)
- **Gerar com IA:** Clique no botão e escreva naturalmente: *"Coloque João de Home na terça e o restante da equipe presencial na quarta"*. A IA preencherá a tabela para você.
- **Importar de PDF:** Se você já tem uma lista em PDF, arraste o arquivo para esta ferramenta. A IA lerá os nomes e setores e os adicionará automaticamente à tabela.

### 3.4. Programar Férias e Afastamentos (Preenchimento Automático)
Quem possui permissão para editar a escala pode agendar períodos de férias ou afastamentos com preenchimento automático:
- **Como acessar:** Clique no botão **"Programar Férias"** na barra lateral esquerda ou no ícone de calendário na linha do colaborador na tabela.
- **Configuração do período:** Selecione um ou vários colaboradores, informe a **Data de Início** e **Término**, escolha o status desejado (ex.: `FÉRIAS`, `ATESTADO`) e, se desejar, adicione uma observação.
- **Preenchimento automático:** O sistema preenche todas as semanas abrangidas pelo período — inclusive semanas futuras que ainda não tenham sido abertas — e exibe um indicador visual nos dias programados do colaborador.
- **Regra de precedência (`FERIADO > FÉRIAS`):** Caso uma ou mais datas do período de férias coincidam com feriados oficiais ativos cadastrados na tabela de feriados (incluindo feriados recorrentes anuais), o feriado tem prioridade absoluta. Nessas datas, o sistema mantém ou grava o status `FERIADO` (em vez de `FÉRIAS`) tanto no preenchimento automático, na cópia de semanas e na grade semanal quanto na consolidação dos relatórios de BI e capacidade operacional.
- **Opções avançadas:** É possível optar por sobrescrever marcações já preenchidas, incluir finais de semana, **Reaplicar** um agendamento, **Editar** datas ou **Excluir** (escolhendo entre remover apenas o agendamento ou limpar também os dias já preenchidos na escala).

---

## 4. Fluxo de Trabalho: Salvar vs. Publicar

Este é o ponto mais importante para garantir que a escala seja oficializada corretamente.

### 4.1. Salvar (Rascunho)
Clique em **"Salvar Alterações"** frequentemente enquanto estiver montando a escala.
- **O que acontece:** Os dados são gravados no banco de dados.
- **Comprovantes:** Um PDF de "segurança" é gerado automaticamente e listado na parte inferior da tela. Se você cometer um erro, pode baixar o comprovante anterior para consultar como estava.

### 4.2. Solicitar Aprovação (Fluxo do Coordenador)
Se você não tem autonomia para publicar:
1. Clique em **"Solicitar Aprovação"**.
2. Informe o e-mail do seu Gerente.
3. O Gerente receberá um e-mail com a escala e um botão **"Aprovar e Publicar"**. Ao clicar, a escala é oficializada sem que ele precise entrar no sistema.

### 4.3. Publicar (Oficializar)
Quando a escala estiver pronta:
1. Clique em **"Publicar Escala"**.
2. **O que acontece:** 
   - A versão é salva permanentemente no **Histórico**.
   - O e-mail oficial é enviado para o RH.
   - O PDF oficial é baixado para o seu computador.

---

## 5. Visualizações e Relatórios

### 5.1. Dashboard
Clique em **"Dashboard"** para ver gráficos de pizza e barras com a distribuição da equipe. É ideal para conferir se o escritório ficará muito vazio ou muito cheio em um determinado dia.

### 5.2. Relatórios Operacionais e Analíticos
Clique em **"Relatórios"** no cabeçalho ou na barra lateral para abrir a central de relatórios. Além das visões operacionais tradicionais (**Resumo e Carga por Setor**, **Carga Detalhada por Usuário**, **Relatório de Exceções**, **Distribuição de Status por Setor**, **Resumo Operacional (Folha)**, **Espelho de Ponto Manual** e **Auditoria**), o sistema conta com quatro novos relatórios gerenciais focados em ocupação, equilíbrio híbrido, governança de prazos e capacidade operacional.

---

### 5.3. Taxa de Ocupação e Lotação Física Prevista

#### 1. Para que serve
Ajuda chefias, RH e administração predial a dimensionar postos de trabalho, salas e infraestrutura do escritório, identificando em quais dias da semana a sede fica mais cheia ou mais vazia e comparando a presença prevista com a capacidade física de cada departamento.

#### 2. Como acessar e filtrar
- **Onde encontrar:** Abra **Relatórios** e clique no botão **"Ocupação & Lotação Física"** na barra superior de **Visões** (ou escolha **BI Gerencial (Fase 1 - MVP) > Taxa de Ocupação e Lotação Física** no campo *Tipo de Relatório*).
- **Filtros disponíveis:**
  - **Período:** Datas de início e fim no topo do modal, ou atalhos rápidos (**Semana Atual**, **Mês Atual**, **Ciclo RH**).
  - **Departamento / Setor:** Filtra um setor específico ou **TODOS** os setores permitidos ao seu perfil.
  - **Modalidade / Status Analisado:** Escolha entre **Presencial FEMAR (Padrão)**, **Todos Presenciais (FEMAR + Externo)**, **Home Office (Teletrabalho)** ou outro status cadastrado no sistema.
- **Exportação:** Clique em **Exportar CSV** (gera planilha com separador `;`) ou em **Gerar PDF** no cabeçalho do modal.

#### 3. Como interpretar os indicadores e colunas
- **Cartões de resumo:**
  - **Presença Prevista (%):** Total de alocações na modalidade escolhida dividido pelo total de alocações aplicáveis no período.
  - **Pico na Semana (Seg–Sex):** Dia da semana com maior taxa média de presença prevista e a data pontual com maior quantidade de pessoas.
  - **Média Diária Prevista:** Quantidade média de pessoas por dia útil previstas na modalidade selecionada.
  - **Lotação vs. Capacidade:** Quando o setor possui postos físicos cadastrados (*Configurações > Setores*), mostra o percentual médio e de pico sobre os postos disponíveis. Caso nenhum setor do filtro tenha capacidade configurada, exibe o total de registros **Sem Escala (`--`)**.
- **Gráficos:**
  - **Taxa de Presença Prevista por Dia da Semana (%):** Colunas de segunda a sexta. O dia de pico aparece em azul-marinho escuro; dias que caíram integralmente em feriado ficam em cinza.
  - **Composição Média Diária da Equipe (Pessoas/Dia):** Barras empilhadas comparando a modalidade analisada, Home Office, registros **Sem Escala (`--`)** e **Férias/Feriados/Licenças**.
- **Tabela *Comparativo de Ocupação Prevista por Departamento*:** Exibe **Colab.**, **Base Aplicável**, **Previsto/HOME**, **Home Office**, **Férias/Fer./Lic.**, **Sem Escala (`--`)**, **% Presença**, **Média / Pico Dia** e **Capac. / Lotação** (destacada em vermelho se o pico ultrapassar `100%` dos postos físicos).
- **Exemplo prático de leitura:** Um setor com 10 colaboradores em 20 dias úteis soma 200 slots totais. Se houver 20 slots de férias/feriados, a **Base Aplicável** será `180`. Com `108` dias marcados como `FEMAR`, a **% Presença** será `60,0%` (`108 ÷ 180`), com média de `5,4` pessoas/dia. Se o setor tiver `6` postos físicos e o maior dia tiver `7` pessoas, a coluna **Capac. / Lotação** indicará `117% pico`, sinalizando necessidade de revezamento.

#### 4. Regras e cuidados de interpretação
- **Presença prevista vs. confirmada:** O relatório reflete exclusivamente o que foi planejado/registrado na escala, sem cruzamento com ponto eletrônico ou catraca.
- **Base aplicável (denominador):** Feriados oficiais, férias programadas e licenças/atestados/folgas são deduzidos automaticamente do denominador para não distorcer a taxa real de presença.
- **Células sem escala (`--`):** Permanecem dentro da **Base Aplicável** para não inflar artificialmente o percentual de ocupação quando uma semana ainda estiver incompleta.
- **Sinalização de governança:** A *Nota Metodológica* exibe alertas caso tenham ocorrido edições pós-publicação ou republicações no período analisado.

---

### 5.4. Distribuição de Carga Híbrida (Home Office x Presencial)

#### 1. Para que serve
Apoia gestores e RH no acompanhamento do equilíbrio do regime híbrido entre os colaboradores, verificando quem está utilizando mais ou menos trabalho remoto e identificando concentrações de Home Office às segundas e sextas-feiras.

#### 2. Como acessar e filtrar
- **Onde encontrar:** Abra **Relatórios** e clique em **"Carga Híbrida (Home x Presencial)"** na barra de **Visões** (ou selecione **BI Gerencial (Fase 1 - MVP) > Distribuição de Carga Híbrida (HOME x Presencial)**).
- **Filtros disponíveis:**
  - **Período:** Datas livres no topo ou atalhos **Semana Atual**, **Mês Atual** e **Ciclo RH**.
  - **Colaborador:** Busca textual pelo nome.
  - **Departamento / Setor:** Filtra um departamento ou todos os setores visíveis.
  - **Faixa de Dias em HOME:** Filtra colaboradores por volume de trabalho remoto no período (`Todas as faixas`, `0 dias em HOME (100% Presencial)`, `1 a 2 dias em HOME`, `3 a 5 dias em HOME`, `6+ dias em HOME`). Também é possível clicar diretamente em uma barra do gráfico de faixas para filtrar a tabela.
- **Exportação:** Botão **Exportar CSV** na barra do relatório ou **Gerar PDF** no cabeçalho do modal.

#### 3. Como interpretar os indicadores e colunas
- **Cartões de resumo:**
  - **Média de Dias HOME / Colab.:** Média de dias em trabalho remoto por colaborador no recorte, comparada à média de dias presenciais.
  - **Concentração Seg + Sex:** Percentual do total de dias `HOME` que acontecem às segundas ou sextas-feiras (`(HOME Seg + HOME Sex) ÷ Total HOME`). A referência uniforme em uma semana de 5 dias úteis é **40%** (`2 ÷ 5`).
  - **Volume HOME vs. Presencial:** Comparação direta da soma total de dias previstos em cada modalidade.
  - **Concentração Seg/Sex > 50%:** Quantidade de colaboradores em que mais da metade dos dias de Home Office ocorre na segunda ou na sexta-feira.
- **Gráficos:**
  - **Colaboradores por Faixa de Dias em HOME:** Mostra quantas pessoas se enquadram em cada faixa de volume remoto (clique em uma barra para filtrar/limpar a faixa).
  - **Distribuição Semanal do Home Office (Seg–Sex):** Volume de dias `HOME` por dia da semana; segundas e sextas aparecem destacadas em âmbar para facilitar a leitura visual.
- **Tabela *Tabela Analítica por Colaborador (Carga Híbrida)*:** Permite clicar nos cabeçalhos para ordenar por **Colaborador**, **Setor**, **Presencial**, **HOME**, **% Seg+Sex** ou **% HOME na Base**, exibindo ainda **HOME Seg / Sex**, **Ausências/Fer.**, **Sem Escala (`--`)** e **Faixa**. Valores de **% Seg+Sex** acima de `50%` recebem destaque em âmbar.
- **Exemplo prático de leitura:** Se uma colaboradora teve `4` dias de `HOME` no mês, sendo `2` na segunda-feira e `2` na sexta-feira, a coluna **HOME Seg / Sex** exibirá `2 / 2` e **% Seg+Sex** marcará `100,0%` em destaque âmbar, indicando concentração total nas extremidades da semana.

#### 4. Regras e cuidados de interpretação
- **Escala prevista vs. realizada:** Os números refletem o planejamento registrado na escala (não confirmam execução remota via ponto ou VPN).
- **Base de cálculo de `% HOME na Base`:** Divide os dias em `HOME` pelos dias úteis aplicáveis do colaborador (já descontados feriados, férias e licenças); dias sem escala (`--`) permanecem na base aplicável.
- **Interpretação da concentração Seg+Sex:** Percentuais próximos de `40%` representam distribuição equilibrada ao longo da semana útil. Concentrações acima de `50%` funcionam como sinalizador gerencial e devem ser avaliadas à luz das regras combinadas com cada equipe ou escala de rodízio.

---

### 5.5. Aderência e Pontualidade de Envio das Chefias

#### 1. Para que serve
Permite à diretoria, RH e governança acompanhar se as chefias estão enviando e publicando as escalas dentro do prazo estipulado para cada setor, medir o tempo médio de atraso e auditar exatamente o que foi alterado depois que a escala já havia sido publicada.

#### 2. Como acessar e filtrar
- **Onde encontrar:** Abra **Relatórios** e clique em **"Aderência & Prazos"** na barra de **Visões** (ou selecione **Governança & Capacidade (Fase 2) > Aderência e Pontualidade das Chefias**).
- **Filtros disponíveis:**
  - **Período:** Datas de início e fim ou atalhos **Mês Atual**, **Trimestre** e **Ciclo RH**.
  - **Gestor Responsável:** Filtra por chefia específica ou **Todos os Gestores**.
  - **Departamento / Setor:** Filtra por setor específico ou **TODOS**.
  - **Mês de Referência:** Recorta um mês específico dentro do período consultado.
  - **Indicador de Status:** Filtra por **Todos os Status**, **No prazo**, **Atenção (reedição / sem regra)** ou **Atrasado**.
- **Exportação:** **Exportar Entregas CSV**, **Exportar Alterações CSV** (exibido quando há edições pós-publicação no recorte) e **Gerar PDF**.

#### 3. Como interpretar os indicadores e colunas
- **Cartões de resumo:**
  - **Entregas no Prazo (%):** Percentual de publicações pontuais entre todas as entregas que possuem prazo configurável.
  - **Tempo Médio de Atraso:** Duração média de atraso considerando apenas as entregas atrasadas (e, logo abaixo, a média considerando todas as entregas avaliadas).
  - **Envios Atrasados:** Quantidade de publicações realizadas após o horário de corte efetivo.
  - **Alterações Pós-Publicação:** Total de mudanças em dias ou observações registradas após a publicação oficial da semana.
- **Gráfico e Consolidado:**
  - **Pontualidade por Gestor Responsável:** Barras empilhadas nas cores do semáforo (verde, âmbar e vermelho) por gestor.
  - **Consolidado por Gestor:** Ranking dos gestores ordenados por maior quantidade de atrasos e alterações pós-publicação, com **% Prazo**, **Atrasos**, **Atraso Méd.** e **Pós-Publ.**.
- **Tabela *Detalhamento das Entregas de Escala por Semana e Setor*:** Compara **Enviado Em (`submitted_at`)** com **Prazo Efetivo** (indicando abaixo se houve ajuste por feriado/fim de semana), **Atraso**, **Rev. / Pós-Publ.** e o semáforo da coluna **Status**:
  - **No prazo (Verde):** Entregue até o prazo efetivo, na 1ª revisão (`v1`) e sem edições pós-publicação.
  - **Atenção (Âmbar):** Entregue dentro do prazo, porém houve republicação (`v2+`), alteração retroativa pós-publicação ou o setor está configurado sem regra de prazo ativa.
  - **Atrasado (Vermelho):** Entregue após o prazo limite efetivo (`submitted_at > prazo efetivo`).
- **Tabela *Trilha de Alterações Retroativas Pós-Publicação*:** Mostra **Data/Hora**, **Semana**, **Setor**, **Colaborador**, **Campo/Dia** (`SEG`..`DOM` ou `Obs`), **De → Para**, **Motivo / Justificativa** (quando informado ao salvar) e **Alterado Por**.
- **Exemplo prático de leitura:** Se o prazo configurado de um setor era sexta-feira às `18:00`, mas essa sexta-feira era feriado nacional, a coluna **Prazo Efetivo** exibirá a segunda-feira seguinte às `18:00` com a observação `Ajustado: Feriado`. Se o gestor publicar na segunda-feira às `15:30`, a entrega será classificada como **No prazo**.

#### 4. Regras e cuidados de interpretação
- **Sem falsos positivos em feriados e fins de semana:** Quando o ajuste automático está ativo no setor (*Configurações > Setores*), prazos que caem em sábado, domingo ou feriado ativo cadastrado no sistema são postergados automaticamente para o próximo dia útil no mesmo horário de corte.
- **Configuração por setor:** Cada setor pode herdar a regra global de prazo, definir uma regra própria (semanal ou mensal) ou operar sem prazo (*Sem prazo*, que entra no semáforo **Atenção** e não contabiliza atraso).
- **Compatibilidade com histórico antigo:** Publicações anteriores à gravação do campo `submitted_at` utilizam `published_at` como referência (sinalizadas como `via published_at`). Alterações pós-publicação antigas vindas do log geral aparecem consolidadas com campo `legado`.

---

### 5.6. Impacto de Férias e Ausências na Produção Setorial

#### 1. Para que serve
Permite ao RH, chefias e planejamento operacional enxergar quantos dias úteis de trabalho cada setor perdeu efetivamente por férias, feriados, atestados/licenças e folgas, medindo a **Capacidade Operacional Líquida (%)** para planejar coberturas, remanejamentos e entregas em períodos críticos.

#### 2. Como acessar e filtrar
- **Onde encontrar:** Abra **Relatórios** e clique em **"Férias & Capacidade"** na barra de **Visões** (ou selecione **Governança & Capacidade (Fase 2) > Impacto de Férias e Ausências (Capacidade Líquida)**).
- **Filtros disponíveis:**
  - **Período:** Datas livres no topo ou atalhos **Mês Atual**, **Trimestre** e **Ciclo RH**.
  - **Departamento / Setor:** Filtra um departamento específico ou **TODOS**.
  - **Tipo de Ausência em Foco:** Permite focar em **Todas as Ausências e Feriados**, **Somente Férias**, **Somente Feriados**, **Somente Licenças / Atestados** ou **Somente Folgas / Faltas / Outros**.
  - **Granularidade da Tabela:** Alterne entre **Por Setor** (consolidado do período) e **Setor × Mês** (quebra mensal, ideal para trimestres).
- **Exportação:** **Exportar CSV** (respeita a granularidade ativa) e **Gerar PDF**.

#### 3. Como interpretar os indicadores e colunas
- **Cartões de resumo:**
  - **Capacidade Operacional Líquida (%):** Percentual da capacidade bruta que permaneceu disponível para operação (`Dias Líquidos ÷ Dias Úteis Brutos`), acompanhado do volume em dias-pessoa.
  - **Total Afastado / Feriados (ou Impacto do filtro selecionado):** Soma de dias-pessoa reduzidos pelo conjunto de ausências ou pelo tipo escolhido no filtro.
  - **Férias × Feriados:** Comparativo direto em dias-pessoa entre férias e feriados úteis no período.
  - **Licenças e Outras Ausências:** Soma e detalhamento entre atestados/licenças médicas e folgas/faltas/outros.
- **Gráfico *Capacidade Líquida vs. Dias Afastados por Departamento (Dias-Pessoa)*:** Barras empilhadas por setor comparando a capacidade líquida (azul-marinho) com as reduções por férias, feriados, licenças e folgas.
- **Tabela detalhada:** Exibe **Setor** (e **Mês** quando na visão `Setor × Mês`), **Colab.**, **Dias Úteis Brutos**, **Feriados**, **Férias**, **Licenças/Atest.**, **Folgas/Outros**, **Total Afastado** (ou **Foco Filtro**), **Dias Líquidos** e **Capacidade Líquida (%)** com semáforo de cores:
  - **Verde (`>= 85%`):** Disponibilidade operacional saudável.
  - **Âmbar (`70% a 84,9%`):** Redução moderada de capacidade; recomenda acompanhamento de coberturas.
  - **Vermelho (`< 70%`):** Impacto elevado de ausências/férias; atenção redobrada para redistribuição de demandas.
- **Exemplo prático de leitura:** Em um setor com `5` colaboradores em um mês com `20` dias úteis, os **Dias Úteis Brutos** são `100 dias-pessoa`. Se houver `1` feriado em dia útil (`5` dias-pessoa) e `15` dias-pessoa de férias programadas, o **Total Afastado** será `20`, restando `80 Dias Líquidos` e **Capacidade Líquida** de `80,0%` (faixa âmbar).

#### 4. Regras e cuidados de interpretação
- **Apenas dias úteis (Seg–Sex):** Sábados e domingos não entram nos **Dias Úteis Brutos** nem são descontados como perda operacional.
- **Sem dupla contagem:** Quando um feriado oficial recai durante as férias ou licença de um colaborador no mesmo dia útil, o sistema contabiliza o dia apenas uma vez seguindo a ordem de prioridade (**Feriados** → **Férias** → **Licenças/Atestados** → **Folgas/Outros**), evitando que a soma de perdas ultrapasse `100%`.
- **Dias sem escala (`--`):** Não são considerados afastamento e permanecem contabilizados dentro dos **Dias Líquidos** disponíveis.
- **Leitura por filtro focado:** Ao selecionar um tipo específico (por exemplo, *Somente Férias*), a capacidade líquida da linha continua refletindo todas as deduções reais do setor, enquanto a coluna **Foco Filtro** e o segundo cartão destacam apenas a fatia do motivo escolhido.

---

### 5.7. Auditoria e Notificação Automática de Escala Incompleta para o RH

#### 1. Para que serve
Permite ao RH e à gestão detectar instantaneamente setores que chegaram ao término do prazo regulamentar de preenchimento (`deadline_at`) com a escala incompleta ou com dias sem marcação (`--`). O sistema realiza uma auditoria automatizada em banco de dados e gera um comunicado formal e padronizado com o diagnóstico detalhado das pendências e dos colaboradores com lacunas, permitindo o disparo da notificação por e-mail com 1 clique para o RH e com cópia para a chefia do setor.

#### 2. Como acessar, configurar envio automático e filtrar
- **Envio Manual / Sob Demanda:** Abra **Relatórios**, selecione a visão **"Aderência & Prazos"** e clique no botão **"Auditar e Notificar RH"** na barra de ações superior.
- **Envio Automático Pós-Expediente:** Acesse **Configurações > Escala e Prazos**, localize o bloco **"Notificação Automática ao RH (Pós-Expediente)"** e ative a chave correspondente:
  - **Após o Prazo / Expediente do Setor:** Dispara automaticamente uma vez por ciclo assim que o horário limite configurado no setor (ou regra global) expirar somado à tolerância em minutos (ex.: 5 min após as 18:00).
  - **Diário após Fim do Expediente:** Verifica todos os dias úteis no horário programado (ex.: 18:05) e notifica o RH caso existam setores com lacunas.
  - **Teste Imediato:** O botão **"Verificar e Enviar Pendentes Agora"** permite rodar a auditoria automática na hora sem aguardar o fim do expediente.
- **Filtros e Parâmetros (Tela de Relatórios):**
  - **Semana:** Selecione a semana de referência da escala (segunda a sexta/domingo).
  - **Departamento / Setor:** Selecione o setor a ser auditado individualmente ou consulte o totalizador de setores pendentes no ciclo.
  - **Observação Adicional do Emissor:** Campo opcional para incluir orientações complementares do RH ou chefia (ex.: *"Solicitar regularização impreterivelmente até as 14h de hoje por motivo de fechamento do vale-transporte"*).
  - **Destinatário do RH:** E-mail de destino oficial (preenchido por padrão com o e-mail do RH cadastrado nas Configurações).
  - **Cópia (Cc) para Chefia:** Opção de marcar/desmarcar o envio de cópia direta para o gestor responsável cadastrado no setor.

#### 3. Como interpretar os indicadores e colunas
- **Taxa de Preenchimento (%):** Razão entre slots de dias úteis efetivamente preenchidos e o total de slots esperados no setor. Recebe destaque visual em verde (100%), âmbar (75% a 99%) ou vermelho (< 75%).
- **Slots Válidos vs. Faltantes:** Exibe o número de slots preenchidos, faltantes (`--`) e justificados por feriado/férias.
- **Prazo Limite & Status do Prazo:** Indica o dia/hora de corte configurado para o setor e sinaliza via badge:
  - **Dentro do Prazo (Verde):** O prazo de envio ainda está em aberto.
  - **Prazo Expirado (Âmbar/Vermelho):** O momento atual já ultrapassou o horário de corte configurado para o setor.
- **Tabela de Colaboradores com Escala Não Preenchida:** Lista nome a nome os colaboradores do setor, indicando os dias pontuais que ficaram sem preenchimento (ex.: `Segunda-feira (23/11)`, `Quarta-feira (25/11)`) e excluindo feriados e férias.
- **Pré-visualização do Comunicado:** Exibe o assunto e corpo renderizado formatado pelo sistema, com resumo executivo, tabela de pendências e orientação para regularização.

#### 4. Regras e cuidados de interpretação
- **Isenção de feriados e férias (sem falsos alertas):** Dias úteis da semana que coincidirem com feriados oficiais ativos ou períodos de férias/licenças aprovadas no cadastro de férias NÃO são cobrados nem classificados como pendência (`--`). O sistema os abona automaticamente do denominador do colaborador.
- **Proteção contra envios duplicados:** O agendador pós-expediente consulta a trilha de auditoria (`HR_INCOMPLETE_SCHEDULE_AUTO_ALERT_SENT`) para garantir que o mesmo setor e semana não recebam alertas automáticos repetidos no mesmo ciclo/dia, além de respeitar dias sem expediente e feriados cadastrados.
- **Auditoria de envio:** Disparos manuais ficam registrados sob a ação `HR_INCOMPLETE_SCHEDULE_ALERT_SENT` e disparos automáticos pós-expediente sob `HR_INCOMPLETE_SCHEDULE_AUTO_ALERT_SENT`.
- **Geração nativa e determinística:** A notificação é gerada instantaneamente com base direta nos registros do banco de dados, sem dependência de serviços externos ou de chaves de inteligência artificial.

---

## 6. Administração (Apenas para Admins)

### 6.1. Gestão de Usuários
No ícone de engrenagem, aba **Usuários**:
- **Ativação:** Usuários novos vindos do LDAP aparecem como "Pendentes". Você deve editar o perfil deles, atribuir um setor e as permissões de acesso antes que eles consigam logar.
- **Permissões:** Seja cuidadoso. Não dê permissão de "Editar Escala (Todos)" a menos que seja estritamente necessário.

### 6.2. Backups
- **Manual:** Baixe um arquivo `.zip` com tudo antes de grandes mudanças.
- **Automático:** Verifique se o backup diário está configurado para um horário de baixo uso (ex: 02:00h).

### 6.3. Auditoria
O ícone de relógio no topo exibe o **Log de Auditoria**. Use o botão **"Resumir com IA"** para que o sistema analise as centenas de logs técnicos e te dê um resumo em texto simples sobre quem alterou escalas ou acessou o sistema recentemente.

### 6.4. Notificação de Queda e Restabelecimento (Falta de Energia & Queda de Rede / Internet)
No menu de **Configurações -> E-mail e PDF** (seção visível e editável **exclusivamente por `SUPER_ADMIN`**):
- **Desabilitado por Padrão (`false` / `0`):** Todas as flags de notificação de queda de energia e de queda de rede/internet (incluindo alertas visuais de rede no navegador e grupos de destinatários) vêm **desabilitadas por padrão**. Enquanto estiverem desativadas, o sistema não envia alertas, não enfileira e-mails (`email_queue`) nem executa sondagens automáticas de rede em segundo plano.
- **Controle Exclusivo pelo `SUPER_ADMIN`:** Apenas o perfil `SUPER_ADMIN` pode ativar ou desativar individualmente as chaves de **Queda de Energia / Servidor** e **Queda de Rede / Internet**, configurar destinatários ou executar testes e diagnósticos (os demais usuários veem apenas um aviso de acesso restrito).
- **Monitor de Disponibilidade e Rede Contínuo (quando ativado):** O servidor emite sinais de "heartbeat" a cada 30 segundos e, caso a notificação de rede esteja habilitada, testa a conectividade externa de DNS e socket TCP.
- **Detecção de Queda de Energia (Servidor Offline):** Se a energia cair e o servidor for desligado, no momento em que ele religar, calcula o tempo que ficou fora do ar e avisa os responsáveis por e-mail.
- **Detecção de Queda de Rede / Internet (Servidor Ligado):** Se a internet ou o link de rede cair (mesmo com o servidor ligado em no-break ou gerador), o sistema detecta a interrupção. No instante exato em que o link de rede for restabelecido, o sistema dispara um e-mail informando que a comunicação externa e os serviços de escala voltaram a funcionar.
- **Aviso Visual em Tempo Real no Navegador:** Se a rede do usuário ou da organização oscilar durante o uso, uma barra no topo da tela avisa que a conexão caiu e que as alterações serão sincronizadas assim que a rede voltar.
- **Destinatários Configuráveis:** Permite notificar administradores, gestores/coordenadores setoriais, RH e listas adicionais (TI/Diretoria).
- **Simulações e Testes:** Há botões dedicados para **"Testar Aviso (Energia)"**, **"Testar Aviso (Rede)"** e **"Testar Rede"** em tempo real.

### 6.5. Fila de Contingência e Reenvio Automático (Instabilidade no Outlook 365 / SMTP)
No menu de **Configurações -> E-mail e PDF**:
- **Proteção contra Instabilidade do Provedor:** Se o servidor de e-mail configurado (como Microsoft Outlook 365 / Exchange Online ou Gmail) estiver sofrendo instabilidade ou fora do ar no momento de uma publicação, aprovação ou envio de relatório, o sistema não perde a mensagem e não trava a operação da escala.
- **Armazenamento Seguro na Fila (Caixa de Saída):** O e-mail completo (destinatários, assunto, corpo e anexos PDF/Backup) é gravado na fila de contingência do banco de dados.
- **Verificação de Estabilidade e Disparo Automático:** Um monitor em segundo plano verifica periodicamente a saúde do servidor SMTP (`transporter.verify()`). Assim que o Outlook 365 ou provedor SMTP voltar a responder normalmente, todos os e-mails retidos são disparados automaticamente na ordem em que foram criados.
- **Painel de Controle:** Os administradores podem visualizar o status do provedor (`Provedor Estável` / `Provedor Instável`), configurar o intervalo de checagem (ex: a cada 5 minutos), definir o limite de tentativas, forçar o processamento manual (**"Processar Fila"**) ou reenviar/remover itens individuais na tabela da Caixa de Saída.

---
*Desenvolvido pela Equipe de TI - Fundação de Estudos do Mar (FEMAR)*