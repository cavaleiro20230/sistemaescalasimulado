# Manual Completo de Funcionalidades - Agendador de Trabalho Semanal

## 1. Introdução

Este documento serve como um guia completo para todas as funcionalidades do Sistema de Agendador de Trabalho Semanal. Ele foi projetado para auxiliar todos os níveis de usuários, desde colaboradores que apenas visualizam a escala até super administradores que gerenciam as configurações do sistema.

---

## 2. Visão Geral da Interface

A interface principal é dividida em três áreas principais:

-   **Cabeçalho Superior**: Mostra informações do usuário logado, sua função e dá acesso a painéis de **Configurações** e **Histórico de Auditoria** (dependendo das permissões).
-   **Barra de Controle (Lateral Esquerda)**: O centro de comando para todas as ações. Aqui você encontra filtros de data e setor, botões para adicionar colaboradores, salvar, publicar e acessar outras ferramentas.
-   **Tabela de Escala (Área Principal)**: Onde a escala semanal é exibida e editada.

---

## 3. Gerenciamento da Escala (Para Gestores e Coordenadores)

Esta é a principal área de trabalho para quem gerencia equipes.

### 3.1. Manipulando Colaboradores

-   **Adicionar**: Use o botão `+ Adicionar Colaborador` na barra lateral. Uma nova linha aparecerá na tabela, pronta para ser preenchida.
-   **Editar Nome e Setor**: Clique diretamente nos campos "Colaborador" ou "Departamento" na tabela para editar as informações.
-   **Excluir**: Clique no botão `Excluir` ao final da linha do colaborador.

### 3.2. Definindo Status Diários

Para cada dia da semana (Segunda a Sexta), clique na caixa de seleção para escolher um status (ex: `FEMAR`, `HOME`, `FOLGA`, `CURSO`). A cor da célula mudará para refletir a seleção, facilitando a visualização.

- **Regra de Precedência (`FERIADO > FÉRIAS`)**: No preenchimento automático de férias programadas, na cópia de semanas e na renderização da grade/BI, dias que coincidam com feriados oficiais ativos cadastrados no sistema (datas exatas ou recorrentes anuais) têm prioridade sobre o agendamento de férias, exibindo e salvando o status `FERIADO` em vez de `FÉRIAS`.

### 3.3. Adicionando Comentários

Ao lado de cada seletor de status, há um ícone de comentário. Clique nele para adicionar uma observação específica para aquele dia e colaborador (ex: "Consulta médica pela manhã"). Um ícone azul indica que um comentário já existe.

### 3.4. Ações em Massa

Quando você seleciona um ou mais colaboradores usando as caixas de seleção na primeira coluna, uma **barra de ações em massa** aparece na parte inferior da tela. Com ela, você pode aplicar um status específico a um dia da semana para todos os colaboradores selecionados de uma só vez.

### 3.5. Filtrando a Visualização

-   **Por Setor**: Use a caixa de seleção "Setor" na barra lateral para filtrar a exibição dos colaboradores. Usuários com permissão de "Admin" podem ver todos os setores. Gestores/Coordenadores veem apenas seu próprio setor.
-   **Por Data**: Use os campos "Semana Início" e "Semana Fim" para definir o período da escala. A data de fim é calculada automaticamente a partir da data de início.

---

## 4. Fluxo de Trabalho e Ações Principais

A barra lateral oferece um conjunto de ações poderosas para gerenciar o ciclo de vida da escala.

### 4.1. Salvar Rascunho

-   **Função**: Salva o estado atual da sua escala no sistema. Não notifica ninguém.
-   **Comprovante PDF**: Toda vez que você salva, um **comprovante em PDF** da escala é gerado e listado na parte inferior da página. Isso cria um histórico de salvamentos da sua sessão, permitindo que você baixe versões anteriores do seu trabalho.

### 4.2. Solicitar Aprovação (Fluxo do Coordenador)

-   **Para quem**: Usuários com perfil de "Coordenador", que podem preparar a escala mas não têm permissão para publicá-la diretamente.
-   **Como funciona**:
    1.  Clique em `Solicitar Aprovação`.
    2.  Na janela que se abre, insira o e-mail do seu gerente e adicione notas, se necessário.
    3.  O sistema envia um e-mail formatado para o gerente contendo a escala completa e suas notas. O gerente **não precisa acessar o sistema**; ele pode simplesmente responder ao e-mail para comunicar sua decisão.

### 4.3. Publicar Escala (Fluxo do Gerente/Admin)

-   **Função**: Finaliza e oficializa a escala da semana.
-   **Como funciona**:
    1.  Clique em `Publicar Escala`.
    2.  Adicione notas opcionais sobre a publicação.
    3.  Ao confirmar, o sistema:
        -   Salva uma versão permanente da escala no **Histórico**.
        -   Envia um e-mail com a escala para o RH e outros destinatários configurados.

### 4.4. Geração com Inteligência Artificial

