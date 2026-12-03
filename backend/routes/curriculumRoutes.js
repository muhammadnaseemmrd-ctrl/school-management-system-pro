const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');
const C = require('../controllers/curriculumController');
const P = require('../controllers/curriculumPaperController');

const staff = authorize('admin', 'teacher');
const admin = authorize('admin');
router.use(authenticate);

// what the screens need to draw themselves
router.get('/meta', staff, C.meta);

// books and their chapters: an administrator records them, every teacher reads them
router.get('/books', staff, C.books);
router.post('/books/read-contents', admin, C.readContents);
router.post('/books', admin, C.createBook);
router.get('/books/:id', staff, C.book);
router.put('/books/:id', admin, C.updateBook);
router.post('/books/:id/:action(activate|retire)', admin, C.setBookState);
router.delete('/books/:id', admin, C.removeBook);

// what a class has actually been taught: the teacher of that class and subject keeps this
router.get('/coverage', staff, C.coverage);
router.put('/coverage', staff, C.setCoverage);

// term papers drafted from the taught chapters
router.get('/papers', staff, P.papers);
router.post('/papers/draft', staff, P.draft);
router.get('/papers/:id', staff, P.paper);
router.post('/papers/:id/redraw', staff, P.redraw);
router.post('/papers/:id/swap', staff, P.swap);
router.post('/papers/:id/approve', staff, P.approve);
router.post('/papers/:id/withdraw', staff, P.withdraw);
router.get('/papers/:id/print', staff, P.print);

module.exports = router;
