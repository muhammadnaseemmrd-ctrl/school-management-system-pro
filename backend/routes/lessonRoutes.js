// Lesson plans and templates (M03). A teacher writes and submits; somebody else approves.
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const c = require('../controllers/lessonController');

router.use(authenticate);
const staff = authorize('admin', 'teacher');

router.get('/', staff, c.list);
router.get('/pending', staff, c.pending);
router.post('/', staff, c.create);
router.get('/:id', staff, c.get);
router.patch('/:id', staff, c.update);
router.post('/:id/submit', staff, c.submit);
router.post('/:id/review', staff, c.review);

module.exports = router;
