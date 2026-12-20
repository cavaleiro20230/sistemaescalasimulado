const jwt = require('jsonwebtoken');
const db = require('../config/db');

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      
      const [userRows] = await db.query('SELECT * FROM users WHERE id = ?', [decoded.id]);
      
      if (userRows.length > 0) {
        req.user = userRows[0];
        
        if (req.user.is_blocked) {
          return res.status(403).json({ message: 'Acesso bloqueado por um administrador.' });
        }
        
        // Fetch user permissions from the database
        const [permissionRows] = await db.query(
            `SELECT p.name FROM user_permissions up
             JOIN permissions p ON up.permission_id = p.id
             WHERE up.user_id = ?`,
            [req.user.id]
        );
        req.user.permissions = permissionRows.map(p => p.name);
        
        if (req.user.managed_departments) {
            try {
                req.user.managed_departments = JSON.parse(req.user.managed_departments);
            } catch (e) {
                req.user.managed_departments = [];
            }
        } else {
            req.user.managed_departments = [];
        }

        // Super Admin bypass logic
        // We check for username 'super.admin' or the is_super_admin flag if it exists
        if (req.user.username === 'super.admin' || req.user.is_super_admin) {
          req.user.is_super_admin = true;
        } else {
          req.user.is_super_admin = false;
        }

        next();
      } else {
        res.status(401).json({ message: 'Not authorized, user not found' });
      }
    } catch (error) {
      res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    res.status(401).json({ message: 'Not authorized, no token' });
  }
};

const checkPermission = (permission) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized' });
    }
    
    // Super Admin bypass
    if (req.user.is_super_admin) {
      return next();
    }

    if (!req.user.permissions.includes(permission)) {
      return res.status(403).json({ message: `Forbidden: You do not have the required '${permission}' permission.` });
    }
    next();
  };
};

module.exports = { protect, checkPermission };