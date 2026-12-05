// Specialist services, communication passports, assistive equipment and the money for access (M05).
//
// Reading a communication passport is open to teachers, because a passport only a coordinator can
// read is a passport nobody acts on — and what a teacher is shown leaves out why. Everything that
// commits the school or spends its money is an administrator's.
const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const c = require('../controllers/supportServicesController');

router.use(authenticate);
const staff = authorize('admin', 'teacher');
const admin = authorize('admin');

router.get('/meta', staff, c.meta);

router.get('/passports', staff, c.passports);
router.get('/passports/:studentId', staff, c.passport);
router.put('/passports/:studentId', admin, c.savePassport);
router.post('/passports/:studentId/read', staff, c.acknowledgePassport);

router.get('/providers', staff, c.providers);
router.post('/providers', admin, c.saveProvider);
router.patch('/providers/:id', admin, c.saveProvider);
router.get('/providers/:id/case/:studentId', admin, c.providerCaseView);

router.get('/commitments', staff, c.commitments);
router.post('/commitments', admin, c.saveCommitment);
router.patch('/commitments/:id', admin, c.saveCommitment);

router.get('/sessions', staff, c.sessions);
router.post('/sessions', staff, c.book);
router.patch('/sessions/:id', staff, c.recordSession);
router.get('/fidelity', staff, c.fidelity);

router.get('/devices', staff, c.devices);
router.post('/devices', admin, c.saveDevice);
router.patch('/devices/:id', admin, c.saveDevice);
router.post('/devices/:id/issue', admin, c.issue);
router.post('/devices/:id/back', admin, c.takeBack);
router.get('/loans', staff, c.loans);

router.get('/funds', admin, c.funds);
router.post('/funds', admin, c.saveFund);
router.patch('/funds/:id', admin, c.saveFund);
router.get('/requests', staff, c.requests);
router.post('/requests', staff, c.request);
router.post('/requests/:id/decide', admin, c.decide);
router.post('/requests/:id/invoice', admin, c.matchInvoice);
router.get('/utilisation', admin, c.utilisation);

router.get('/majority', admin, c.majority);
router.get('/majority/:studentId', staff, c.majority);

module.exports = router;
