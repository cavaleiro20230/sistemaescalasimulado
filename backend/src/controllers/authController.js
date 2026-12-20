const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const auditService = require('../services/auditService');
const ldapService = require('../services/ldapService');
const emailService = require('../services/emailService');

const loginUser = async (req, res) => {
  const { username, password } = req.body;

  try {
    const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
    const settings = settingsRows[0];
    const isLdapEnabled = settings && settings.ldapHost && settings.syncEnabled;

    if (isLdapEnabled) {
      try {
        const ldapResult = await ldapService.authenticate(username, password, settings);

        if (ldapResult.authenticated) {
          const [rows] = await db.query('SELECT * FROM users WHERE username = ?', [username.trim()]);
          if (rows.length === 0) {
            return res.status(401).json({ message: 'Usuário autenticado no AD, mas não cadastrado no sistema.' });
          }
          const user = rows[0];
          if (user.is_blocked) {
            return res.status(403).json({ message: 'Seu acesso foi bloqueado por um administrador.' });
          }
          if (user.department === 'PENDENTE_LDAP') {
            return res.status(403).json({ message: 'Seu usuário aguarda ativação por um administrador.' });
          }
          
          const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '1d' });
          await auditService.logAction(user.id, 'USER_LOGIN', `Login via LDAP: ${user.username}`);
          
          const [permissionRows] = await db.query('SELECT p.name FROM user_permissions up JOIN permissions p ON up.permission_id = p.id WHERE up.user_id = ?', [user.id]);
          const permissions = permissionRows.map(p => p.name).filter(name => !name.toLowerCase().startsWith('condominium:'));
          
          let managed_departments = [];
          if (user.managed_departments) {
            try { managed_departments = JSON.parse(user.managed_departments); } catch (e) { managed_departments = []; }
          }
          
          return res.json({ 
            token, 
            user: { 
              id: user.id, username: user.username, name: user.name, email: user.email, 
              department: user.department, managed_departments, permissions, mustChangePassword: !!user.must_change_password,
              isSuperAdmin: user.username === 'super.admin'
            } 
          });

        } else if (ldapResult.isLdapUser) {
          return res.status(401).json({ message: 'Senha de rede incorreta.' });
        }
      } catch (ldapError) {
        console.error('LDAP Login Error:', ldapError.message);
      }
    }

    const [rows] = await db.query('SELECT * FROM users WHERE username = ?', [username.trim()]);
    if (rows.length === 0) {
      return res.status(401).json({ message: 'Usuário ou senha inválidos.' });
    }
    
    const user = rows[0];
    if (user.is_blocked) {
      return res.status(403).json({ message: 'Seu acesso foi bloqueado por um administrador.' });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Usuário ou senha inválidos.' });
    }

    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '1d' });
    await auditService.logAction(user.id, 'USER_LOGIN', `Login Local: ${user.username}`);
    
    const [permissionRows] = await db.query('SELECT p.name FROM user_permissions up JOIN permissions p ON up.permission_id = p.id WHERE up.user_id = ?', [user.id]);
    const permissions = permissionRows.map(p => p.name).filter(name => !name.toLowerCase().startsWith('condominium:'));
    
    let managed_departments = [];
    if (user.managed_departments) {
      try { managed_departments = JSON.parse(user.managed_departments); } catch (e) { managed_departments = []; }
    }
    
    res.json({ 
      token, 
      user: { 
        id: user.id, username: user.username, name: user.name, email: user.email, 
        department: user.department, managed_departments, permissions, mustChangePassword: !!user.must_change_password,
        isSuperAdmin: user.username === 'super.admin'
      } 
    });

  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const changeCurrentUserPassword = async (req, res) => {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    const userId = req.user.id;

    if (!currentPassword || !newPassword || !confirmPassword) {
        return res.status(400).json({ message: 'Todos os campos são obrigatórios.' });
    }

    if (newPassword !== confirmPassword) {
        return res.status(400).json({ message: 'As senhas não coincidem.' });
    }

    try {
        const [userRows] = await db.query('SELECT password, username FROM users WHERE id = ?', [userId]);
        if (userRows.length === 0) return res.status(404).json({ message: 'Usuário não encontrado.' });

        const user = userRows[0];
        const isMatch = await bcrypt.compare(currentPassword, user.password);

        if (!isMatch) {
            return res.status(401).json({ message: 'A senha atual está incorreta.' });
        }

        const hashedNewPassword = await bcrypt.hash(newPassword, 10);
        await db.query('UPDATE users SET password = ?, must_change_password = 0 WHERE id = ?', [hashedNewPassword, userId]);

        await auditService.logAction(userId, 'USER_PASSWORD_CHANGE', `Senha alterada com sucesso.`);
        res.json({ message: 'Senha alterada com sucesso!' });
    } catch (error) {
        res.status(500).json({ message: 'Erro ao processar a troca.', error: error.message });
    }
};

const forgotPassword = async (req, res) => {
    const { email } = req.body;
    try {
        const [users] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
        if (users.length === 0) return res.json({ message: 'Se o e-mail estiver correto, você receberá instruções.' });

        const user = users[0];
        const tempPassword = Math.random().toString(36).slice(-8);
        const hashedTemp = await bcrypt.hash(tempPassword, 10);

        await db.query('UPDATE users SET password = ?, must_change_password = 1 WHERE id = ?', [hashedTemp, user.id]);

        const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        await emailService.sendPasswordResetEmail({ settings: settingsRows[0], userEmail: user.email, tempPassword });

        res.json({ message: 'E-mail de recuperação enviado.' });
    } catch (error) {
        res.status(500).json({ message: 'Erro no servidor.' });
    }
};

module.exports = { loginUser, changeCurrentUserPassword, forgotPassword };