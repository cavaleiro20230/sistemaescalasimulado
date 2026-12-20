const ldap = require('ldapjs');
const db = require('../config/db');
const bcrypt = require('bcryptjs');

/**
 * Escapes special characters in a string for use in an LDAP filter.
 * @param {string} str The string to escape.
 * @returns {string} The escaped string.
 */
function escapeLdapFilter(str) {
  if (typeof str !== 'string') {
    return '';
  }
  return str.replace(/\\/g, '\\5c')
            .replace(/\*/g, '\\2a')
            .replace(/\(/g, '\\28')
            .replace(/\)/g, '\\29')
            .replace(/\0/g, '\\00');
}


const testConnection = (settings) => {
    return new Promise((resolve, reject) => {
        const sanitizedHost = settings.ldapHost.replace(/^ldaps?:\/\//i, '');
        
        let client;
        try {
            client = ldap.createClient({
                url: `${settings.ldapUseSsl ? 'ldaps' : 'ldap'}://${sanitizedHost}:${settings.ldapPort}`,
                connectTimeout: 5000,
            });
        } catch (err) {
            return reject(new Error(`Formato de URL LDAP inválido: ${err.message}`));
        }

        client.on('error', (err) => {
            try { client.unbind(); } catch (e) {}
            const lowerCaseError = (err.message || '').toLowerCase();
            if (lowerCaseError.includes('enotfound') || lowerCaseError.includes('eai_again')) {
                 return reject(new Error(`Erro de Conexão: Não foi possível encontrar o host '${sanitizedHost}'. Verifique o endereço do servidor.`));
            }
            if (lowerCaseError.includes('econnrefused')) {
                 return reject(new Error(`Erro de Conexão: A conexão foi recusada pelo servidor na porta ${settings.ldapPort}. Verifique se a Porta está correta e não está bloqueada por um firewall.`));
            }
            reject(new Error(`Falha na conexão LDAP: ${err.message}. Verifique o Host e a Porta.`));
        });

        client.bind(settings.ldapBindDn, settings.ldapBindPass, (err) => {
            if (err) {
                try { client.unbind(); } catch (e) {}
                if (err instanceof ldap.InvalidCredentialsError) {
                    return reject(new Error(`Erro de Autenticação: Credenciais inválidas. Verifique o Bind DN e a Senha.`));
                }
                return reject(new Error(`Falha na autenticação LDAP (Bind): ${err.message}. Verifique o Bind DN e a Senha.`));
            }

            // Test search functionality
            const opts = {
                filter: settings.ldapSearchFilter,
                scope: 'sub',
                sizeLimit: 1 // We only need to find one entry
            };

            client.search(settings.ldapBaseDn, opts, (searchErr, searchRes) => {
                if (searchErr) {
                    try { client.unbind(); } catch (e) {}
                    return reject(new Error(`Erro na busca LDAP: ${searchErr.message}. Verifique o Base DN e o Filtro de Busca.`));
                }

                let entryFound = false;
                searchRes.on('searchEntry', (entry) => {
                    entryFound = true;
                });

                searchRes.on('error', (resErr) => {
                    try { client.unbind(); } catch (e) {}
                    return reject(new Error(`Erro durante a operação de busca: ${resErr.message}. Verifique as permissões do usuário de serviço.`));
                });

                searchRes.on('end', (result) => {
                    client.unbind();
                    if (result.status !== 0) {
                        return reject(new Error(`Busca LDAP falhou com status ${result.status}. Verifique as permissões e a configuração.`));
                    }
                    if (!entryFound) {
                        return reject(new Error('A conexão foi bem-sucedida, mas a busca não retornou nenhum usuário. Verifique se o "Base DN" e o "Filtro de Busca" estão corretos e se há usuários que correspondem a esse critério.'));
                    }
                    resolve({ message: 'Conexão e busca LDAP bem-sucedidas!' });
                });
            });
        });
    });
};


const syncUsers = (settings) => {
    return new Promise((resolve, reject) => {
        const sanitizedHost = settings.ldapHost.replace(/^ldaps?:\/\//i, '');

        let client;
        try {
            client = ldap.createClient({
                url: `${settings.ldapUseSsl ? 'ldaps' : 'ldap'}://${sanitizedHost}:${settings.ldapPort}`,
                 connectTimeout: 5000,
            });
        } catch (err) {
             return reject(new Error(`Formato de URL LDAP inválido: ${err.message}`));
        }

        client.on('error', (err) => {
            try { client.unbind(); } catch (e) {}
            const lowerCaseError = (err.message || '').toLowerCase();
            if (lowerCaseError.includes('enotfound') || lowerCaseError.includes('eai_again')) {
                 return reject(new Error(`Erro de Conexão: Não foi possível encontrar o host '${sanitizedHost}'. Verifique o endereço do servidor.`));
            }
            if (lowerCaseError.includes('econnrefused')) {
                 return reject(new Error(`Erro de Conexão: A conexão foi recusada pelo servidor na porta ${settings.ldapPort}. Verifique se a Porta está correta e não está bloqueada por um firewall.`));
            }
            reject(new Error(`Falha na conexão LDAP: ${err.message}. Verifique o Host e a Porta.`));
        });

        client.bind(settings.ldapBindDn, settings.ldapBindPass, (err) => {
            if (err) {
                try { client.unbind(); } catch (e) {}
                 
                if (err instanceof ldap.InvalidCredentialsError) {
                    return reject(new Error(`Erro de Autenticação: Credenciais inválidas. Verifique o Bind DN e a Senha.`));
                }
                if (err instanceof ldap.TimeoutError) {
                    return reject(new Error(`Erro de Conexão: A conexão expirou (timeout). Verifique o Host, a Porta e a conectividade da rede.`));
                }
                return reject(new Error(`Falha na autenticação LDAP (Bind): ${err.message}. Verifique o Bind DN e a Senha.`));
            }

            const usernameAttr = settings.ldapAttrUsername;
            const fullNameAttr = settings.ldapAttrFullName;
            const emailAttr = settings.ldapAttrEmail;

            if (!usernameAttr || !fullNameAttr || !emailAttr) {
                try { client.unbind(); } catch (e) {}
                return reject(new Error('Configuração Inválida: Os atributos para "Nome de Usuário", "Nome Completo" e "E-mail" devem ser definidos nas configurações de LDAP.'));
            }

            const opts = {
                filter: settings.ldapSearchFilter,
                scope: 'sub',
                attributes: [usernameAttr, fullNameAttr, emailAttr]
            };

            client.search(settings.ldapBaseDn, opts, (err, res) => {
                if (err) {
                    try { client.unbind(); } catch (e) {}
                    return reject(new Error(`Erro na busca LDAP: ${err.message}. Verifique o Base DN e o Filtro.`));
                }

                const ldapUsers = [];
                let added = 0;
                let updated = 0;
                let errors = 0;
                
                res.on('searchEntry', (entry) => {
                    if (entry.object) {
                        ldapUsers.push(entry.object);
                    }
                });
                
                res.on('error', (err) => {
                    try { client.unbind(); } catch (e) {}
                    return reject(new Error(`Erro na operação de busca LDAP: ${err.message}. Verifique se o usuário Bind DN tem permissões de leitura no Base DN configurado.`));
                });

                res.on('end', async (result) => {
                    try { client.unbind(); } catch (e) {}
                    if (result.status !== 0) {
                       return reject(new Error(`Busca LDAP falhou com status: ${result.status}. Verifique as permissões do usuário Bind DN.`));
                    }

                    try {
                        const [existingUsersRows] = await db.query('SELECT username, name, email FROM users');
                        const existingUsers = existingUsersRows.reduce((map, user) => {
                            map[user.username.toLowerCase()] = user;
                            return map;
                        }, {});

                        const defaultPassword = 'password';
                        const hashedPassword = await bcrypt.hash(defaultPassword, 10);
                        const pendingDepartment = 'PENDENTE_LDAP';


                        for (const ldapUser of ldapUsers) {
                            const getAttr = (attrName) => {
                                const value = ldapUser[attrName];
                                return Array.isArray(value) ? value[0] : value;
                            };

                            const username = getAttr(usernameAttr);
                            const name = getAttr(fullNameAttr);
                            let email = getAttr(emailAttr);

                            if (!username || !name) {
                                errors++;
                                continue;
                            }
                            
                            if (!email) {
                                const sanitizedName = name.toLowerCase().replace(/[\s\W]+/g, '.').replace(/\.+$/, '');
                                email = `no-email.${sanitizedName}.${Date.now()}@ldap.import`;
                            } else {
                                email = email.toLowerCase();
                            }

                            const existingUser = existingUsers[username.toLowerCase()];

                            if (existingUser) {
                                if (existingUser.name !== name || existingUser.email.toLowerCase() !== email) {
                                    await db.query('UPDATE users SET name = ?, email = ? WHERE username = ?', [name, email, username]);
                                    updated++;
                                }
                            } else {
                                await db.query(
                                    'INSERT INTO users (username, name, email, password, department) VALUES (?, ?, ?, ?, ?)',
                                    [username, name, email, hashedPassword, pendingDepartment]
                                );
                                added++;
                            }
                        }
                        resolve({ added, updated, errors });
                    } catch (dbError) {
                        reject(new Error(`Erro no banco de dados durante a sincronização: ${dbError.message}`));
                    }
                });
            });
        });
    });
};

const authenticate = (username, password, settings) => {
    return new Promise((resolve, reject) => {
        if (!password) {
            return reject(new Error('Password is required for LDAP authentication.'));
        }

        const sanitizedHost = settings.ldapHost.replace(/^ldaps?:\/\//i, '');
        let client;
        try {
            client = ldap.createClient({
                url: `${settings.ldapUseSsl ? 'ldaps' : 'ldap'}://${sanitizedHost}:${settings.ldapPort}`,
                connectTimeout: 5000,
            });
        } catch (err) {
            return reject(new Error(`Invalid LDAP URL format: ${err.message}`));
        }

        client.on('error', (err) => {
             try { client.unbind(); } catch (e) {}
             return reject(new Error(`LDAP Connection Failed: ${err.message}`));
        });

        client.bind(settings.ldapBindDn, settings.ldapBindPass, (err) => {
            if (err) {
                try { client.unbind(); } catch (e) {}
                return reject(new Error(`LDAP Service Account bind failed. Check Bind DN and Password in settings.`));
            }

            const searchFilter = `(${settings.ldapAttrUsername}=${escapeLdapFilter(username)})`;
            const opts = {
                filter: searchFilter,
                scope: 'sub',
                attributes: ['dn']
            };

            client.search(settings.ldapBaseDn, opts, (err, res) => {
                if (err) {
                    try { client.unbind(); } catch (e) {}
                    return reject(new Error(`LDAP search failed: ${err.message}. Check Base DN.`));
                }

                let userDN = null;
                res.on('searchEntry', (entry) => {
                    if (entry.object && entry.object.dn) {
                        userDN = entry.object.dn;
                    }
                });

                res.on('error', (err) => {
                    try { client.unbind(); } catch (e) {}
                    return reject(new Error(`LDAP search operation error: ${err.message}`));
                });

                res.on('end', (result) => {
                    try { client.unbind(); } catch (e) {}

                    if (!userDN) {
                        return resolve({ authenticated: false, isLdapUser: false });
                    }
                    
                    let userClient;
                    try {
                        userClient = ldap.createClient({
                            url: `${settings.ldapUseSsl ? 'ldaps' : 'ldap'}://${sanitizedHost}:${settings.ldapPort}`,
                            connectTimeout: 5000,
                        });
                    } catch (err) {
                        return reject(new Error(`Invalid LDAP URL format: ${err.message}`));
                    }
                    
                    userClient.on('error', (err) => {
                        try { userClient.unbind(); } catch (e) {}
                        reject(new Error(`LDAP Connection Failed for user authentication: ${err.message}`));
                    });

                    userClient.bind(userDN, password, (err) => {
                        try { userClient.unbind(); } catch (e) {}
                        if (err) {
                            if (err instanceof ldap.InvalidCredentialsError) {
                                return resolve({ authenticated: false, isLdapUser: true });
                            }
                            return reject(new Error(`LDAP user bind failed: ${err.message}`));
                        }
                        resolve({ authenticated: true, isLdapUser: true });
                    });
                });
            });
        });
    });
};

module.exports = { syncUsers, testConnection, authenticate };