-   **Função**: Preenche a escala automaticamente com base em instruções em linguagem natural.
-   **Como funciona**:
    1.  Clique em `Gerar com IA`.
    2.  Escreva um comando detalhado, como: "Na segunda, todos em FEMAR. Na quarta e sexta, João e Maria de HOME. Mauro de FOLGA na sexta."
    3.  A IA processará o pedido e preencherá a tabela. A escala gerada será salva como um rascunho.

### 4.5. Importação de Colaboradores via PDF

-   **Função**: Extrai nomes de colaboradores e seus setores de um arquivo PDF.
-   **Como funciona**:
    1.  Clique em `Importar de PDF`.
    2.  Envie um arquivo PDF (ex: uma escala antiga, lista de funcionários).
    3.  A IA analisará o documento e apresentará uma lista de nomes e departamentos encontrados.
    4.  Você pode selecionar quais dos novos colaboradores deseja adicionar à sua escala atual.

---

## 5. Relatórios e Visualizações

### 5.1. Dashboard de Estatísticas

-   Acesse clicando em `Dashboard` na barra lateral.
-   Mostra gráficos e métricas sobre a escala atual, incluindo:
    -   Total de colaboradores.
    -   Número de pessoas em "Presencial" e "Home Office" hoje.
    -   Gráfico de distribuição diária de status.
    -   Gráfico com o resumo semanal de alocação.

### 5.2. Geração de Relatórios em PDF

-   **PDF Completo**: O botão `Gerar PDF` cria um único arquivo com a escala de todos os colaboradores visíveis na tabela.
-   **PDF Individual**: Clique no ícone de PDF na linha de um colaborador para gerar um relatório contendo apenas a sua escala.
-   *O modo padrão (completo ou individual) para o botão principal pode ser definido nas configurações do sistema.*

### 5.3. Histórico de Publicações

-   **Acesse clicando em `Histórico` na barra lateral.
-   Exibe uma lista de todas as escalas que foram oficialmente publicadas.
-   Clique em uma versão para ver os detalhes exatos de como a escala estava no momento da publicação.

---

## 6. Administração do Sistema (Para Admins e Super Admins)

Acesse a área administrativa clicando no ícone de engrenagem no cabeçalho.

### 6.1. Gerenciamento de Usuários

-   **Adicionar, Editar e Excluir Usuários**: Controle total sobre as contas de acesso. O login é feito com o **nome de usuário**, que não pode ser alterado após a criação.
-   **Sincronização com AD/LDAP**: Ao executar a sincronização, o sistema busca novos usuários no diretório. Novos usuários são adicionados ao sistema na aba **"Usuários Pendentes"**. Um administrador deve então **"Ativar"** esses usuários, atribuindo-lhes um setor e as permissões adequadas para que possam acessar o sistema.
-   **Gerenciamento de Permissões**: Atribua permissões granulares para cada usuário, definindo exatamente o que eles podem ver e fazer. O sistema não usa "funções" fixas, mas sim um conjunto de permissões individuais para máxima flexibilidade.
-   **Reset de Senha**: Force a redefinição da senha de um usuário **local**. Usuários autenticados via LDAP devem ter suas senhas gerenciadas no Active Directory.

### 6.2. Gerenciamento de Setores e Status

-   **Setores**: Crie, renomeie ou exclua os departamentos/setores disponíveis no sistema.
-   **Status**: Personalize os status da escala (ex: `FÉRIAS`, `EXTERNO`), definindo um nome e um esquema de cores para cada um.

### 6.3. Histórico de Auditoria

-   **Função**: Registra todas as ações significativas realizadas no sistema: logins, alterações na escala, criação de usuários, etc.
-   **Resumo com IA**: Dentro da tela de auditoria, clique em `Resumir com IA` para obter um resumo em texto dos eventos mais importantes ocorridos, facilitando a identificação de padrões ou atividades incomuns.

### 6.4. Configurações de Sistema (Super Admin)

-   **Configurações de E-mail (SMTP)**: Configure os detalhes do servidor de e-mail que o sistema usará para enviar notificações.
-   **Notificações de Queda de Energia e Rede (Exclusivo `SUPER_ADMIN`)**: Todas as flags de notificação de energia e de rede vêm **desabilitadas por padrão (`false`/`0`)** (sem disparo de alertas, gravação na `email_queue`, avisos visuais de rede no navegador ou sondagens em segundo plano enquanto desativadas). Apenas o **`SUPER_ADMIN`** pode habilitar/desabilitar cada aviso individualmente, configurar destinatários ou executar testes e diagnósticos no painel e na API.
-   **Configurações de Sincronização (LDAP)**: Configure a integração com um diretório de usuários (como o Active Directory) para sincronizar contas. Quando a sincronização LDAP está **configurada e ativada**, o sistema adota um modelo de autenticação híbrido:
    -   **Usuários Sincronizados**: Farão login com sua senha de rede padrão (AD/LDAP). O sistema validará as credenciais diretamente com o servidor de diretório.
    -   **Usuários Locais**: Contas que não existem no diretório (como `super.admin`) continuarão a usar a senha armazenada neste sistema.