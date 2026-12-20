const express = require('express');
const {
    listVacations,
    createVacation,
    updateVacation,
    reapplyVacation,
    deleteVacation
} = require('../controllers/vacationController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

const checkVacationEditAccess = (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Não autorizado.' });
    const perms = req.user.permissions || [];
    if (
        req.user.is_super_admin ||
        req.user.isSuperAdmin ||
        perms.includes('schedule:edit:all') ||
        perms.includes('schedule:edit:own')
    ) {
        return next();
    }
    return res.status(403).json({ message: 'Acesso negado: permissão de edição de escala necessária para programar férias.' });
};

router.get('/', protect, listVacations);
router.post('/', protect, checkVacationEditAccess, createVacation);
router.put('/:id', protect, checkVacationEditAccess, updateVacation);
router.post('/:id/apply', protect, checkVacationEditAccess, reapplyVacation);
router.delete('/:id', protect, checkVacationEditAccess, deleteVacation);

module.exports = router;
