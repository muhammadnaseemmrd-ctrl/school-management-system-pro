// Mastery, spaced review, pathways and portfolios (M10).
//
// A learner reaches their own review queue and their own portfolio, because both are theirs. What
// the school counts as mastery, and the routes learners are put on, are an administrator's.
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const c = require('../controllers/masteryController');

router.use(authenticate);
const staff = authorize('admin', 'teacher');
const admin = authorize('admin');
const anyone = authorize('admin', 'teacher', 'student', 'parent');

router.get('/meta', anyone, c.meta);

router.get('/settings', staff, c.settings);
router.put('/settings', admin, c.saveSetting);

router.post('/evidence', staff, c.record);
router.post('/evidence/:id/correct', staff, c.correct);
router.get('/students/:studentId', anyone, c.forStudent);
router.get('/students/:studentId/diagnostic', staff, c.diagnostic);

router.get('/review/due', anyone, c.due);
router.get('/review/due/:studentId', anyone, c.due);
router.post('/review/:id/answer', anyone, c.answer);

router.get('/pathways', staff, c.pathways);
router.post('/pathways', admin, c.savePathway);
router.patch('/pathways/:id', admin, c.savePathway);
router.post('/pathways/:id/publish', admin, c.publishPathway);
router.get('/pathways/:pathwayId/students/:studentId', staff, c.position);
router.post('/pathways/:pathwayId/students/:studentId/advance', staff, c.advance);
router.post('/pathways/:pathwayId/students/:studentId/override', staff, c.override);
router.post('/pathways/:pathwayId/students/:studentId/reverse', staff, c.reverseOverride);
router.post('/pathways/:pathwayId/students/:studentId/approve-remediation', staff, c.approveRemediation);

router.get('/portfolios/deletion-queue', admin, c.deletionQueue);
router.get('/portfolios/:studentId', anyone, c.portfolio);
router.put('/portfolios/:studentId', anyone, c.savePortfolio);
router.post('/portfolios/:studentId/entries', anyone, c.saveEntry);
router.patch('/portfolios/:studentId/entries/:entryId', anyone, c.saveEntry);
router.post('/portfolios/:studentId/entries/:entryId/comment', staff, c.comment);
router.post('/portfolios/:studentId/share', anyone, c.share);
router.post('/portfolios/:studentId/revoke', anyone, c.revokeShare);
router.post('/portfolios/:studentId/request-deletion', anyone, c.requestDeletion);

module.exports = router;
