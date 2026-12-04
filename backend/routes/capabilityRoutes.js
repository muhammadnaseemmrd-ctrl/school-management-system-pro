// What this account may do, and one search across what it may see (INT-012, INT-015, INT-016).
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const c = require('../controllers/capabilityController');

router.use(authenticate);
router.get('/', c.mine);
router.get('/search', c.search);

module.exports = router;
