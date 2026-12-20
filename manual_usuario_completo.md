# Manual do Usuário Completo - Agendador de Trabalho Semanal

## 1. Introdução

Bem-vindo ao Agendador de Trabalho Semanal! Esta ferramenta foi projetada para simplificar o gerenciamento e a comunicação das escalas de trabalho semanais de sua equipe, indicando quem estará no escritório, em home office ou em outras atividades.

---

## 2. Primeiros Passos

### 2.1. Acessando o Sistema

Para começar, acesse o link do sistema e insira seu **nome de usuário** (ex: `joao.silva`) e senha na tela de login. 

**Modelo de Autenticação Híbrido:**
-   **Se sua conta foi sincronizada do diretório da empresa (AD/LDAP)**, você deve usar sua senha de rede padrão.
-   **Se sua conta é local** (como a conta `super.admin`), use a senha definida dentro deste sistema.

### 2.2. Visão Geral da Interface

Após o login, você verá a tela principal, composta por:
-   **Cabeçalho**: Exibe seu nome, sua função (baseada em suas permissões) e botões para Configurações e Histórico (se você tiver permissão).
-   **Barra de Controle**: Contém os principais botões de ação, como salvar, publicar e gerar PDF.
-   **Tabela de Escala**: Onde você visualiza e gerencia a escala dos colaboradores.
-   **Rodapé**: Informações adicionais sobre a aplicação.

---

## 3. Funções e Permissões

O que você pode fazer no sistema depende das suas permissões. As funções comuns são:

-   **Colaborador**: Pode apenas visualizar a escala do seu departamento. Não pode fazer alterações.
-   **Manager (Gestor)**: Pode visualizar e editar a escala do seu próprio departamento. Pode adicionar/remover colaboradores, salvar, publicar e gerar relatórios.
-   **Admin**: Tem controle total sobre as escalas de todos os departamentos, gerencia usuários e suas permissões, e pode visualizar o histórico de auditoria do sistema.
-   **Super Admin**: Possui todos os acessos de um Admin, além de poder configurar definições críticas do sistema, como o servidor de e-mail (SMTP) e a sincronização com o diretório de usuários (LDAP).

---

## 4. Funcionalidades Principais (Para Gestores e Admins)

### 4.1. Gerenciando Colaboradores

-   **Adicionar**: Clique no botão **"+ Colaborador"** na Barra de Controle. Uma nova linha será adicionada à tabela.
-   **Renomear**: Clique no campo do nome ou departamento do colaborador na tabela e digite o novo valor.
-   **Excluir**: Clique no botão **"Excluir"** na linha do colaborador que deseja remover.

### 4.2. Editando a Escala

Para cada colaborador, você pode definir um status para cada dia da semana (Seg a Sex).
1.  Clique na caixa de seleção do dia desejado.
2.  Escolha uma das opções: `FEMAR`, `HOME`, `FOLGA`, etc.
3.  A cor da célula mudará para refletir o status selecionado.

### 4.3. Programando Férias e Afastamentos (Preenchimento Automático)

Para programar períodos de férias ou afastamentos sem precisar preencher semana por semana manualmente:
1.  Clique no botão **"Programar Férias"** na Barra de Controle lateral (ou no ícone de calendário na linha do colaborador).
2.  Selecione um ou vários colaboradores, informe as datas de **Início** e **Término**, escolha o status (ex: `FÉRIAS`) e adicione uma observação opcional.
3.  Defina se deseja **Sobrescrever marcações já preenchidas** e/ou **Incluir finais de semana**, e clique em **"Agendar e Preencher Escalas"**.
4.  O sistema preencherá automaticamente todas as semanas correspondentes, inclusive semanas futuras ao serem abertas. Na lista de agendamentos registrados, também é possível **Reaplicar**, **Editar** ou **Excluir** (com opção de limpar os dias na grade).

### 4.4. Salvando Alterações

Após fazer qualquer alteração manual, clique no botão **"Salvar"**. Isso armazena suas mudanças no sistema, mas **não** as envia para ninguém. É um salvamento intermediário.

### 4.5. Publicando a Escala

Quando a escala da semana estiver finalizada:
1.  Clique no botão **"Publicar / Enviar"**.
2.  Uma janela de confirmação aparecerá, mostrando uma prévia do e-mail a ser enviado.
3.  Ao confirmar, três ações ocorrem simultaneamente:
    -   Um **e-mail** com a escala é enviado para o RH.
    -   O **corpo da mensagem** é copiado para sua área de transferência, facilitando a colagem em um webmail para envio a outros destinatários.
    -   Um **arquivo PDF** de comprovante da escala é baixado automaticamente.

### 4.6. Gerando Relatórios em PDF

Use o botão **"Gerar PDF"** para criar um arquivo PDF da escala atual. Dependendo da configuração do sistema, isso pode gerar:
-   **Um PDF Completo**: Um único arquivo contendo a escala de todos os colaboradores na tabela.
-   **PDFs Individuais**: Um arquivo PDF separado para cada colaborador.

Você também pode gerar um PDF individual para um colaborador específico clicando no ícone de PDF na sua linha na tabela.

---

## 5. Dashboard de Resumo

Clique no botão **"Dashboard"** para exibir ou ocultar um painel com estatísticas visuais. Ele mostra um resumo de quantos colaboradores estão em cada status (`HOME`, `FEMAR`, etc.) por dia da semana.

---

## 6. Configurações (Para Admins e Super Admins)

O ícone de engrenagem no cabeçalho abre o modal de Configurações.

### 6.1. Gerenciamento de Usuários (Admins)

-   **Criação Manual**: Adicione novos usuários locais, defina uma senha inicial e atribua permissões.
-   **Ativação de Usuários Sincronizados**: Após uma sincronização com o AD/LDAP, novos usuários aparecem na aba "Usuários Pendentes". Um administrador deve clicar em "Ativar", atribuir um setor e as permissões corretas para que o usuário possa acessar o sistema.
-   **Edição**: Altere o nome, e-mail, departamento ou permissões de qualquer usuário.
-   **Reset de Senha**: Resete a senha de usuários **locais**. Senhas de usuários do AD/LDAP são gerenciadas no próprio AD/LDAP.

### 6.2. Configurações de E-mail (Super Admins)

-   Configure o endereço de e-mail do RH para onde as escalas publicadas são enviadas.
-   Insira os detalhes do servidor SMTP para permitir que o sistema envie e-mails.

### 6.3. Configurações de Sistema (Super Admins)

-   **E-mail (SMTP)**: Configure o servidor de e-mail para envio de notificações.
-   **AD/LDAP**: Configure a conexão com o diretório de usuários da sua empresa. Quando ativada, permite a sincronização de usuários e a autenticação com a senha da rede.

---

## 7. Histórico de Auditoria (Para Admins)

O ícone de relógio no cabeçalho abre o Histórico de Auditoria. Esta tela mostra um registro de todas as ações importantes realizadas no sistema, como logins, alterações na escala e atualizações de usuários, incluindo quem fez a alteração e quando.