const express = require('express');
const router = express.Router();
const chemistryController = require('../controllers/chemistryController');

router.post('/balance', chemistryController.balance);
router.post('/analyze', chemistryController.analyze);

module.exports = router;
