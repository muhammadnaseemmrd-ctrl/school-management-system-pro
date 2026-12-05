const Subject = require('../models/Subject');
const { sendFailure } = require('../utils/httpError');

// Get All Subjects
exports.getAllSubjects = async (req, res) => {
  try {
    const schoolId = req.user.schoolId;
    const { page = 1, limit = 10, search } = req.query;

    let query = { schoolId };
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } },
      ];
    }

    const subjects = await Subject.find(query)
      .populate('assignedTeachers', 'name email')
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Subject.countDocuments(query);

    res.json({
      subjects,
      pagination: {
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Get Subject by ID
exports.getSubjectById = async (req, res) => {
  try {
    const subject = await Subject.findOne({
      _id: req.params.id,
      schoolId: req.user.schoolId,
    })
      .populate('assignedTeachers', 'name email phone');

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found' });
    }

    res.json({ subject });
  } catch (error) {
    sendFailure(res, error);
  }
};

// The per-standard rows arrive from a form, so the numbers come through as strings and a field the
// admin left alone comes through as ''. Total yearly lectures is optional — blank is stored as
// null and the timetable generator falls back to its own default — and the lecture length is any
// whole number of minutes, not one of three fixed choices.
const cleanLectureRows = (rows) => {
  if (!Array.isArray(rows)) return rows;
  const num = (v, lo, hi) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
  };
  return rows
    .filter((r) => r && r.standard !== undefined && r.standard !== null && String(r.standard).trim() !== '')
    .map((r) => {
      const total = num(r.totalPortionLectures, 1, 1000);
      const mins = num(r.lectureDuration, 5, 240);
      return {
        standard: String(r.standard).trim(),
        // Weekly lectures follow the yearly total over a 30 week year when one was given.
        weeklyLectures: num(r.weeklyLectures, 1, 60) || (total ? Math.max(1, Math.ceil(total / 30)) : 2),
        lectureDuration: mins === null ? '60' : String(mins),
        totalPortionLectures: total,
        weightage: num(r.weightage, 1, 10) || 1,
      };
    });
};

// Create Subject
exports.createSubject = async (req, res) => {
  try {
    const { name, code, maxMarks = 100, minMarks = 35, standard, lecturesPerStandard, defaultWeeklyLectures, weightage } = req.body;

    // Check if subject exists
    let subject = await Subject.findOne({
      schoolId: req.user.schoolId,
      code,
    });

    if (subject) {
      return res.status(400).json({ message: 'Subject with this code already exists' });
    }

    subject = await Subject.create({
      schoolId: req.user.schoolId,
      name,
      code,
      maxMarks,
      minMarks,
      standard,
      lecturesPerStandard: cleanLectureRows(lecturesPerStandard),
      defaultWeeklyLectures,
      weightage,
    });

    res.status(201).json({
      message: 'Subject created successfully',
      subject,
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Update Subject
exports.updateSubject = async (req, res) => {
  try {
    const subject = await Subject.findOneAndUpdate(
      {
        _id: req.params.id,
        schoolId: req.user.schoolId,
      },
      req.body.lecturesPerStandard === undefined
        ? req.body
        : { ...req.body, lecturesPerStandard: cleanLectureRows(req.body.lecturesPerStandard) },
      { new: true, runValidators: true }
    ).populate('assignedTeachers');

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found' });
    }

    res.json({
      message: 'Subject updated successfully',
      subject,
    });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Delete Subject
exports.deleteSubject = async (req, res) => {
  try {
    const subject = await Subject.findOneAndDelete({
      _id: req.params.id,
      schoolId: req.user.schoolId,
    });

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found' });
    }

    res.json({ message: 'Subject deleted successfully' });
  } catch (error) {
    sendFailure(res, error);
  }
};

// Assign Teacher to Subject
exports.assignTeacher = async (req, res) => {
  try {
    const { teacherId } = req.body;

    const subject = await Subject.findOneAndUpdate(
      {
        _id: req.params.id,
        schoolId: req.user.schoolId,
      },
      { $addToSet: { assignedTeachers: teacherId } },
      { new: true }
    ).populate('assignedTeachers');

    if (!subject) {
      return res.status(404).json({ message: 'Subject not found' });
    }

    res.json({
      message: 'Teacher assigned successfully',
      subject,
    });
  } catch (error) {
    sendFailure(res, error);
  }
};
