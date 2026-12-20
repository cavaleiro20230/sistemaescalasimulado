# Manual de Integração - Agendador de Trabalho Semanal

## 1. Introdução

Este documento fornece instruções detalhadas para desenvolvedores e administradores de sistema sobre como instalar, configurar e manter o aplicativo Agendador de Trabalho Semanal.

### Stack Tecnológica
- **Frontend**: React.js com TypeScript, Tailwind CSS.
- **Backend**: Node.js com Express.js.
- **Banco de Dados**: MariaDB ou MySQL.
- **Autenticação**: JSON Web Tokens (JWT).

---

## 2. Pré-requisitos

Antes de iniciar, certifique-se de que os seguintes softwares estão instalados em seu ambiente:

- [Node.js](https://nodejs.org/) (versão 16 ou superior)
- Servidor de banco de dados [MariaDB](https://mariadb.org/download/) ou [MySQL](https://dev.mysql.com/downloads/mysql/)
- Um cliente de banco de dados (DBeaver, HeidiSQL, ou linha de comando).

---

## 3. Configuração do Backend

O backend é responsável pela lógica de negócios, interações com o banco de dados e autenticação.

### 3.1. Configuração do Banco de Dados

1.  **Crie o Banco de Dados**:
    Execute o seguinte comando SQL para criar o banco de dados com o conjunto de caracteres correto:
    ```sql
    CREATE DATABASE schedule_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    ```

2.  **Importe o Schema e os Dados Iniciais**:
    - Localize o arquivo `backend/database.txt`.
    - Copie todo o conteúdo deste arquivo.
    - Execute o script SQL em seu cliente de banco de dados no banco de dados recém-criado.
    - Este script criará todas as tabelas (`users`, `permissions`, `collaborators`, etc.) e inserirá os dados iniciais, incluindo usuários padrão para cada função com senhas pré-configuradas.

### 3.2. Instalação e Configuração

1.  **Navegue até o diretório do backend**:
    ```bash
    cd backend
    ```

2.  **Instale as dependências**:
    ```bash
    npm install
    ```

3.  **Configure as Variáveis de Ambiente**:
    - Crie um arquivo chamado `.env` na raiz do diretório `backend/`.
    - Copie o conteúdo de `.env.example` (se houver) para o seu novo arquivo `.env`.
    - Preencha as variáveis com os valores corretos para o seu ambiente:
      - `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`: Suas credenciais do banco de dados.
      - `JWT_SECRET`: Uma string longa, aleatória e secreta para assinar os tokens JWT. Mude o valor padrão!
      - `PORT`: A porta em que o servidor unificado será executado (padrão: 3000).

4.  **Inicie o Servidor**:
    ```bash
    npm start
    ```
    O servidor estará em execução em `http://localhost:3000`.

---

## 4. Configuração do Frontend

O frontend é uma aplicação React que consome a API do backend.

1.  **Conexão com a API**:
    O frontend se comunica com o backend através do prefixo `/api`.

2.  **Executando o Frontend**:
    Em um ambiente de desenvolvimento, basta servir os arquivos estáticos (como `index.html`). A aplicação é projetada para ser executada em um ambiente de prototipagem como o AI Studio.

---

## 5. Autenticação e Autorização

-   **Autenticação**: O sistema usa JWT. Após o login bem-sucedido, um token é armazenado no `localStorage` do navegador e enviado em cada requisição subsequente no cabeçalho `Authorization`.

-   **Autorização (RBAC)**: O acesso às funcionalidades é controlado por um sistema granular de permissões, não por "funções" fixas.
    - As permissões estão definidas na tabela `permissions`.
    - A associação de um usuário a uma ou mais permissões é feita na tabela `user_permissions`.
    - O middleware `checkPermission` no backend protege as rotas da API, garantindo que apenas usuários com a permissão necessária possam acessá-las.

---

## 6. Configurações Avançadas (via UI)

As configurações de SMTP e LDAP são gerenciadas por Super Admins através da interface do aplicativo.

-   **SMTP**: Usado para enviar e-mails de publicação de escala. Requer as credenciais de um servidor de e-mail funcional.
-   **AD/LDAP**: Permite a sincronização de usuários de um Active Directory ou servidor LDAP. As configurações devem corresponder às do seu diretório. A sincronização importa usuários e pode atribuir-lhes permissões padrão.

---

## 7. Troubleshooting

-   **Erro de Conexão com o Banco de Dados**: Verifique se as credenciais no arquivo `.env` do backend estão corretas e se o servidor de banco de dados está em execução.
-   **Erros 401 (Não Autorizado)**: Se o login falhar, verifique as credenciais. Se ocorrer após o login, o token JWT pode ter expirado ou ser inválido. Tente fazer login novamente.
-   **Erros 403 (Proibido)**: O usuário está autenticado, mas não possui a permissão necessária para executar a ação. Verifique as permissões do usuário no banco de dados ou no painel de administração.
