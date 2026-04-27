const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const { isAdmin } = require('../middleware/adminMiddleware');
const adminController = require('../controllers/adminController');

router.use(verifyToken, isAdmin);

router.get('/stats', adminController.getDashboardStats);
router.get('/users', adminController.getUsers);
router.get('/logs', adminController.getLogs);
router.put('/users/:id/role', adminController.updateUserRole);
router.post('/users/:id/reset-password', adminController.forcePasswordReset);
router.delete('/users/:id', adminController.deleteUser);

module.exports = router;
