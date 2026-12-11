// The exam date sheet (E07). The office writes it; the school reads it once it is published.
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const c = require('../controllers/dateSheetController');

router.use(authenticate);

// A family sees only their own class's published sheets, so this one is open to every signed-in
// role and scoped inside the controller by who is asking.
router.get('/mine', c.mine);

const office = authorize('admin', 'director');
router.get('/', office, c.listTerms);
router.get('/sheet', office, c.getSheet);
router.put('/sheet', office, c.saveSheet);
router.post('/publish', office, c.publish);

module.exports = router;
