# Guia de Atribuição de Perfis de Acesso (RBAC)
**Sistema de Agendamento de Escalas**

Este guia orienta o administrador do sistema sobre quais caixas de seleção marcar na tela de **"Editar Usuário"** (dentro de Configurações > Usuários) para criar os perfis de acesso mais comuns na organização.

O sistema utiliza **permissões granulares**, o que significa que não existem "cargos fixos" no código. Você tem liberdade para misturar as opções, mas as combinações abaixo são as recomendadas para garantir a segurança e o fluxo de trabalho correto.

---

## 1. Perfil: Gerente de RH (Recursos Humanos)
**Função:** Supervisionar toda a organização, publicar a escala oficial, tirar relatórios gerenciais e gerenciar a equipe interna do RH.

**Permissões Recomendadas:**
*   [x] **Ver Escala (Todos os Setores)**: Para visualizar a alocação de toda a empresa.
*   [x] **Editar Escala (Próprio Setor)**: Para gerenciar a equipe interna do RH.
*   [x] **Publicar Escala**: Permite enviar o e-mail oficial da escala da semana.
*   [x] **Visualizar Relatórios Gerenciais**: Acesso aos gráficos de adesão e métricas.
*   [x] **Acessar Configurações** -> **Gerenciar E-mail do RH**: Caso precise alterar quem recebe as notificações.

---

## 2. Perfil: Coordenador de Área (Ex: Coordenador de TI)
**Função:** Montar a escala da sua equipe específica e solicitar aprovação do seu gerente superior. Geralmente não publica a escala final oficial.

**Permissões Recomendadas:**
*   [x] **Ver Escala (Próprio Setor)**
*   [x] **Editar Escala (Próprio Setor)**: Adicionar colaboradores, mudar status, definir dias de Home Office.
*   [x] **Solicitar Aprovação de Escala**: Envia o e-mail de rascunho para o gerente aprovar.
*   [x] **Usar Agente de IA para Gerar Escala**: Ferramenta auxiliar para montagem rápida.

---

## 3. Perfil: Gerente de Área (Com Autonomia)
**Função:** Similar ao Coordenador, mas com autoridade para publicar a escala diretamente, sem necessidade de aprovação superior no sistema.

**Permissões Recomendadas:**
*   [x] **Ver Escala (Próprio Setor)**
*   [x] **Editar Escala (Próprio Setor)**
*   [x] **Publicar Escala**: Envia a escala diretamente para o RH e oficializa a versão.
*   [x] **Visualizar Relatórios Gerenciais**: Para acompanhar a produtividade da equipe.
*   [x] **Usar Agente de IA para Gerar Escala**.

---

## 4. Perfil: Colaborador Padrão
**Função:** Apenas acessar o sistema para consultar a escala do seu setor e ver em quais dias deve ir presencialmente ou ficar em casa.

**Permissões Recomendadas:**
*   [x] **Ver Escala (Próprio Setor)**

*(Nota: Não marque nenhuma opção de "Editar", "Publicar" ou "Configurações").*

---

## 5. Perfil: Auditoria / Diretoria
**Função:** Visualizar tudo o que acontece na empresa, ter acesso aos logs de segurança e relatórios consolidados, mas sem permissão para alterar dados (modo somente leitura estrito).

**Permissões Recomendadas:**
*   [x] **Ver Escala (Todos os Setores - Apenas Leitura)**: Garante visão total sem risco de edição acidental.
*   [x] **Visualizar Relatórios Gerenciais**: Acesso total às estatísticas.
*   [x] **Ver Histórico de Auditoria (TI/Sistema)**: Acesso aos logs de ações.
*   [x] **Acessar Configurações** (Opcional, apenas se precisarem ver status/setores cadastrados).

---

## 6. Perfil: Administrador do Sistema (TI)
**Função:** Gerenciar usuários, criar novos setores, ajustar status, realizar backups e configurações técnicas.

**Permissões Recomendadas:**
*   [x] **Acessar Configurações** (E todas as sub-permissões abaixo):
    *   [x] **Gerenciar Setores**
    *   [x] **Gerenciar Status da Escala**
    *   [x] **Gerenciar Servidor de E-mail (SMTP)**
    *   [x] **Gerenciar Sincronização AD/LDAP**
*   [x] **Gerenciar Usuários e Permissões**: Para criar logins e resetar senhas locais.
*   [x] **Ver Escala (Todos os Setores)**
*   [x] **Editar Escala (Todos os Setores)**: Para correções de emergência em qualquer área.
*   [x] **Ver Histórico de Auditoria (TI/Sistema)**
*   [x] **Gerenciar Backups do Sistema**

---

## Resumo Rápido para Configuração

| Função | Ver Escala | Editar Escala | Publicar | Relatórios | Config/Users |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **Colaborador** | Própria | Não | - | - | - |
| **Coordenador** | Própria | Própria | Solicitar | - | - |
| **Gerente Área** | Própria | Própria | Sim | Sim | - |
| **Gerente RH** | Todas | Própria | Sim | Sim | E-mail RH |
| **Auditor** | Todas (Leitura) | Não | - | Sim | Logs |
| **Admin TI** | Todas | Todas | Sim | Sim | Total |

### Como aplicar:
1. Vá em **Configurações** (ícone da engrenagem).
2. Clique na aba **Usuários**.
3. Clique em **Editar** no usuário desejado (ou "Ativar" se for um usuário novo do LDAP).
4. Marque as caixas de seleção conforme o guia acima.
5. Clique em **Salvar**.
