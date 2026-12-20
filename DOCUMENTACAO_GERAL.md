# Documentação Oficial - Sistema de Gestão de Escalas FEMAR

**Versão:** 1.0
**Data:** 22/11/2025

---

## Índice

1.  [Visão Geral do Sistema](#1-visão-geral-do-sistema)
2.  [Guia do Usuário e Gestor](#2-guia-do-usuário-e-gestor)
    *   [Acesso e Login](#21-acesso-e-login)
    *   [Painel Principal e Escala](#22-painel-principal-e-escala)
    *   [Fluxo de Trabalho: Rascunho, Aprovação e Publicação](#23-fluxo-de-trabalho)
    *   [Relatórios e Dashboards](#24-relatórios-e-dashboards)
3.  [Guia do Administrador](#3-guia-do-administrador)
    *   [Gerenciamento de Usuários (RBAC)](#31-gerenciamento-de-usuários-rbac)
    *   [Configurações de Sistema (Email, LDAP, Backup)](#32-configurações-de-sistema)
    *   [Auditoria e Segurança](#33-auditoria-e-segurança)
4.  [Guia Técnico (TI)](#4-guia-técnico-ti)
    *   [Arquitetura](#41-arquitetura)
    *   [Instalação e Deploy](#42-instalação-e-deploy)
    *   [Banco de Dados](#43-banco-de-dados)

---

## 1. Visão Geral do Sistema

O **FEMAR Scheduler** é uma aplicação web completa desenvolvida para gerenciar, auditar e comunicar as escalas de trabalho híbrido (Presencial/Home Office) dos colaboradores.

### Principais Recursos
*   **Gestão Visual de Escalas:** Interface intuitiva para alocar status (Home Office, Presencial, Folga) por dia da semana.
*   **Controle de Acesso Granular (RBAC):** Permissões específicas para Colaboradores, Coordenadores, Gerentes e Admins.
*   **Fluxo de Aprovação:** Envio de rascunhos para aprovação de gestores via e-mail com "Link Mágico" para publicação automática.
*   **Integração Corporativa:** Sincronização de usuários com Active Directory (LDAP) e envio de e-mails via SMTP.
*   **Inteligência Artificial:** Geração de escalas via comandos de texto e importação de dados de PDFs legados usando IA (Gemini).
*   **Relatórios e Auditoria:** Geração de PDFs oficiais, dashboards estatísticos e logs completos de todas as ações.

---

## 2. Guia do Usuário e Gestor

### 2.1. Acesso e Login
*   **Usuários Locais:** Utilizam usuário e senha definidos pelo administrador do sistema.
*   **Usuários de Rede (LDAP):** Utilizam as mesmas credenciais de login do computador/rede da empresa.
*   **Recuperação de Senha:** Disponível apenas para usuários locais. Usuários de rede devem alterar a senha no AD da empresa.

### 2.2. Painel Principal e Escala
A tela principal exibe a lista de colaboradores do seu setor (ou de todos, se for Admin).
*   **Status:** Clique na célula do dia (Seg-Sex) para alternar entre `FEMAR` (Presencial), `HOME` (Remoto), `FOLGA`, etc.
*   **Comentários:** Clique no ícone de balão ao lado do status para adicionar uma nota (ex: "Médico de manhã").
*   **Adicionar Colaborador:** Botão na barra lateral para inserir novos membros na equipe.
*   **Feriados e Férias (Precedência `FERIADO > FÉRIAS`):** Ao programar férias ou preencher automaticamente a escala semanal, qualquer data do período que coincida com um feriado oficial ativo (exato ou recorrente) na tabela `holidays` recebe prioritariamente o status `FERIADO` em vez de `FÉRIAS`, tanto no salvamento em banco e na exibição da grade quanto nos cálculos de impacto de ausências dos relatórios.

### 2.3. Fluxo de Trabalho

1.  **Edição (Rascunho):** O gestor monta a escala. As alterações ficam marcadas localmente.
2.  **Salvar:** O botão "Salvar" persiste as alterações no banco de dados e gera um **Comprovante PDF** na lista inferior (para segurança pessoal).
3.  **Solicitar Aprovação (Opcional):** Coordenadores podem enviar a escala por e-mail para um Gerente. O Gerente recebe um botão "Aprovar e Publicar" no e-mail.
4.  **Publicar (Oficial):** O botão "Publicar" oficializa a escala.
    *   Grava uma versão imutável no Histórico.
    *   Envia o e-mail oficial para o RH e Gestores.

### 2.4. Relatórios e Dashboards
*   **Dashboard:** Gráficos visuais de alocação (Pizza e Barras) e métricas de adesão ao presencial.
*   **Relatórios (PDF):**
    *   **Completo:** PDF com toda a equipe.
    *   **Individual:** PDF focado em um colaborador.
    *   **Analítico:** Relatório gerencial com estatísticas de carga por setor e exceções.

---

## 3. Guia do Administrador

### 3.1. Gerenciamento de Usuários (RBAC)
O sistema não usa "cargos" fixos, mas sim **Permissões**. Ao criar ou editar um usuário em *Configurações > Usuários*, você marca o que ele pode fazer.

**Perfis Sugeridos:**
*   **Colaborador:** Apenas `Ver Escala (Próprio Setor)`.
*   **Coordenador:** `Ver` e `Editar (Próprio Setor)`, `Solicitar Aprovação`.
*   **Gerente:** `Ver`, `Editar`, `Publicar`, `Relatórios`.
*   **RH:** `Ver (Todos)`, `Relatórios`, `Gerenciar E-mail RH`.
*   **Admin TI:** Acesso total a `Configurações`, `Usuários`, `Backups` e `Auditoria`.

### 3.2. Configurações de Sistema
Acessíveis pelo ícone de engrenagem (apenas Super Admins):
*   **Segurança:** Alteração de senha pessoal.
*   **Setores e Status:** Cadastre os departamentos da empresa e os tipos de status (cores e nomes).
*   **Escala e Regras:** Defina alertas automáticos (ex: Avisar se alguém fizer Home Office na Segunda E na Sexta).
*   **E-mail (SMTP):** Configuração do servidor de envio de e-mails (Host, Porta, Usuário, Senha).
*   **Notificações de Energia e Rede:** Alertas de queda/restabelecimento de energia (servidor) e conectividade de rede/internet vêm **desabilitados por padrão (`false`/`0`)** no banco e nos fallbacks da aplicação. Enquanto desativados, não disparam e-mails (`email_queue`), avisos no navegador nem sondagens automáticas. A ativação individual, configuração de destinatários, diagnóstico e testes são restritos exclusivamente ao perfil **`SUPER_ADMIN`**.
*   **AD/LDAP:** Configuração da conexão com o diretório da empresa para login unificado.
*   **Backup:**
    *   **Manual:** Baixa um arquivo `.zip` com todos os dados imediatamente.
    *   **Automático:** Agenda backups recorrentes salvos no servidor.
    *   **Restaurar:** Recarrega o banco de dados a partir de um arquivo `.zip` (CUIDADO: Sobrescreve dados atuais).

### 3.3. Auditoria e Segurança
*   **Audit Log:** O ícone de relógio no topo exibe quem fez o quê e quando (Login, Edição de Escala, Criação de Usuário).
*   **Resumo com IA:** Recurso que lê os logs técnicos e gera um resumo em linguagem natural sobre as atividades recentes.

---

## 4. Guia Técnico (TI)

### 4.1. Arquitetura
*   **Frontend:** React 18, TypeScript, TailwindCSS.
*   **Backend:** Node.js, Express.
*   **Database:** MariaDB / MySQL.
*   **AI:** Google Gemini API (para geração de escalas e parsing de PDF).

### 4.2. Instalação e Deploy
1.  **Banco de Dados:** Importar o script `database.txt` no MySQL/MariaDB.
2.  **Backend:**
    *   `cd backend`
    *   Configurar `.env` (DB_HOST, DB_USER, DB_PASS, JWT_SECRET, API_KEY do Gemini).
    *   `npm install`
    *   `npm start` (Roda na porta 3000).
3.  **Frontend:**
    *   O frontend agora é servido pelo mesmo servidor na porta 3000.
    *   O prefixo `/api` é usado para chamadas de backend.

### 4.3. Banco de Dados
Tabelas principais:
*   `users`: Credenciais e dados de login.
*   `collaborators`: Funcionários que aparecem na escala.
*   `schedules`: A grade atual (rascunho) da semana.
*   `schedule_versions`: Histórico de escalas publicadas (imutável).
*   `permissions` & `user_permissions`: Controle de acesso n-para-n.
*   `audit_logs`: Rastreabilidade.

---
*Desenvolvido pela Equipe de TI - Fundação de Estudos do Mar (FEMAR)*
