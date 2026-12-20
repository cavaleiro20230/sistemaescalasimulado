const express = require('express');
const {
    listHolidays,
    getPublicHolidays,
    createHoliday,
    updateHoliday,
    deleteHoliday,
    syncNationalHolidaysHandler,
    testHolidayApiHandler,
    replicateRecurringHandler,
    bulkUpdateDefaultStatusHandler,
    saveDefaultHolidayStatusHandler,
    extractHolidaysFromTextAI
} = require('../controllers/holidayController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

const checkHolidayManageAccess = (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Não autorizado.' });
    const perms = req.user.permissions || [];
    if (
        req.user.is_super_admin ||
        req.user.isSuperAdmin ||
        perms.includes('settings:read') ||
        perms.includes('settings:manage:statuses') ||
        perms.includes('settings:manage:smtp') ||
        perms.includes('users:manage')
    ) {
        return next();
    }
    return res.status(403).json({ message: 'Acesso negado para gerenciar feriados.' });
};

router.get('/public', getPublicHolidays);
router.get('/', protect, listHolidays);
router.post('/', protect, checkHolidayManageAccess, createHoliday);
router.put('/:id', protect, checkHolidayManageAccess, updateHoliday);
router.delete('/:id', protect, checkHolidayManageAccess, deleteHoliday);
router.post('/sync-national', protect, checkHolidayManageAccess, syncNationalHolidaysHandler);
router.post('/test-api', protect, checkHolidayManageAccess, testHolidayApiHandler);
router.post('/replicate-recurring', protect, checkHolidayManageAccess, replicateRecurringHandler);
router.post('/bulk-default-status', protect, checkHolidayManageAccess, bulkUpdateDefaultStatusHandler);
router.post('/default-status-setting', protect, checkHolidayManageAccess, saveDefaultHolidayStatusHandler);
router.post('/extract-ai', protect, checkHolidayManageAccess, extractHolidaysFromTextAI);

module.exports = router;
