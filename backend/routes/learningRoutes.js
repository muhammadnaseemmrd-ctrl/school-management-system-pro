// The learning spaces and the work in them (M02). Everything here is a view over records that
// already exist, so the only guard needed is who may look.
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const c = require('../controllers/learningController');

router.use(authenticate);

router.get('/spaces', c.listSpaces);
router.get('/spaces/:id', c.getSpace);
router.get('/spaces/:id/activities', c.listActivities);
router.get('/activities/:id', c.getActivity);
router.patch('/activities/:id', c.updateActivity);
router.get('/results/:studentId', c.results);
router.post('/sweep', c.sweep);

module.exports = router;
