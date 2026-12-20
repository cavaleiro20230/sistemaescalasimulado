# Configuração do Nginx para Produção

Como o sistema agora utiliza um **Servidor Unificado** (Node.js/Express servindo tanto a API quanto o Frontend), a configuração do Nginx em produção torna-se muito mais simples. O Nginx atuará como um **Proxy Reverso**, encaminhando todas as requisições para o processo Node.js rodando na porta 3000.

## 1. Exemplo de Configuração do Nginx

Crie ou edite o arquivo de configuração do seu site no Nginx (ex: `/etc/nginx/sites-available/seu-sistema`):

```nginx
server {
    listen 80;
    server_name seu-dominio.com; # Substitua pelo seu domínio ou IP

    # Aumentar o limite de upload para suportar PDFs grandes (Base64)
    client_max_body_size 100M;

    location / {
        # Encaminha todas as requisições para o servidor Node.js na porta 3000
        proxy_pass http://localhost:3000;
        
        # Cabeçalhos necessários para o Proxy Reverso
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Cache bypass para garantir que o conteúdo seja sempre atualizado
        proxy_cache_bypass $http_upgrade;
    }

    # Opcional: Configuração de Logs
    access_log /var/log/nginx/scheduler_access.log;
    error_log /var/log/nginx/scheduler_error.log;
}
```

## 2. Passos para Deploy em Produção

1.  **Build do Frontend**:
    Execute o comando na raiz do projeto para gerar os arquivos otimizados na pasta `dist/`:
    ```bash
    npm run build
    ```

2.  **Gerenciar o Processo com PM2**:
    Recomenda-se o uso do `pm2` para manter o servidor Node.js rodando em segundo plano e reiniciá-lo em caso de falha:
    ```bash
    # Instalar PM2 globalmente
    npm install -g pm2

    # Iniciar o servidor unificado
    pm2 start server.ts --name "scheduler-app" --interpreter tsx
    
    # Ou se já estiver compilado/usando node direto (dependendo do seu setup de build)
    # pm2 start dist/server.js --name "scheduler-app"
    ```

3.  **Habilitar o Site no Nginx**:
    ```bash
    sudo ln -s /etc/nginx/sites-available/seu-sistema /etc/nginx/sites-enabled/
    sudo nginx -t # Testar a configuração
    sudo systemctl restart nginx
    ```

## 3. Por que usar Proxy Reverso?

*   **Segurança**: O Nginx atua como uma camada extra de proteção.
*   **SSL/TLS**: É muito mais fácil configurar certificados SSL (Let's Encrypt/Certbot) diretamente no Nginx.
*   **Performance**: O Nginx é extremamente eficiente em lidar com múltiplas conexões simultâneas e pode ser usado para compressão Gzip.
*   **Porta 80/443**: Permite que o usuário acesse o sistema sem precisar digitar `:3000` no navegador.
