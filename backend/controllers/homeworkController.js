const mongoose = require('../lib/pgdoc');
const Homework = require('../models/Homework');
const Student = require('../models/Student');
const N = require('../utils/notify');
const { sendFailure } = require('../utils/httpError');

// Create Homework
exports.createHomework = async (req, res) => {
  try {
    const { classStandard, classDivision, subjectId, subjectName, title, description, dueDate } = req.body;

    // A teacher may name a class or a subject that does not exist yet and have it created, which
    // keeps setting homework quick. That shortcut has to be guarded: without these checks a request
    // with nothing in it created a class called "undefined" and then failed with a server error,
    // leaving the junk class behind in the school's own list for everyone to see.
    const named = (v) => {
      const s = String(v == null ? '' : v).trim();
      return s && s.toLowerCase() !== 'undefined' && s.toLowerCase() !== 'null' ? s.slice(0, 40) : '';
    };
    const standard = named(classStandard);
    const division = named(classDivision);
    const wantedSubject = named(subjectName);
    if (!named(title)) return res.status(400).json({ message: 'Give the homework a title.' });
    if (!standard || !division) return res.status(400).json({ message: 'Choose the class this homework is for.' });
    if (!subjectId && !wantedSubject) return res.status(400).json({ message: 'Choose the subject this homework is for.' });
    if (subjectId && !mongoose.isValidObjectId(String(subjectId))) return res.status(400).json({ message: 'That subject could not be read.' });
    if (!dueDate || Number.isNaN(new Date(dueDate).getTime())) return res.status(400).json({ message: 'Give a date it is due.' });

    const Class = require('../models/Class');
    let resolvedClassId;
    const cl = await Class.findOne({
      schoolId: req.user.schoolId,
      standard,
      division,
    });
    if (!cl) {
      const newClass = await Class.create({
        schoolId: req.user.schoolId,
        standard,
        division,
      });
      resolvedClassId = newClass._id;
    } else {
      resolvedClassId = cl._id;
    }

    const Subject = require('../models/Subject');
    let resolvedSubjectId = subjectId;
    if (wantedSubject) {
      const subName = wantedSubject;
      const subCode = subName.toUpperCase().replace(/\s+/g, '_');
      let subject = await Subject.findOne({
        schoolId: req.user.schoolId,
        name: { $regex: new RegExp(`^${subName}$`, 'i') }
      });
      if (!subject) {
        let codeCheck = await Subject.findOne({ schoolId: req.user.schoolId, code: subCode });
        if (codeCheck) {
          resolvedSubjectId = codeCheck._id;
        } else {
          subject = await Subject.create({
            schoolId: req.user.schoolId,
            name: subName,
            code: subCode,
          });
          resolvedSubjectId = subject._id;
        }
      } else {
        resolvedSubjectId = subject._id;
      }
    }

    if (!resolvedSubjectId) return res.status(400).json({ message: 'That subject could not be found.' });

    // Check that teacher teaches this subject in this class
    const Teacher = require('../models/Teacher');
    const teacher = await Teacher.findById(req.user.userId);
    if (!teacher) {
      return res.status(404).json({ message: 'Teacher profile not found' });
    }

    const isAssigned = teacher.subjectClassAssignments && teacher.subjectClassAssignments.some(
      a => a.subjectId.toString() === resolvedSubjectId.toString() && a.classId.toString() === resolvedClassId.toString()
    );
    const isClassTeacher = teacher.isClassTeacher && teacher.classTeacherOf && teacher.classTeacherOf.toString() === resolvedClassId.toString();

    if (!isAssigned && !isClassTeacher) {
      return res.status(403).json({ message: 'Access denied. You are not assigned to teach this subject in this class.' });
    }

    // Get total students in class
    const studentCount = await Student.countDocuments({
      classId: resolvedClassId,
      schoolId: req.user.schoolId,
    });

    const homework = await Homework.create({
      schoolId: req.user.schoolId,
      classId: resolvedClassId,
      subjectId: resolvedSubjectId,
      teacherId: req.user.userId,
      title,
      description,
      dueDate,
      totalStudents: studentCount,
    });

    try {
      const st = await N.students(req.user.schoolId, { classId: resolvedClassId });
      await N.notify({ schoolId: req.user.schoolId, recipients: st, title: `New homework: ${title}`, body: dueDate ? `Due ${new Date(dueDate).toLocaleDateString('en-GB')}` : '', link: '/student/dashboard#/homework', type: 'homework' });
    } catch (e) { console.error('homework notify', e.message); }

    res.status(201).json({
      message: 'Homework assigned successfully',
      homework,
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Get All Homework
exports.getAllHomework = async (req, res) => {
  try {
    const { classId, subjectId, page = 1, limit = 10 } = req.query;
    let query = { schoolId: req.user.schoolId };

    if (classId) query.classId = classId;
    if (subjectId) query.subjectId = subjectId;

    const homework = await Homework.find(query)
      .populate('classId', 'standard division')
      .populate('subjectId', 'name')
      .populate('teacherId', 'name')
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .sort({ dueDate: 1 });

    const total = await Homework.countDocuments(query);

    res.json({
      homework,
      pagination: {
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Get Homework for Student
exports.getHomeworkForStudent = async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;

    const student = await Student.findOne({
      _id: req.user.userId,
      schoolId: req.user.schoolId,
    });
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    const homework = await Homework.find({
      classId: student.classId,
      schoolId: req.user.schoolId,
    })
      .populate('subjectId', 'name')
      .populate('teacherId', 'name')
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .sort({ dueDate: 1 });

    res.json({
      homework,
      pagination: {
        total: await Homework.countDocuments({ classId: student.classId }),
      },
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Submit Homework
exports.submitHomework = async (req, res) => {
  try {
    const { homeworkId, fileUrl, reasonForMissing } = req.body;

    const homework = await Homework.findOne({
      _id: homeworkId || req.params.id,
      schoolId: req.user.schoolId,
    });
    if (!homework) {
      return res.status(404).json({ message: 'Homework not found' });
    }

    const submissionExists = homework.submissions.find(
      s => s.studentId.toString() === req.user.userId
    );

    if (submissionExists) {
      // Once a teacher has marked it, the work is the thing that was marked. A student who could
      // swap the file afterwards could change what the mark refers to.
      if (submissionExists.marks !== undefined && submissionExists.marks !== null) {
        return res.status(409).json({ message: 'This has already been marked, so it cannot be changed. Ask your teacher if you need to send something else.' });
      }
      if (reasonForMissing) {
        submissionExists.reasonForMissing = reasonForMissing;
        submissionExists.status = 'Not Submitted';
      } else {
        // Replacing a file the student sent earlier, so the count of who has handed in does not
        // move; only the first hand-in adds to it.
        const first = !submissionExists.fileUrl;
        submissionExists.fileUrl = fileUrl;
        submissionExists.submittedDate = new Date();
        submissionExists.reasonForMissing = '';
        submissionExists.status = new Date() <= new Date(homework.dueDate) ? 'Submitted' : 'Late';
        if (first) homework.submittedCount += 1;
      }
    } else {
      if (reasonForMissing) {
        homework.submissions.push({
          studentId: req.user.userId,
          reasonForMissing,
          status: 'Not Submitted',
        });
      } else {
        homework.submissions.push({
          studentId: req.user.userId,
          fileUrl,
          submittedDate: new Date(),
          status: new Date() <= new Date(homework.dueDate) ? 'Submitted' : 'Late',
        });
        homework.submittedCount += 1;
      }
    }

    await homework.save();

    res.json({
      message: 'Homework submitted successfully',
      homework,
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Grade Homework
exports.gradeHomework = async (req, res) => {
  try {
    const { homeworkId, studentId, marks, feedback } = req.body;

    const homework = await Homework.findOne({
      _id: homeworkId || req.params.id,
      schoolId: req.user.schoolId,
    });
    if (!homework) {
      return res.status(404).json({ message: 'Homework not found' });
    }

    const submission = homework.submissions.find(
      s => s.studentId.toString() === studentId
    );

    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    submission.marks = marks;
    submission.feedback = feedback;
    await homework.save();

    res.json({
      message: 'Homework graded successfully',
      submission,
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Update Homework
exports.updateHomework = async (req, res) => {
  try {
    const homework = await Homework.findOneAndUpdate(
      {
        _id: req.params.id,
        schoolId: req.user.schoolId,
      },
      req.body,
      { new: true, runValidators: true }
    );

    if (!homework) {
      return res.status(404).json({ message: 'Homework not found' });
    }

    res.json({
      message: 'Homework updated successfully',
      homework,
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Delete Homework
exports.deleteHomework = async (req, res) => {
  try {
    const homework = await Homework.findOneAndDelete({
      _id: req.params.id,
      schoolId: req.user.schoolId,
    });

    if (!homework) {
      return res.status(404).json({ message: 'Homework not found' });
    }

    res.json({ message: 'Homework deleted successfully' });
  } catch (error) {
    sendFailure(res, error);
  }
};
