import React, { useState, useEffect } from 'react';
import MonthlyCollection from '../../components/admin/MonthlyCollection';
import DateSheet from '../../components/admin/DateSheet';
import { tabFromHash } from '../../app/dashboardTabs';
import useScrollTop from '../../utils/useScrollTop';
import { Accessibility, Inbox, 
  ArrowRight, BarChart3, Bell, BookOpen, GraduationCap, Users, Search, 
  Mail, Phone, Calendar, Shield, DollarSign, Award, MapPin, Plus, 
  Plug,
  Trash2, X, ClipboardList, ScanLine, BookOpenCheck, CheckCircle, Edit, Pencil, Settings, Menu, Wallet, WifiOff, FileText, HeartPulse, Palette, LifeBuoy, Upload, FileSpreadsheet, Building2, Compass, Library, ShoppingCart, BusFront, Landmark, Network, Sparkles, HeartHandshake, ShieldCheck as SecurityIcon } from 'lucide-react';
import { Toaster, toast } from 'react-hot-toast';
import apiClient from '../../utils/apiClient';
import ParentsManager from './ParentsManager';
import AccessPermissions from './AccessPermissions';
import SidebarNav from '../../components/SidebarNav';
import Admissions from './Admissions';
import Finance from './Finance';
import Staff from './Staff';
import AttendanceDesk from '../../components/attendance/AttendanceDesk';
import SafetyDesk from '../../components/safety/SafetyDesk';
import EarlyDesk from '../../components/early/EarlyDesk';
import StaffFamilyDesk from '../../components/comms/StaffFamilyDesk';
import StaffCare from '../../components/care/StaffCare';
import ThemeStudio from '../../components/theme/ThemeStudio';
import HelpDesk from '../../components/support/HelpDesk';
import Migration from '../../components/migration/Migration';
import DataCentre from '../../components/dataio/DataCentre';
import Campuses from '../../components/access/Campuses';
import useInstitution from '../../utils/useInstitution';
import PersonDocuments from '../../components/studio/PersonDocuments';
import GuideCenter from '../../components/guide/GuideCenter';
import Books from '../../components/curriculum/Books';
import PendingChanges from '../../components/acting/PendingChanges';
import BookShelf from '../../components/library/BookShelf';
import Inclusion from '../../components/inclusion/Inclusion';
import TermPapers from '../../components/curriculum/TermPapers';
import ImportPanel from '../../components/dataio/ImportPanel';
import RegistrarAdmin from '../../components/registrar/RegistrarAdmin';
import TrainingAdmin from '../../components/training/TrainingAdmin';
import LibraryAdmin from '../../components/library/LibraryAdmin';
import ProcureAdmin from '../../components/procure/ProcureAdmin';
import TransportAdmin from '../../components/transport/TransportAdmin';
import AccountsAdmin from '../../components/accounts/AccountsAdmin';
import AnalyticsHub from '../../components/analytics/AnalyticsHub';
import GroupHub from '../../components/group/GroupHub';
import IntegrationsHub from '../../components/integrations/IntegrationsHub';
import AssistantHub from '../../components/assistant/AssistantHub';
import AdvancementHub from '../../components/advancement/AdvancementHub';
import SecurityHub from '../../components/security/SecurityHub';
import TimetablePlanning from '../../components/timetable/TimetablePlanning';
import SyncDesk from '../../components/today/SyncDesk';
import DocStudio from '../../components/studio/DocStudio';
import AssessDesk from '../../components/assess/AssessDesk';
import OmrDesk from '../../components/omr/OmrDesk';
import { useLang } from '../../i18n/LanguageContext';
import { pickSchoolName } from '../../utils/schoolName';
import AdminAttendance from '../../components/attendance/AdminAttendance';
import StudentAttendanceAdmin from '../../components/attendance/StudentAttendanceAdmin';
import FeesCenter from '../../components/fees/FeesCenter';
import SchoolSetup from '../../components/admin/SchoolSetup';
import usePlan from '../../utils/usePlan';
import { PROVINCES } from '../../utils/pakistan';

const AdminDashboard = () => {
  const { t, lang } = useLang();
  const inst = useInstitution();   // a school, a college, a university, an academy or an institute
  // cards, certificates and report cards for one person, opened from their own row
  const [docsFor, setDocsFor] = useState(null);
  // The Teachers screen has its own search box: the shared one carries between tabs, and a
  // query typed while looking at students should not quietly hide half the staff.
  const [teacherSearch, setTeacherSearch] = useState('');
  const { has } = usePlan();
  const [pendingProofs, setPendingProofs] = useState(0);
  // Read through the shared registry so a screen this role names differently — '#/care'
  // meaning the care desk — is understood here too, not only when the bell is clicked.
  const getTabFromHash = () => tabFromHash('admin');

  const [activeTab, setActiveTab] = useState(() => {
    const tabFromHash = getTabFromHash();
    if (tabFromHash) return tabFromHash;
    return localStorage.getItem('adminActiveTab') || 'overview';
  });
  const mainRef = useScrollTop(activeTab);

  // Inside the canonical /app tree, Back moves between addresses and must not be trapped.
  const inCanonicalTree = typeof window !== 'undefined' && window.location.pathname.startsWith('/app');

  useEffect(() => {
    // Ensure hash is set on initial mount
    const tabFromHash = getTabFromHash();
    const initialTab = tabFromHash || activeTab;
    const pageUrl = `${window.location.pathname}#/${initialTab}`;
    window.history.replaceState({ tab: initialTab, sentinel: 0 }, '', pageUrl);
    // Fill the history stack with 30 sentinel entries so the back button
    // can never escape to Google or any external page
    if (!inCanonicalTree) for (let i = 1; i <= 30; i++) {
      window.history.pushState({ tab: initialTab, sentinel: i }, '', pageUrl);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    localStorage.setItem('adminActiveTab', activeTab);
    // Keep hash in sync when tab changes programmatically
    (inCanonicalTree ? window.history.replaceState : window.history.pushState).call(window.history, { tab: activeTab }, '', `${window.location.pathname}${window.location.search}#/${activeTab}`);
  }, [activeTab]);

  useEffect(() => {
    const handlePopState = (e) => {
      if (inCanonicalTree) return;
      // Replenish sentinel stack — push 5 entries back each time to keep the buffer deep.
      // The URL to hold is whatever the hash says now, not the tab this closure was built with:
      // pinning the stale tab here undid any hash a notification had just set.
      const fromHash = getTabFromHash();
      if (fromHash && fromHash !== activeTab) setActiveTab(fromHash);
      const tab = fromHash || activeTab;
      const pageUrl = `${window.location.pathname}#/${tab}`;
      for (let i = 0; i < 5; i++) {
        window.history.pushState({ tab, sentinel: i }, '', pageUrl);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeTab]);

  // A link to '#/<tab>' on the page we are already on is a same-document change: it remounts
  // nothing, so without this the hash moved and the screen did not. Every notification that
  // points at the dashboard the person is already looking at depended on it.
  useEffect(() => {
    const onHash = () => {
      const tab = getTabFromHash();
      if (tab && tab !== activeTab) setActiveTab(tab);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [activeTab]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [exams, setExams] = useState([]);
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [creatingSubject, setCreatingSubject] = useState(false);
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', maxMarks: 100, minMarks: 35, standards: [], lecturesPerStandard: [] });
  const [schoolDoc, setSchoolDoc] = useState(null);
  const schoolName = pickSchoolName(schoolDoc, lang);
  const [editingSubjectId, setEditingSubjectId] = useState(null);
  const [editingExamId, setEditingExamId] = useState(null);
  const [selectedExamStd, setSelectedExamStd] = useState(null);
  const [selectedExamName, setSelectedExamName] = useState(null);
  const [selectedExamKeys, setSelectedExamKeys] = useState([]);
  const [showAddExamModal, setShowAddExamModal] = useState(false);
  const [creatingExam, setCreatingExam] = useState(false);
  const [examForm, setExamForm] = useState({ name: '', standards: [], subjectId: '', date: '', maxMarks: 100, passingMarks: 35 });
  const [noticesCount, setNoticesCount] = useState(0);
  const [notices, setNotices] = useState([]);
  const [showAddNoticeModal, setShowAddNoticeModal] = useState(false);
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    category: 'General',
    content: '',
    targetAudience: 'All',
    priority: 'Medium',
    isPinned: false,
    attachments: [],
    visibleDays: 0
  });
  const [creatingNotice, setCreatingNotice] = useState(false);
  const [uploadingNoticeFile, setUploadingNoticeFile] = useState(false);
  const [loading, setLoading] = useState(true);
  // Fees states
  const [feeStructures, setFeeStructures] = useState([]);
  const [studentFees, setStudentFees] = useState([]);
  const [allStudentFees, setAllStudentFees] = useState([]);
  const [selectedFeeStd, setSelectedFeeStd] = useState(null);
  const [showSetFeeModal, setShowSetFeeModal] = useState(false);
  const [editingFeeId, setEditingFeeId] = useState(null); // null = create, string = edit mode (standard key)
  const [creatingFee, setCreatingFee] = useState(false);
  const [feeForm, setFeeForm] = useState({ standard: '', totalAmount: '', totalMonths: 12, totalInstallments: 4, academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}` });

  // Timetable states
  const [timetableConfig, setTimetableConfig] = useState({
    schoolStartTime: '08:00',
    schoolEndTime: '14:00',
    lectureDurationMinutes: 45,
    workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    breaks: [],
    academicYear: '2026-2027'
  });
  const [newBreak, setNewBreak] = useState({ name: 'Short Break', startTime: '', endTime: '' });
  const [timetableGenStd, setTimetableGenStd] = useState('');
  const [selectedViewClassId, setSelectedViewClassId] = useState('');
  const [classTimetables, setClassTimetables] = useState([]);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isGeneratingTimetable, setIsGeneratingTimetable] = useState(false);
  const [timetableTabMode, setTimetableTabMode] = useState(null);
  const [selectedViewTeacherId, setSelectedViewTeacherId] = useState('');
  const [allTimetables, setAllTimetables] = useState([]);
  const [ttEditClassId, setTtEditClassId] = useState(null); // class whose grid is in edit mode
  const [ttEditCell, setTtEditCell] = useState(null);       // period being edited in the modal
  const [ttSaving, setTtSaving] = useState(false);

  useEffect(() => {
    const fetchStudentFees = async () => {
      if (selectedFeeStd) {
        try {
          const res = await apiClient.get(`/fees/students/${selectedFeeStd}`);
          setStudentFees(res.data.fees || []);
        } catch (err) {
          console.error("Failed to fetch student fees:", err);
          toast.error("Failed to load student fees.");
        }
      } else {
        setStudentFees([]);
      }
    };
    fetchStudentFees();
  }, [selectedFeeStd]);

  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [showAddTeacherModal, setShowAddTeacherModal] = useState(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState(null);
  const [expandedStds, setExpandedStds] = useState(new Set());
  const [showAssignSubjectsModal, setShowAssignSubjectsModal] = useState(false);
  const [assignSubjectsTeacher, setAssignSubjectsTeacher] = useState(null); // the teacher object
  const [assignSubjectsIds, setAssignSubjectsIds] = useState([]);           // currently selected subjectIds
  const [savingSubjects, setSavingSubjects] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [grievances, setGrievances] = useState([]);
  const feesOn = has('fees');
  useEffect(() => {
    if (!feesOn) return;
    apiClient.get('/fees/overview').then((r) => setPendingProofs(r.data.pendingProofs || 0)).catch(() => {});
  }, [activeTab, feesOn]);
  const [selectedGrievance, setSelectedGrievance] = useState(null);
  const [revertMessage, setRevertMessage] = useState('');
  const [grievanceSubTab, setGrievanceSubTab] = useState('teacher'); // 'teacher' or 'student'
  const [teacherModalTab, setTeacherModalTab] = useState('basic'); // 'basic', 'contact', 'professional', 'qualifications', 'payroll', 'documents'
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assigningTeacher, setAssigningTeacher] = useState(null);
  const [tempAssignments, setTempAssignments] = useState({});
  const [assignSearchQuery, setAssignSearchQuery] = useState('');
  const [savingAssignments, setSavingAssignments] = useState(false);

  const [selectedClassFilter, setSelectedClassFilter] = useState('');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('');

  // Class/Standard Setup and filtering states
  const [selectedStandard, setSelectedStandard] = useState(null);
  const [selectedDivision, setSelectedDivision] = useState(null);
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [selectedManageClassStd, setSelectedManageClassStd] = useState(null);

  const [showClassSetupModal, setShowClassSetupModal] = useState(false);
  const [totalNumericStandards, setTotalNumericStandards] = useState(10);
  const [prePrimaryChecklist, setPrePrimaryChecklist] = useState({
    Playgroup: false,
    Nursery: false,
    'Junior KG': false,
    'Senior KG': false
  });
  const [divisionsCountMap, setDivisionsCountMap] = useState({});

  const sortStandards = (a, b) => {
    const order = { 'playgroup': 1, 'nursery': 2, 'junior kg': 3, 'senior kg': 4 };
    const aLower = a.toLowerCase();
    const bLower = b.toLowerCase();
    
    const aOrder = order[aLower];
    const bOrder = order[bLower];
    
    if (aOrder && bOrder) return aOrder - bOrder;
    if (aOrder) return -1;
    if (bOrder) return 1;
    
    const aNum = parseInt(a, 10);
    const bNum = parseInt(b, 10);
    if (!isNaN(aNum) && !isNaN(bNum)) return aNum - bNum;
    if (!isNaN(aNum)) return -1;
    if (!isNaN(bNum)) return 1;
    return a.localeCompare(b);
  };

  const getActiveStandards = () => {
    const list = [];
    if (prePrimaryChecklist.Playgroup) list.push('Playgroup');
    if (prePrimaryChecklist.Nursery) list.push('Nursery');
    if (prePrimaryChecklist['Junior KG']) list.push('Junior KG');
    if (prePrimaryChecklist['Senior KG']) list.push('Senior KG');
    
    const count = parseInt(totalNumericStandards || 0, 10);
    for (let i = 1; i <= count; i++) {
      list.push(i.toString());
    }
    return list;
  };

  const handleSaveClassSetup = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const activeStds = getActiveStandards();

      // Build a map of NEW config: standard -> divisionsCount (from modal inputs)
      const newConfigMap = {};
      for (const std of activeStds) {
        newConfigMap[std] = parseInt(divisionsCountMap[std] || 1, 10);
      }

      // Merge with EXISTING classes so we never silently remove them.
      // For each existing standard NOT in the new modal selection, keep its current division count.
      const existingStdMap = {};
      for (const cls of classes) {
        const std = cls.standard;
        if (!existingStdMap[std]) existingStdMap[std] = new Set();
        existingStdMap[std].add(cls.division);
      }

      const mergedConfig = { ...existingStdMap };
      // Overlay new config on top (new values win for standards the user explicitly set up)
      for (const std of activeStds) {
        // Generate division letters for the requested count
        const count = newConfigMap[std];
        const letters = Array.from({ length: count }, (_, i) => String.fromCharCode(65 + i));
        mergedConfig[std] = new Set(letters);
      }

      // Convert merged map to classesConfig array
      const classesConfig = Object.entries(mergedConfig).map(([standard, divSet]) => ({
        standard,
        divisionsCount: divSet.size
      }));

      await apiClient.post('/classes/bulk-setup', { classesConfig });
      toast.success('Classes updated successfully!');
      
      await fetchData();
      
      setShowClassSetupModal(false);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to setup classes');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteClass = async (classId) => {
    setLoading(true);
    try {
      await apiClient.delete(`/classes/${classId}`);
      toast.success('Division deleted and students distributed to other divisions successfully!');
      await fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete division');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStandard = async (stdName) => {
    setLoading(true);
    try {
      await apiClient.delete(`/classes/standard/${stdName}`);
      toast.success(`Standard "${stdName}" and its divisions deleted successfully!`);
      await fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete standard');
    } finally {
      setLoading(false);
    }
  };

  const handleAddDivision = async (stdName) => {
    const currentDivs = classes
      .filter(c => c.standard === stdName)
      .map(c => c.division.toUpperCase());
    
    let nextLetter = 'A';
    if (currentDivs.length > 0) {
      const charCodes = currentDivs.map(d => d.charCodeAt(0));
      const maxCode = Math.max(...charCodes);
      nextLetter = String.fromCharCode(maxCode + 1);
    }

    setLoading(true);
    try {
      await apiClient.post('/classes', {
        standard: stdName,
        division: nextLetter
      });
      toast.success(`Division "${nextLetter}" added successfully to Standard "${stdName}"!`);
      await fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to add division');
    } finally {
      setLoading(false);
    }
  };
  const handleOpenClassSetupModal = () => {
    const prePrimary = {
      Playgroup: classes.some(c => c.standard === 'Playgroup'),
      Nursery: classes.some(c => c.standard === 'Nursery'),
      'Junior KG': classes.some(c => c.standard === 'Junior KG'),
      'Senior KG': classes.some(c => c.standard === 'Senior KG'),
    };
    
    let maxNumeric = 0;
    classes.forEach(c => {
      const num = parseInt(c.standard, 10);
      if (!isNaN(num) && num > maxNumeric) {
        maxNumeric = num;
      }
    });
    
    const counts = {};
    const uniqueStds = [...new Set(classes.map(c => c.standard))];
    uniqueStds.forEach(std => {
      const count = classes.filter(c => c.standard === std).length;
      counts[std] = count;
    });

    setPrePrimaryChecklist(prePrimary);
    setTotalNumericStandards(maxNumeric || 10);
    setDivisionsCountMap(counts);
    setShowClassSetupModal(true);
  };

  const handleStdDivChange = (std, div) => {
    const matched = classes.find(c => String(c.standard) === String(std) && String(c.division) === String(div));
    setTeacherForm(prev => ({
      ...prev,
      classTeacherOf: matched ? matched._id : ''
    }));
  };

  // Teacher Form State
  const [teacherForm, setTeacherForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    employeeId: '',
    staffCode: '',
    firstName: '',
    middleName: '',
    lastName: '',
    gender: 'Male',
    dateOfBirth: '',
    bloodGroup: '',
    cnicNumber: '',
    ntnNumber: '',
    nationality: 'Pakistani',
    maritalStatus: 'Single',
    alternateMobileNumber: '',
    emergencyContactNumber: '',
    currentAddress: '',
    permanentAddress: '',
    city: '',
    province: '',
    postalCode: '',
    designation: '',
    department: '',
    joiningDate: '',
    employmentType: 'Full-Time',
    experience: 0,
    previousSchool: '',
    employeeStatus: 'Active',
    reportingTo: '',
    basicSalary: 0,
    hra: 0,
    da: 0,
    otherAllowances: 0,
    deductions: 0,
    pf: 0,
    tax: 0,
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    isClassTeacher: false,
    classTeacherOf: '',
    classTeacherStandard: '',
    classTeacherDivision: '',
    subjectIds: [],
    qualifications: [
      { degree: 'B.Ed', university: '', year: '', percentageCGPA: '' },
      { degree: 'M.Ed', university: '', year: '', percentageCGPA: '' },
    ],
    docCnicCopy: '',
    docNtnCertificate: '',
    docDegreeCertificates: '',
    docResume: '',
  });

  // Student Form State
  const [studentForm, setStudentForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    rollNumber: '',
    admissionNumber: '',
    firstName: '',
    middleName: '',
    lastName: '',
    fullName: '',
    gender: 'Male',
    dateOfBirth: '',
    bloodGroup: '',
    photo: '',
    cnicNumber: '',
    nationality: 'Pakistani',
    religion: '',
    motherTongue: '',

    mobileNumber: '',
    alternateMobileNumber: '',
    emailAddress: '',
    currentAddress: '',
    permanentAddress: '',
    city: '',
    province: '',
    country: 'Pakistan',
    postalCode: '',

    fatherName: '',
    fatherOccupation: '',
    fatherMobileNumber: '',
    fatherEmail: '',

    motherName: '',
    motherOccupation: '',
    motherMobileNumber: '',
    motherEmail: '',

    guardianName: '',
    guardianRelationship: '',
    guardianMobileNumber: '',
    guardianAddress: '',

    classStandard: '',
    classDivision: '',
    classId: '',
    division: '',
    house: '',
    academicYear: '',
    admissionDate: '',
    previousSchool: 'Fresh',
    studentStatus: 'Active',
    medium: 'English',
    subjectsEnrolled: [],

    allergies: '',
    medicalConditions: '',
    disability: '',
    emergencyContactName: '',
    emergencyContactRelationship: '',
    emergencyContactMobileNumber: '',
    doctorName: '',
    medicalNotes: '',

    usesSchoolBus: 'No',
    busRoute: '',
    busStop: '',
    busNumber: '',
    driverName: '',
    driverContact: '',

    libraryCardNumber: '',
    booksIssued: 0,
    issueDate: '',
    returnDate: '',
    fine: 0,
    bookStatus: '',

    username: '',
    accountStatus: 'Active',

    docBirthCertificate: '',
    docCnicCopy: '',
    docPreviousMarksheet: '',
    docTransferCertificate: '',
    docLeavingCertificate: '',
    docPassportPhoto: '',
    docParentIdProof: '',
    docAddressProof: '',
    docIncomeCertificate: '',
    docDomicileCertificate: '',
  });

  const [studentModalTab, setStudentModalTab] = useState('basic');
  const [selectedStudentForDetails, setSelectedStudentForDetails] = useState(null);
  const [showStudentDetailsModal, setShowStudentDetailsModal] = useState(false);
  const [adminStudentProfile, setAdminStudentProfile] = useState(null);
  const [adminFilterStartDate, setAdminFilterStartDate] = useState(new Date(Date.now() - 89 * 86400000).toISOString().split('T')[0]);
  const [adminFilterEndDate, setAdminFilterEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [adminStudentModalTab, setAdminStudentModalTab] = useState('info');
  const [adminLoadingDetails, setAdminLoadingDetails] = useState(false);

  const [uploadingField, setUploadingField] = useState(null);

  const handleFileUpload = async (e, fieldName, targetForm = 'teacher') => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingField(fieldName);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await apiClient.post('/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      if (targetForm === 'student') {
        setStudentForm((prev) => ({
          ...prev,
          [fieldName]: res.data.url,
        }));
      } else {
        setTeacherForm((prev) => ({
          ...prev,
          [fieldName]: res.data.url,
        }));
      }
    } catch (err) {
      console.error('File upload failed', err);
      toast.error('File upload failed. Please try again.');
    } finally {
      setUploadingField(null);
    }
  };

  const fetchAdminStudentProfile = async (studentId) => {
    try {
      setAdminLoadingDetails(true);
      const res = await apiClient.get(`/attendance/admin/student/${studentId}?startDate=${adminFilterStartDate}&endDate=${adminFilterEndDate}`);
      setAdminStudentProfile(res.data);
    } catch (err) {
      toast.error('Failed to load student details.');
    } finally {
      setAdminLoadingDetails(false);
    }
  };

  useEffect(() => {
    if (showStudentDetailsModal && selectedStudentForDetails?._id) {
      fetchAdminStudentProfile(selectedStudentForDetails._id);
    }
  }, [showStudentDetailsModal, selectedStudentForDetails?._id, adminFilterStartDate, adminFilterEndDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchData = async () => {
    try {
      setLoading(true);
      const resTeachers = await apiClient.get('/teachers?limit=1000');
      setTeachers(resTeachers.data.teachers || []);

      const resStudents = await apiClient.get('/students?limit=1000');
      setStudents(resStudents.data.students || []);

      const resProfile = await apiClient.get('/auth/profile').catch(() => null);
      if (resProfile?.data?.user) {
        setSchoolDoc(resProfile.data.user.schoolId || null);
      }

      const resClasses = await apiClient.get('/classes?limit=1000').catch(() => ({ data: { classes: [] } }));
      setClasses(resClasses.data.classes || []);

      const resSubjects = await apiClient.get('/subjects').catch(() => ({ data: { subjects: [] } }));
      setSubjects(resSubjects.data.subjects || []);

      const resExams = await apiClient.get('/marks/exams?limit=1000').catch(() => ({ data: { exams: [] } }));
      setExams(resExams.data.exams || []);

      const resNotices = await apiClient.get('/notices?limit=1000').catch(() => ({ data: { notices: [] } }));
      setNotices(resNotices.data.notices || []);
      setNoticesCount(resNotices.data.notices?.length || 0);

      const resGrievances = await apiClient.get('/complaints?limit=1000').catch(() => ({ data: { complaints: [] } }));
      setGrievances(resGrievances.data.complaints || []);

      const resFees = await apiClient.get('/fees/structures').catch(() => ({ data: { structures: [] } }));
      const fetchedStructures = resFees.data.structures || [];
      setFeeStructures(fetchedStructures);

      // Fetch all student fee records globally for overview
      try {
        const allFeesData = [];
        for (const struct of fetchedStructures) {
          const res = await apiClient.get(`/fees/students/${struct.standard}`).catch(() => ({ data: { fees: [] } }));
          allFeesData.push(...(res.data.fees || []));
        }
        setAllStudentFees(allFeesData);
      } catch (feeErr) {
        console.error('Failed to load all student fees for overview:', feeErr);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchTimetableConfig = async () => {
    try {
      const res = await apiClient.get('/timetables/config');
      if (res.data.config) {
        setTimetableConfig(res.data.config);
      }
    } catch (err) {
      console.error('Failed to load timetable config:', err);
    }
  };

  const handleSaveTimetableConfig = async (e) => {
    e.preventDefault();
    try {
      setIsSavingConfig(true);
      const res = await apiClient.post('/timetables/config', timetableConfig);
      setTimetableConfig(res.data.config);
      toast.success('School timetable configuration saved!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save timetable configuration');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleGenerateTimetable = async () => {
    try {
      setIsGeneratingTimetable(true);
      const res = await apiClient.post('/timetables/generate', {
        standards: []
      });
      toast.success(res.data.message || 'Timetable generated successfully!');
      if (selectedViewClassId) {
        fetchClassTimetable(selectedViewClassId);
      }
      fetchAllTimetables();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to auto-generate timetable');
    } finally {
      setIsGeneratingTimetable(false);
    }
  };

  const openTimetableCell = (cls, day, slot, match) => {
    setTtEditCell({
      classId: cls._id,
      className: `Std ${cls.standard} (${cls.division})`,
      day,
      slot,
      subjectId: match?.subjectId?._id || match?.subjectId || '',
      teacherId: match?.teacherId?._id || match?.teacherId || '',
      room: match?.room || '',
      hasLesson: !!match && !match.isBreak,
      clash: null,
    });
  };

  // Picking a subject pre-selects the teacher already assigned to that subject for this class
  const pickTimetableSubject = (subjectId) => {
    setTtEditCell((cell) => {
      if (!cell) return cell;
      const assigned = teachers.find(t => (t.subjectClassAssignments || []).some(a =>
        (a.classId?._id || a.classId)?.toString() === cell.classId.toString() &&
        (a.subjectId?._id || a.subjectId)?.toString() === subjectId));
      return { ...cell, subjectId, teacherId: assigned ? assigned._id : cell.teacherId, clash: null };
    });
  };

  const [ttRooms, setTtRooms] = useState([]);
  useEffect(() => {
    if (ttEditCell && !ttRooms.length) apiClient.get('/timetable-ops/rooms').then((r) => setTtRooms((r.data.rooms || []).filter((x) => x.active))).catch(() => {});
  }, [!!ttEditCell]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveTimetableCell = async ({ clear = false, force = false } = {}) => {
    const cell = ttEditCell;
    if (!cell) return;
    if (!clear && (!cell.subjectId || !cell.teacherId)) {
      toast.error('Choose both a subject and a teacher.');
      return;
    }
    const [startTime, endTime] = cell.slot.split(' - ');
    try {
      setTtSaving(true);
      await apiClient.put(`/timetables/class/${cell.classId}/slot`, {
        dayOfWeek: cell.day, startTime, endTime,
        subjectId: cell.subjectId, teacherId: cell.teacherId, room: cell.room,
        clear, force,
      });
      toast.success(clear ? 'Period cleared.' : 'Period updated.');
      setTtEditCell(null);
      await fetchAllTimetables();
      if (selectedViewClassId) fetchClassTimetable(selectedViewClassId);
    } catch (err) {
      const d = err.response?.data || {};
      if (err.response?.status === 409 && (d.clash || d.roomClash || d.roomInactive || d.capacity || d.roomKind)) {
        setTtEditCell((c) => c && { ...c, clash: d.message, hardClash: !!(d.roomClash || d.roomInactive) });
      } else {
        toast.error(err.response?.data?.message || 'Failed to update the period');
      }
    } finally {
      setTtSaving(false);
    }
  };

  const printSpecificTimetable = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('printable-timetable');
    window.print();
    el.classList.remove('printable-timetable');
  };

  const fetchClassTimetable = async (classId) => {
    if (!classId) return;
    try {
      const res = await apiClient.get(`/timetables/class/${classId}`);
      setClassTimetables(res.data.timetables || []);
    } catch (err) {
      console.error('Failed to fetch class timetable:', err);
    }
  };

  const fetchAllTimetables = async () => {
    try {
      const res = await apiClient.get('/timetables');
      setAllTimetables(res.data.timetables || []);
    } catch (err) {
      console.error('Failed to fetch all timetables:', err);
    }
  };

  const handleUpdateGrievanceStatus = async (id, status) => {
    try {
      await apiClient.put(`/complaints/${id}/status`, {
        status,
        resolution: status === 'Resolved' ? revertMessage : undefined
      });
      toast.success(`Grievance status updated to ${status === 'In Progress' ? 'Under Process' : 'Completed'}!`);
      setRevertMessage('');
      setSelectedGrievance(null);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update grievance');
    }
  };

  useEffect(() => {
    fetchData();
    fetchTimetableConfig();
    fetchAllTimetables();
  }, []);

  useEffect(() => {
    if (selectedViewClassId) {
      fetchClassTimetable(selectedViewClassId);
    } else {
      setClassTimetables([]);
    }
  }, [selectedViewClassId]);

  const handleOpenAddTeacher = () => {
    if (classes.length === 0) {
      toast.error('student and teacher cannot be added unless and until the std and division are not set');
      return;
    }
    setEditingTeacherId(null);
    setTeacherForm({
      name: '', email: '', password: '', phone: '', employeeId: '', staffCode: '',
      firstName: '', middleName: '', lastName: '', gender: 'Male', dateOfBirth: '',
      bloodGroup: '', cnicNumber: '', ntnNumber: '', nationality: 'Pakistani',
      maritalStatus: 'Single', alternateMobileNumber: '', emergencyContactNumber: '',
      currentAddress: '', permanentAddress: '', city: '', province: '', postalCode: '',
      designation: '', department: '', joiningDate: '', employmentType: 'Full-Time',
      experience: 0, previousSchool: '', employeeStatus: 'Active', reportingTo: '',
      basicSalary: 0, hra: 0, da: 0, otherAllowances: 0, deductions: 0, pf: 0, tax: 0,
      bankName: '', accountNumber: '', ifscCode: '', isClassTeacher: false, classTeacherOf: '',
      classTeacherStandard: '', classTeacherDivision: '', subjectIds: [],
      qualifications: [
        { degree: 'B.Ed', university: '', year: '', percentageCGPA: '' },
        { degree: 'M.Ed', university: '', year: '', percentageCGPA: '' },
      ],
      docCnicCopy: '', docNtnCertificate: '', docDegreeCertificates: '', docResume: '',
    });
    setTeacherModalTab('basic');
    setShowAddTeacherModal(true);
  };

  const handleOpenEditTeacher = (teacher) => {
    setEditingTeacherId(teacher._id);
    setTeacherForm({
      name: teacher.name || '',
      email: teacher.email || '',
      password: '',
      phone: teacher.phone || '',
      employeeId: teacher.employeeId || '',
      staffCode: teacher.staffCode || '',
      firstName: teacher.firstName || '',
      middleName: teacher.middleName || '',
      lastName: teacher.lastName || '',
      gender: teacher.gender || 'Male',
      dateOfBirth: teacher.dateOfBirth ? teacher.dateOfBirth.split('T')[0] : '',
      bloodGroup: teacher.bloodGroup || '',
      cnicNumber: teacher.cnicNumber || '',
      ntnNumber: teacher.ntnNumber || '',
      nationality: teacher.nationality || 'Pakistani',
      maritalStatus: teacher.maritalStatus || 'Single',
      alternateMobileNumber: teacher.alternateMobileNumber || '',
      emergencyContactNumber: teacher.emergencyContactNumber || '',
      currentAddress: teacher.currentAddress || '',
      permanentAddress: teacher.permanentAddress || '',
      city: teacher.city || '',
      province: teacher.province || '',
      postalCode: teacher.postalCode || '',
      designation: teacher.designation || '',
      department: teacher.department || '',
      joiningDate: teacher.joiningDate ? teacher.joiningDate.split('T')[0] : '',
      employmentType: teacher.employmentType || 'Full-Time',
      experience: teacher.experience || 0,
      previousSchool: teacher.previousSchool || '',
      employeeStatus: teacher.employeeStatus || 'Active',
      reportingTo: teacher.reportingTo || '',
      basicSalary: teacher.salaryDetails?.basicSalary || 0,
      hra: teacher.salaryDetails?.hra || 0,
      da: teacher.salaryDetails?.da || 0,
      otherAllowances: teacher.salaryDetails?.otherAllowances || 0,
      deductions: teacher.salaryDetails?.deductions || 0,
      pf: teacher.salaryDetails?.pf || 0,
      tax: teacher.salaryDetails?.tax || 0,
      bankName: teacher.salaryDetails?.bankName || '',
      accountNumber: teacher.salaryDetails?.accountNumber || '',
      ifscCode: teacher.salaryDetails?.ifscCode || '',
      isClassTeacher: teacher.isClassTeacher || false,
      classTeacherOf: teacher.classTeacherOf?._id || teacher.classTeacherOf || '',
      classTeacherStandard: teacher.classTeacherOf?.standard || '',
      classTeacherDivision: teacher.classTeacherOf?.division || '',
      subjectIds: teacher.subjectIds ? teacher.subjectIds.map(s => s._id || s) : [],
      qualifications: teacher.qualifications && teacher.qualifications.length > 0 ? teacher.qualifications.map(q => ({
        degree: q.degree || 'B.Ed',
        university: q.university || '',
        year: q.year || '',
        percentageCGPA: q.percentageCGPA || ''
      })) : [
        { degree: 'B.Ed', university: '', year: '', percentageCGPA: '' },
        { degree: 'M.Ed', university: '', year: '', percentageCGPA: '' },
      ],
      docCnicCopy: teacher.documents?.cnicCopy || '',
      docNtnCertificate: teacher.documents?.ntnCertificate || '',
      docDegreeCertificates: teacher.documents?.degreeCertificates || '',
      docResume: teacher.documents?.resume || '',
    });
    setTeacherModalTab('basic');
    setShowAddTeacherModal(true);
  };

  const handleOpenAddStudent = () => {
    if (classes.length === 0) {
      toast.error('student and teacher cannot be added unless and until the std and division are not set');
      return;
    }
    setEditingStudentId(null);
    setStudentForm({
      name: '', email: '', password: '', phone: '', rollNumber: '', admissionNumber: '',
      firstName: '', middleName: '', lastName: '', fullName: '', gender: 'Male',
      dateOfBirth: '', bloodGroup: '', photo: '', cnicNumber: '', nationality: 'Pakistani',
      religion: '', motherTongue: '', mobileNumber: '', alternateMobileNumber: '',
      emailAddress: '', currentAddress: '', permanentAddress: '', city: '', province: '',
      country: 'Pakistan', postalCode: '', fatherName: '', fatherOccupation: '',
      fatherMobileNumber: '', fatherEmail: '', motherName: '', motherOccupation: '',
      motherMobileNumber: '', motherEmail: '', guardianName: '', guardianRelationship: '',
      guardianMobileNumber: '', guardianAddress: '', classStandard: '', classDivision: '',
      classId: '', division: '', house: '', academicYear: '', admissionDate: '',
      previousSchool: 'Fresh', studentStatus: 'Active', medium: 'English', subjectsEnrolled: [],
      allergies: '', medicalConditions: '', disability: '', emergencyContactName: '',
      emergencyContactRelationship: '', emergencyContactMobileNumber: '', doctorName: '',
      medicalNotes: '', usesSchoolBus: 'No', busRoute: '', busStop: '', busNumber: '',
      driverName: '', driverContact: '', libraryCardNumber: '', booksIssued: 0,
      issueDate: '', returnDate: '', fine: 0, bookStatus: '', username: '', accountStatus: 'Active',
      docBirthCertificate: '', docCnicCopy: '', docPreviousMarksheet: '',
      docTransferCertificate: '', docLeavingCertificate: '', docPassportPhoto: '',
      docParentIdProof: '', docAddressProof: '', docIncomeCertificate: '', docDomicileCertificate: '',
    });
    setStudentModalTab('basic');
    setShowAddStudentModal(true);
  };

  const handleOpenEditStudent = (student) => {
    setEditingStudentId(student._id);
    setStudentForm({
      name: student.name || '',
      email: student.email || '',
      password: '',
      phone: student.phone || '',
      rollNumber: student.rollNumber || '',
      admissionNumber: student.admissionNumber || '',
      firstName: student.firstName || '',
      middleName: student.middleName || '',
      lastName: student.lastName || '',
      fullName: student.fullName || '',
      gender: student.gender || 'Male',
      dateOfBirth: student.dateOfBirth ? student.dateOfBirth.split('T')[0] : '',
      bloodGroup: student.bloodGroup || '',
      photo: student.photo || '',
      cnicNumber: student.cnicNumber || '',
      nationality: student.nationality || 'Pakistani',
      religion: student.religion || '',
      motherTongue: student.motherTongue || '',
      mobileNumber: student.mobileNumber || '',
      alternateMobileNumber: student.alternateMobileNumber || '',
      emailAddress: student.emailAddress || student.email || '',
      currentAddress: student.currentAddress || '',
      permanentAddress: student.permanentAddress || '',
      city: student.city || '',
      province: student.province || '',
      country: student.country || 'Pakistan',
      postalCode: student.postalCode || '',
      fatherName: student.father?.name || '',
      fatherOccupation: student.father?.occupation || '',
      fatherMobileNumber: student.father?.mobileNumber || '',
      fatherEmail: student.father?.email || '',
      motherName: student.mother?.name || '',
      motherOccupation: student.mother?.occupation || '',
      motherMobileNumber: student.mother?.mobileNumber || '',
      motherEmail: student.mother?.email || '',
      guardianName: student.guardian?.name || '',
      guardianRelationship: student.guardian?.relationship || '',
      guardianMobileNumber: student.guardian?.mobileNumber || '',
      guardianAddress: student.guardian?.address || '',
      classStandard: student.classId?.standard || '',
      classDivision: student.division || student.classId?.division || '',
      classId: student.classId?._id || student.classId || '',
      division: student.division || '',
      house: student.house || '',
      academicYear: student.academicYear || '',
      admissionDate: student.admissionDate ? student.admissionDate.split('T')[0] : '',
      previousSchool: student.previousSchool || 'Fresh',
      studentStatus: student.studentStatus || 'Active',
      medium: student.medium || 'English',
      subjectsEnrolled: student.subjectsEnrolled ? student.subjectsEnrolled.map(s => s._id || s) : [],
      allergies: student.allergies || '',
      medicalConditions: student.medicalConditions || '',
      disability: student.disability || '',
      emergencyContactName: student.emergencyContact?.name || '',
      emergencyContactRelationship: student.emergencyContact?.relationship || '',
      emergencyContactMobileNumber: student.emergencyContact?.mobileNumber || '',
      doctorName: student.doctorName || '',
      medicalNotes: student.medicalNotes || '',
      usesSchoolBus: student.usesSchoolBus || 'No',
      busRoute: student.busRoute || '',
      busStop: student.busStop || '',
      busNumber: student.busNumber || '',
      driverName: student.driverName || '',
      driverContact: student.driverContact || '',
      libraryCardNumber: student.libraryCardNumber || '',
      booksIssued: student.booksIssued || 0,
      issueDate: student.issueDate ? student.issueDate.split('T')[0] : '',
      returnDate: student.returnDate ? student.returnDate.split('T')[0] : '',
      fine: student.fine || 0,
      bookStatus: student.bookStatus || '',
      username: student.username || student.email || '',
      accountStatus: student.accountStatus || 'Active',
      docBirthCertificate: student.documents?.birthCertificate || '',
      docCnicCopy: student.documents?.cnicCopy || '',
      docPreviousMarksheet: student.documents?.previousMarksheet || '',
      docTransferCertificate: student.documents?.transferCertificate || '',
      docLeavingCertificate: student.documents?.leavingCertificate || '',
      docPassportPhoto: student.documents?.passportPhoto || '',
      docParentIdProof: student.documents?.parentIdProof || '',
      docAddressProof: student.documents?.addressProof || '',
      docIncomeCertificate: student.documents?.incomeCertificate || '',
      docDomicileCertificate: student.documents?.domicileCertificate || '',
    });
    setStudentModalTab('basic');
    setShowAddStudentModal(true);
  };

  const handleTeacherSubmit = async (e) => {
    e.preventDefault();
    try {
      const pwd = teacherForm.password || '';
      if (!editingTeacherId || pwd) {
        const isValid = pwd.length >= 6 && /[A-Z]/.test(pwd) && /[0-9]/.test(pwd) && /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(pwd);
        if (!isValid) {
          toast.error('Password must be at least 6 characters, contain 1 capital letter, 1 number, and 1 special character');
          return;
        }
      }
      // Structure qualifications and salaryDetails to match schema
      const payload = {
        ...teacherForm,
        classTeacherOf: teacherForm.isClassTeacher && teacherForm.classTeacherOf !== "" ? teacherForm.classTeacherOf : undefined,
        qualifications: teacherForm.qualifications.filter(q => q.university),
        salaryDetails: {
          basicSalary: Number(teacherForm.basicSalary),
          hra: Number(teacherForm.hra),
          da: Number(teacherForm.da),
          otherAllowances: Number(teacherForm.otherAllowances),
          deductions: Number(teacherForm.deductions),
          pf: Number(teacherForm.pf),
          tax: Number(teacherForm.tax),
          netSalary: Number(teacherForm.basicSalary) + Number(teacherForm.hra) + Number(teacherForm.da) + Number(teacherForm.otherAllowances) - Number(teacherForm.deductions),
          bankName: teacherForm.bankName,
          accountNumber: teacherForm.accountNumber,
          ifscCode: teacherForm.ifscCode,
        },
        documents: {
          cnicCopy: teacherForm.docCnicCopy,
          ntnCertificate: teacherForm.docNtnCertificate,
          degreeCertificates: teacherForm.docDegreeCertificates,
          resume: teacherForm.docResume,
        }
      };

      if (editingTeacherId) {
        await apiClient.put(`/teachers/${editingTeacherId}`, payload);
        toast.success('Teacher updated successfully!');
      } else {
        await apiClient.post('/teachers', payload);
        toast.success('Teacher created successfully!');
      }
      setShowAddTeacherModal(false);
      setEditingTeacherId(null);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save teacher');
    }
  };

  const handleStudentSubmit = async (e) => {
    e.preventDefault();
    try {
      const pwd = studentForm.password || '';
      if (!editingStudentId || pwd) {
        const isValid = pwd.length >= 6 && /[A-Z]/.test(pwd) && /[0-9]/.test(pwd) && /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(pwd);
        if (!isValid) {
          toast.error('Password must be at least 6 characters, contain 1 capital letter, 1 number, and 1 special character');
          return;
        }
      }
      const payload = {
        ...studentForm,
        father: {
          name: studentForm.fatherName,
          occupation: studentForm.fatherOccupation,
          mobileNumber: studentForm.fatherMobileNumber,
          email: studentForm.fatherEmail,
        },
        mother: {
          name: studentForm.motherName,
          occupation: studentForm.motherOccupation,
          mobileNumber: studentForm.motherMobileNumber,
          email: studentForm.motherEmail,
        },
        guardian: {
          name: studentForm.guardianName,
          relationship: studentForm.guardianRelationship,
          mobileNumber: studentForm.guardianMobileNumber,
          address: studentForm.guardianAddress,
        },
        emergencyContact: {
          name: studentForm.emergencyContactName,
          relationship: studentForm.emergencyContactRelationship,
          mobileNumber: studentForm.emergencyContactMobileNumber,
        },
        documents: {
          birthCertificate: studentForm.docBirthCertificate,
          cnicCopy: studentForm.docCnicCopy,
          previousMarksheet: studentForm.docPreviousMarksheet,
          transferCertificate: studentForm.docTransferCertificate,
          leavingCertificate: studentForm.docLeavingCertificate,
          passportPhoto: studentForm.docPassportPhoto,
          parentIdProof: studentForm.docParentIdProof,
          addressProof: studentForm.docAddressProof,
          incomeCertificate: studentForm.docIncomeCertificate,
          domicileCertificate: studentForm.docDomicileCertificate,
        }
      };

      if (editingStudentId) {
        await apiClient.put(`/students/${editingStudentId}`, payload);
        toast.success('Student updated successfully!');
      } else {
        await apiClient.post('/students', payload);
        toast.success('Student created successfully!');
      }
      setShowAddStudentModal(false);
      setEditingStudentId(null);
      setStudentForm({
        name: '', email: '', password: '', phone: '', rollNumber: '', admissionNumber: '',
        firstName: '', middleName: '', lastName: '', fullName: '', gender: 'Male',
        dateOfBirth: '', bloodGroup: '', photo: '', cnicNumber: '', nationality: 'Pakistani',
        religion: '', motherTongue: '', mobileNumber: '', alternateMobileNumber: '',
        emailAddress: '', currentAddress: '', permanentAddress: '', city: '', province: '',
        country: 'Pakistan', postalCode: '', fatherName: '', fatherOccupation: '',
        fatherMobileNumber: '', fatherEmail: '', motherName: '', motherOccupation: '',
        motherMobileNumber: '', motherEmail: '', guardianName: '', guardianRelationship: '',
        guardianMobileNumber: '', guardianAddress: '', classStandard: '', classDivision: '',
        classId: '', division: '', house: '', academicYear: '', admissionDate: '',
        previousSchool: 'Fresh', studentStatus: 'Active', medium: 'English', subjectsEnrolled: [],
        allergies: '', medicalConditions: '', disability: '', emergencyContactName: '',
        emergencyContactRelationship: '', emergencyContactMobileNumber: '', doctorName: '',
        medicalNotes: '', usesSchoolBus: 'No', busRoute: '', busStop: '', busNumber: '',
        driverName: '', driverContact: '', libraryCardNumber: '', booksIssued: 0,
        issueDate: '', returnDate: '', fine: 0, bookStatus: '', username: '', accountStatus: 'Active',
        docBirthCertificate: '', docCnicCopy: '', docPreviousMarksheet: '',
        docTransferCertificate: '', docLeavingCertificate: '', docPassportPhoto: '',
        docParentIdProof: '', docAddressProof: '', docIncomeCertificate: '', docDomicileCertificate: '',
      });
      setStudentModalTab('basic');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save student');
    }
  };

  const handleDeleteTeacher = async (id) => {
    if (!window.confirm('Are you sure you want to delete this teacher?')) return;
    try {
      await apiClient.delete(`/teachers/${id}`);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete teacher');
    }
  };

  const handleDeleteStudent = async (id) => {
    if (!window.confirm('Are you sure you want to delete this student?')) return;
    try {
      await apiClient.delete(`/students/${id}`);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete student');
    }
  };

  const handleNoticeSubmit = async (e) => {
    e.preventDefault();
    try {
      setCreatingNotice(true);
      await apiClient.post('/notices', noticeForm);
      toast.success('Notice published successfully!');
      setShowAddNoticeModal(false);
      setNoticeForm({
        title: '',
        category: 'General',
        content: '',
        targetAudience: 'All',
        priority: 'Medium',
        isPinned: false,
        attachments: [],
        visibleDays: 0
      });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to publish notice');
    } finally {
      setCreatingNotice(false);
    }
  };

  const handleNoticeFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      setUploadingNoticeFile(true);
      const res = await apiClient.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setNoticeForm(prev => ({
        ...prev,
        attachments: [res.data.url]
      }));
      toast.success('Document uploaded successfully!');
    } catch (err) {
      console.error('File upload failed', err);
      toast.error('File upload failed. Please try again.');
    } finally {
      setUploadingNoticeFile(false);
    }
  };

  const handleDeleteNotice = async (id) => {
    if (!window.confirm('Are you sure you want to delete this notice?')) return;
    try {
      await apiClient.delete(`/notices/${id}`);
      toast.success('Notice deleted successfully!');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete notice');
    }
  };

  const handleSubjectSubmit = async (e) => {
    e.preventDefault();
    if (!subjectForm.standards || subjectForm.standards.length === 0) {
      toast.error('Please assign this subject to at least one standard!');
      return;
    }
    try {
      setCreatingSubject(true);
      const payload = {
        name: subjectForm.name,
        code: subjectForm.code,
        maxMarks: subjectForm.maxMarks,
        minMarks: subjectForm.minMarks,
        standard: subjectForm.standards.join(','),
        // The yearly total is optional. A blank one is sent as null, not 0: Number('') is 0, which
        // would have asked the timetable for zero lectures a week instead of letting it fall back.
        lecturesPerStandard: subjectForm.standards.map(std => {
          const matched = subjectForm.lecturesPerStandard?.find(l => l.standard === std);
          const total = matched && matched.totalPortionLectures !== '' && matched.totalPortionLectures != null
            ? Number(matched.totalPortionLectures) : null;
          return {
            standard: std,
            weeklyLectures: total ? Math.max(1, Math.ceil(total / 30)) : 2,
            lectureDuration: matched && matched.lectureDuration ? String(matched.lectureDuration) : '60',
            totalPortionLectures: total,
            weightage: matched && matched.weightage ? Number(matched.weightage) : 1
          };
        })
      };
      if (editingSubjectId) {
        await apiClient.put(`/subjects/${editingSubjectId}`, payload);
        toast.success('Subject updated successfully!');
      } else {
        await apiClient.post('/subjects', payload);
        toast.success('Subject created successfully!');
      }
      setShowAddSubjectModal(false);
      setEditingSubjectId(null);
      setSubjectForm({ name: '', code: '', maxMarks: 100, minMarks: 35, standards: [], lecturesPerStandard: [] });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save subject');
    } finally {
      setCreatingSubject(false);
    }
  };

  const handleDeleteSubject = async (id) => {
    try {
      await apiClient.delete(`/subjects/${id}`);
      toast.success('Subject deleted successfully!');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete subject');
    }
  };

  const handleEditSubject = (sub) => {
    setEditingSubjectId(sub._id);
    setSubjectForm({
      name: sub.name,
      code: sub.code,
      maxMarks: sub.maxMarks || 100,
      minMarks: sub.minMarks || 35,
      standards: sub.standard ? sub.standard.split(',') : [],
      lecturesPerStandard: sub.lecturesPerStandard || []
    });
    setShowAddSubjectModal(true);
  };

  const handleExamSubmit = async (e) => {
    e.preventDefault();
    if (!examForm.standards || examForm.standards.length === 0) {
      toast.error('Please select at least one standard!');
      return;
    }
    try {
      setCreatingExam(true);
      if (editingExamId) {
        await apiClient.put(`/marks/exams/${editingExamId}`, {
          name: examForm.name,
          date: examForm.date || new Date().toISOString().split('T')[0],
          totalMarks: Number(examForm.maxMarks),
          passingMarks: Number(examForm.passingMarks)
        });
        toast.success('Exam updated successfully!');
      } else {
        const targetClasses = classes.filter(c => examForm.standards.includes(c.standard));
        if (targetClasses.length === 0) {
          const missing = examForm.standards.join(', ');
          toast.error(`No classes configured for: ${missing}. Please set up these classes first in Class Setup.`);
          return;
        }
        const coveredStds = new Set(targetClasses.map(c => c.standard));
        const skipped = examForm.standards.filter(s => !coveredStds.has(s));
        if (skipped.length > 0) {
          toast(`Note: No classes found for ${skipped.join(', ')} — skipped.`, { icon: '⚠️' });
        }
        for (const cls of targetClasses) {
          await apiClient.post('/marks/exams', {
            name: examForm.name,
            classId: cls._id,
            date: examForm.date || new Date().toISOString().split('T')[0],
            totalMarks: Number(examForm.maxMarks),
            passingMarks: Number(examForm.passingMarks)
          });
        }
        toast.success(`Exam created successfully for ${targetClasses.length} division(s)!`);
      }
      setShowAddExamModal(false);
      setEditingExamId(null);
      setExamForm({
        name: '',
        standards: [],
        subjectId: '',
        date: '',
        maxMarks: 100,
        passingMarks: 35
      });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit exam details');
    } finally {
      setCreatingExam(false);
    }
  };

  const handleDeleteExam = async (id, silent = false) => {
    try {
      // Optimistically remove from local state immediately so UI updates instantly
      setExams(prev => prev.filter(ex => ex._id !== id));
      await apiClient.delete(`/marks/exams/${id}`);
      if (!silent) {
        toast.success('Exam deleted successfully!');
      }
      // Sync with server to ensure consistency
      fetchData();
    } catch (err) {
      if (!silent) {
        toast.error(err.response?.data?.message || 'Failed to delete exam');
      }
      // Revert on failure
      fetchData();
    }
  };

  const handleFeeSubmit = async (e) => {
    e.preventDefault();
    if (!feeForm.standard) {
      toast.error("Please select a standard!");
      return;
    }
    if (!feeForm.totalAmount || Number(feeForm.totalAmount) <= 0) {
      toast.error("Please enter a valid total fee amount!");
      return;
    }
    try {
      setCreatingFee(true);
      await apiClient.post('/fees/structures', {
        standard: feeForm.standard,
        totalAmount: Number(feeForm.totalAmount),
        totalMonths: Number(feeForm.totalMonths),
        totalInstallments: Number(feeForm.totalInstallments || 4),
        academicYear: feeForm.academicYear
      });
      toast.success(editingFeeId ? 'Fee structure updated!' : 'Fee structure configured!');
      setShowSetFeeModal(false);
      setEditingFeeId(null);
      setFeeForm({ standard: '', totalAmount: '', totalMonths: 12, totalInstallments: 4, academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}` });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to configure fee');
    } finally {
      setCreatingFee(false);
    }
  };

  const handleDeleteFeeStructure = async (standard) => {
    try {
      await apiClient.delete(`/fees/structures/${standard}`);
      toast.success("Fee structure deleted successfully!");
      if (selectedFeeStd === standard) {
        setSelectedFeeStd(null);
      }
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete fee structure');
    }
  };

  const handleToggleQuarterFee = async (feeId, quarter) => {
    try {
      const res = await apiClient.put(`/fees/students/${feeId}/toggle`, { quarter });
      toast.success('Payment status updated!');
      setStudentFees(prev => prev.map(f => f._id === feeId ? res.data.fee : f));
      setAllStudentFees(prev => prev.map(f => f._id === feeId ? res.data.fee : f));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update payment status');
    }
  };

  const handleEditExam = (ex) => {
    setEditingExamId(ex._id);
    setExamForm({
      name: ex.name,
      standards: ex.classId?.standard ? [ex.classId.standard] : [],
      subjectId: ex.subjectId?._id || '',
      date: ex.date ? new Date(ex.date).toISOString().split('T')[0] : '',
      maxMarks: ex.totalMarks || 100,
      passingMarks: ex.passingMarks || 35
    });
    setShowAddExamModal(true);
  };

  const filteredTeachers = teachers.filter(t => {
    const matchesSearch = 
      t.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.employeeId?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.department?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesClass = !selectedClassFilter || 
      (t.classTeacherOf && (t.classTeacherOf._id === selectedClassFilter || t.classTeacherOf === selectedClassFilter)) || 
      (t.classIds && t.classIds.some(c => c._id === selectedClassFilter));

    const matchesSubject = !selectedSubjectFilter || 
      (t.subjectIds && t.subjectIds.some(s => s._id === selectedSubjectFilter));

    return matchesSearch && matchesClass && matchesSubject;
  });

  const filteredStudents = students.filter(s => {
    const matchesSearch = s.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.rollNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.registrationNumber?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesClass = !selectedClassId || (s.classId?._id === selectedClassId || s.classId === selectedClassId);
    
    return matchesSearch && matchesClass;
  });

  const sortedStudents = [...filteredStudents].sort((a, b) => {
    const aLast = (a.lastName || a.name || '').trim().toLowerCase();
    const bLast = (b.lastName || b.name || '').trim().toLowerCase();
    if (aLast !== bLast) return aLast.localeCompare(bLast);
    
    const aFirst = (a.firstName || '').trim().toLowerCase();
    const bFirst = (b.firstName || '').trim().toLowerCase();
    return aFirst.localeCompare(bFirst);
  });

  const handleNavSelect = (id) => {
    setActiveTab(id);
    setSearchQuery('');
    setSelectedExamName(null);
    setSelectedExamKeys([]);
    setSelectedManageClassStd(null);
    setSelectedFeeStd(null);
    setIsSidebarOpen(false);
  };

  // A handful of menu names follow the kind of place. The rest read the same everywhere.
  const NAV_WORDS = {
    students: (i) => i.word('learners'),
    classes: (i) => i.word('groups'),
  };

  // Every tab belongs to one plain-language group. Feature flags hide the tabs the school's plan does not include.
  const navNeeds = { attendance: 'attendance', staffAttendance: 'attendance', parents: 'parentPortal', exams: 'marks', notices: 'notices', grievances: 'complaints', fees: 'fees', feesCenter: 'fees', timetable: 'timetable' };
  const pendingGrievances = grievances.filter(g => g.status === 'Pending').length;
  const navGroups = [
    { id: 'home', label: 'Overview', icon: BarChart3, items: [{ id: 'overview', label: 'Overview', icon: BarChart3 }, { id: 'guide', label: 'How it works', icon: Compass }] },
    { id: 'users', label: 'User Management', icon: Users, hint: 'Students, teachers, parents and staff', items: [
      { id: 'students', label: 'Students', icon: GraduationCap },
      { id: 'teachers', label: 'Teachers', icon: Users },
      { id: 'parents', label: 'Parents & Guardians', icon: Users },
      { id: 'staff', label: 'Staff & payroll', icon: Users },
    ] },
    { id: 'admissions', label: 'Admissions & Records', icon: GraduationCap, hint: 'New students, records and importing data', items: [
      { id: 'admissions', label: 'Admissions', icon: GraduationCap },
      { id: 'registrar', label: 'Registrar', icon: GraduationCap },
      { id: 'dataCentre', label: 'Import from Excel', icon: FileSpreadsheet },
      { id: 'migration', label: 'Import & new year', icon: Upload },
    ] },
    { id: 'academics', label: 'Academics', icon: BookOpen, hint: 'Classes, subjects, timetable and exams', items: [
      { id: 'classes', label: 'Classes', icon: GraduationCap },
      { id: 'subjects', label: 'Subjects', icon: BookOpen },
      { id: 'teacherAssignments', label: 'Teacher assignments', icon: BookOpenCheck },
      { id: 'timetable', label: 'Timetable', icon: Calendar },
      { id: 'timetablePlan', label: 'Timetable planning', icon: Calendar },
      { id: 'exams', label: 'Exams', icon: ClipboardList },
      { id: 'termPapers', label: 'Term papers', icon: Sparkles },
      { id: 'books', label: 'Books and chapters', icon: BookOpen },
      { id: 'bookShelf', label: 'Book library', icon: Library },
      { id: 'inclusion', label: 'Support for special needs', icon: Accessibility },
      { id: 'assessments', label: 'Quizzes & exams', icon: ClipboardList },
      { id: 'omr', label: 'Paper exams (OMR)', icon: ScanLine },
      { id: 'training', label: 'Training', icon: BookOpenCheck },
    ] },
    { id: 'attendanceSafety', label: 'Attendance & Safety', icon: CheckCircle, hint: 'Daily attendance, gate, nursery and student care', items: [
      { id: 'attendance', label: 'Student attendance', icon: CheckCircle },
      { id: 'staffAttendance', label: 'Teacher & staff attendance', icon: Users },
      { id: 'attendanceDesk', label: 'Attendance desk', icon: CheckCircle },
      { id: 'safetyDesk', label: 'Gate & safety', icon: Shield },
      { id: 'earlyYears', label: 'Nursery', icon: Users },
      { id: 'careDesk', label: 'Student care', icon: HeartPulse },
    ] },
    { id: 'money', label: 'Fees & Finance', icon: Wallet, hint: 'Fees, payments, accounts and purchasing', items: [
      { id: 'finance', label: 'Fee collection', icon: Wallet },
      { id: 'fees', label: 'Fee setup', icon: DollarSign },
      { id: 'feesCenter', label: 'Payments & Other Fees', icon: Wallet, badge: pendingProofs },
      { id: 'accounts', label: 'School accounts', icon: Landmark },
      { id: 'purchasing', label: 'Purchasing & assets', icon: ShoppingCart },
    ] },
    { id: 'comms', label: 'Communication', icon: Mail, hint: 'Notices, messages, complaints and documents', items: [
      { id: 'notices', label: 'Notices', icon: Bell },
      { id: 'familyDesk', label: 'Family messages', icon: Mail },
      { id: 'grievances', label: 'Grievances', icon: Shield, badge: pendingGrievances },
      { id: 'assistant', label: 'Writing assistant', icon: Sparkles },
      { id: 'studio', label: 'Documents studio', icon: FileText },
    ] },
    { id: 'campus', label: 'Campus Services', icon: Library, items: [
      { id: 'library', label: 'Library & store', icon: Library },
      { id: 'transport', label: 'Transport', icon: BusFront },
    ] },
    { id: 'organisation', label: 'Branches & Reports', icon: Building2, hint: 'Several campuses, measures, alumni and quality', items: [
      { id: 'branches', label: 'Branches', icon: Building2 },
      { id: 'group', label: 'Campus group', icon: Network },
      { id: 'analytics', label: 'Measures', icon: BarChart3 },
      { id: 'advancement', label: 'Alumni, giving & quality', icon: HeartHandshake },
    ] },
    { id: 'settings', label: 'Settings', icon: Settings, hint: 'School setup, look, permissions and connections', items: [
      { id: 'setup', label: 'School Setup', icon: Settings },
      { id: 'brand', label: 'Brand & theme', icon: Palette },
      { id: 'access', label: 'Access & permissions', icon: Shield },
      { id: 'securityDevices', label: 'Security devices', icon: SecurityIcon },
      { id: 'pendingChanges', label: 'Changes to approve', icon: Inbox },
      { id: 'integrations', label: 'Connections', icon: Plug },
      { id: 'syncDesk', label: 'Offline sync', icon: WifiOff },
      { id: 'saasSupport', label: 'Help & invoices', icon: LifeBuoy },
    ] },
  ]
    .map((g) => ({
      ...g,
      items: g.items
        .filter((i) => (navNeeds[i.id] ? has(navNeeds[i.id]) : true))
        .filter((i) => !inst.hidden(i.id))
        .map((i) => (NAV_WORDS[i.id] ? { ...i, label: NAV_WORDS[i.id](inst) } : i)),
    }))
    .filter((g) => g.items.length);

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-[#1b2837] flex overflow-hidden">
      <Toaster position="top-right" />
      {docsFor && <PersonDocuments kind={docsFor.kind} id={docsFor.id} name={docsFor.name} onClose={() => setDocsFor(null)} />}
      
      {/* Collapsible Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#ffffff] border-r border-[#e3e7e7] transform transition-transform duration-300 ease-in-out p-5 flex flex-col justify-between shadow-2xl md:relative md:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:-ml-64'} shrink-0`}>
        <div className="space-y-6 flex-1 overflow-y-auto pr-1">
          {/* Sidebar Header */}
          <div className="flex items-center justify-between border-b border-[#e3e7e7]/30 pb-4">
            <div>
              <h2 className="font-black text-[#2a5cac] tracking-wide text-lg">SCHOOL PORTAL</h2>
              <p className="text-[10px] text-[#5b6b7b] font-bold uppercase">Admin Console</p>
            </div>
            <button
              onClick={() => setIsSidebarOpen(false)}
              aria-label="Close menu"
              className="md:hidden rounded-full p-1.5 hover:bg-[#2a5cac]/10 text-[#2a5cac]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Sidebar Navigation Options */}
          <div className="space-y-4">
            <SidebarNav groups={navGroups} activeTab={activeTab} onSelect={handleNavSelect} />

            <div>
              <p className="text-[10px] text-[#5b6b7b] font-bold uppercase tracking-wider mb-2 px-2">Quick Creation</p>
              <div className="space-y-1.5">
                <button 
                  onClick={handleOpenAddTeacher} 
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#2a5cac]/10 hover:bg-[#2a5cac]/20 text-[#2a5cac] transition"
                >
                  <Plus className="h-4 w-4" /> Add Teacher
                </button>
                <button 
                  onClick={handleOpenAddStudent} 
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#2a5cac]/10 hover:bg-[#2a5cac]/20 text-[#2a5cac] transition"
                >
                  <Plus className="h-4 w-4" /> Add Student
                </button>
                <button 
                  onClick={() => setShowAddExamModal(true)} 
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#2a5cac]/10 hover:bg-[#2a5cac]/20 text-[#2a5cac] transition"
                >
                  <Plus className="h-4 w-4" /> Add Exam
                </button>
                <button 
                  onClick={handleOpenClassSetupModal} 
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#2a5cac]/10 hover:bg-[#2a5cac]/20 text-[#2a5cac] transition"
                >
                  <Settings className="h-4 w-4" /> Class Setup
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sidebar Overlay (Mobile) */}
      {isSidebarOpen && (
        <div 
          onClick={() => setIsSidebarOpen(false)} 
          className="fixed inset-0 z-45 bg-black/35 md:hidden"
        />
      )}

      {/* Main Content Area */}
      <div ref={mainRef} className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8 max-h-screen flex flex-col">
        <div className="max-w-7xl mx-auto space-y-6 w-full flex-1">
          {/* Top Header Row with Hamburger Trigger */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="rounded-xl border border-[#e3e7e7] bg-white p-2.5 text-[#2a5cac] hover:bg-[#2a5cac]/10 transition shadow-sm animate-pulse"
              title="Toggle Sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex-1 rounded-2xl bg-paper p-3.5 text-[#1b2837] shadow-sm flex justify-between items-center flex-wrap gap-4">
              <h1 className="text-sm md:text-base font-black tracking-tight uppercase"><span>WELCOME ADMIN of</span> "<span>{schoolName || 'Your School'}</span>"</h1>
            </div>
          </div>

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#2a5cac] border-t-transparent"></div>
          </div>
        ) : (
          <>
            {/* PARENTS TAB */}
            {activeTab === 'parents' && <ParentsManager />}
            {activeTab === 'access' && <AccessPermissions />}
            {activeTab === 'admissions' && <Admissions />}
            {activeTab === 'finance' && <Finance />}
            {activeTab === 'staff' && <Staff />}
            {activeTab === 'staffAttendance' && <Staff open="attendance" />}
            {activeTab === 'attendanceDesk' && <AttendanceDesk role="admin" />}
            {activeTab === 'safetyDesk' && <SafetyDesk role="admin" />}
            {activeTab === 'earlyYears' && <EarlyDesk isAdmin />}
            {activeTab === 'familyDesk' && <StaffFamilyDesk isAdmin />}
            {activeTab === 'careDesk' && <StaffCare isAdmin />}
            {activeTab === 'brand' && <ThemeStudio />}
            {activeTab === 'saasSupport' && <HelpDesk />}
            {activeTab === 'guide' && <GuideCenter role="admin" />}
            {activeTab === 'termPapers' && <TermPapers />}
            {activeTab === 'books' && <Books />}
            {activeTab === 'pendingChanges' && <PendingChanges />}
            {activeTab === 'bookShelf' && <BookShelf />}
            {activeTab === 'inclusion' && <Inclusion role="admin" />}
            {activeTab === 'branches' && <Campuses />}
            {activeTab === 'dataCentre' && <DataCentre />}
            {activeTab === 'migration' && <Migration />}
            {activeTab === 'registrar' && <RegistrarAdmin />}
            {activeTab === 'training' && <TrainingAdmin />}
            {activeTab === 'library' && <LibraryAdmin />}
            {activeTab === 'purchasing' && <ProcureAdmin />}
            {activeTab === 'transport' && <TransportAdmin />}
            {activeTab === 'accounts' && <AccountsAdmin />}
            {activeTab === 'analytics' && <AnalyticsHub />}
            {activeTab === 'group' && <GroupHub />}
            {activeTab === 'integrations' && <IntegrationsHub />}
            {activeTab === 'assistant' && <AssistantHub admin />}
            {activeTab === 'advancement' && <AdvancementHub />}
            {activeTab === 'securityDevices' && <SecurityHub />}
            {activeTab === 'timetablePlan' && <TimetablePlanning />}
            {activeTab === 'syncDesk' && <SyncDesk />}
            {activeTab === 'studio' && <DocStudio />}
            {activeTab === 'assessments' && <AssessDesk isAdmin />}
            {activeTab === 'omr' && <OmrDesk isAdmin />}
            {activeTab === 'attendance' && <AdminAttendance teachers={teachers} onChanged={() => { try { fetchData && fetchData(); } catch (e) { /* ignore */ } }} />}

            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && (
              <div className="grid gap-6">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  {[
                    { icon: Users, title: 'Total Students', value: students.length, tone: 'bg-sky-500/10 text-sky-700' },
                    { icon: GraduationCap, title: 'Total Teachers', value: teachers.length, tone: 'bg-emerald-500/10 text-emerald-700' },
                    {
                      icon: BookOpen,
                      title: 'Total Standards & Divisions',
                      value: (() => {
                        const totalStds = classes ? [...new Set(classes.map(c => c.standard))].length : 0;
                        const totalDivs = classes ? classes.length : 0;
                        return `${totalStds} Stds / ${totalDivs} Divs`;
                      })(),
                      tone: 'bg-amber-500/10 text-amber-700'
                    },
                    { icon: Bell, title: 'Notices Published', value: noticesCount, tone: 'bg-rose-500/10 text-rose-700' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-5 shadow-sm">
                        <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${item.tone}`}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <p className="mt-4 text-sm font-medium text-[#5b6b7b]">{item.title}</p>
                        <p className={`mt-1 font-black text-[#1b2837] truncate ${typeof item.value === 'string' && item.value.length > 10 ? 'text-xl sm:text-2xl' : 'text-3xl'}`}>
                          {item.value}
                        </p>
                      </div>
                    );
                  })}
                </div>


                <MonthlyCollection />

                {/* FEE COLLECTION CIRCULAR WIDGET */}
                {(() => {
                  // totalExpected = sum of all fee structure annual amounts configured
                  let totalExpected = 0;
                  let totalCollected = 0;

                  for (const struct of feeStructures) {
                    const qAmt = Math.round(struct.totalAmount / 4);
                    // Collected is summed over every student in this standard, so expected must be too:
                    // the configured annual amount is per student.
                    const stdFees = allStudentFees.filter(f => f.classId?.standard === struct.standard);
                    totalExpected += struct.totalAmount * stdFees.length;
                    const collected = stdFees.reduce((acc, f) => {
                      const paid = ['q1Status','q2Status','q3Status','q4Status'].filter(k => f[k] === 'Paid').length;
                      return acc + paid * qAmt;
                    }, 0);
                    totalCollected += collected;
                  }

                  const totalPending = Math.max(0, totalExpected - totalCollected);
                  const pct = totalExpected > 0 ? Math.min(100, Math.round((totalCollected / totalExpected) * 100)) : 0;
                  const radius = 54;
                  const circumference = 2 * Math.PI * radius;
                  const offset = circumference - (pct / 100) * circumference;

                  if (feeStructures.length === 0) return null;

                  return (
                    <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm">
                      <h2 className="text-xl font-bold text-[#1b2837] mb-1">Fee Collection</h2>
                      <p className="text-sm text-[#5b6b7b] mb-5">Overall collection progress across all standards.</p>
                      <div className="flex flex-col sm:flex-row items-center gap-8">
                        {/* Circular SVG */}
                        <div className="relative shrink-0">
                          <svg width="140" height="140" className="-rotate-90">
                            {/* Background track */}
                            <circle cx="70" cy="70" r={radius} fill="none" stroke="#e3e7e7" strokeWidth="12" />
                            {/* Progress arc */}
                            <circle
                              cx="70" cy="70" r={radius}
                              fill="none"
                              stroke="#2a5cac"
                              strokeWidth="12"
                              strokeLinecap="round"
                              strokeDasharray={circumference}
                              strokeDashoffset={offset}
                              style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                            />
                          </svg>
                          {/* Centre text */}
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-3xl font-black text-[#2a5cac]">{pct}%</span>
                            <span className="text-[10px] text-[#5b6b7b] font-bold uppercase">Collected</span>
                          </div>
                        </div>

                        {/* Stats */}
                        <div className="flex-1 space-y-3 w-full">
                          <div className="flex justify-between items-center p-3 bg-white border border-[#e3e7e7]/50 rounded-xl">
                            <div className="flex items-center gap-2">
                              <span className="h-3 w-3 rounded-full bg-[#2a5cac] inline-block"></span>
                              <span className="text-xs font-bold text-[#3b4a5c]">Collected</span>
                            </div>
                            <span className="font-extrabold text-[#1b2837] text-sm">Rs {totalCollected.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between items-center p-3 bg-white border border-[#e3e7e7]/50 rounded-xl">
                            <div className="flex items-center gap-2">
                              <span className="h-3 w-3 rounded-full bg-rose-400 inline-block"></span>
                              <span className="text-xs font-bold text-[#3b4a5c]">Pending</span>
                            </div>
                            <span className="font-extrabold text-rose-600 text-sm">Rs {totalPending.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between items-center p-3 bg-[#2a5cac]/5 border border-[#e3e7e7]/50 rounded-xl">
                            <div className="flex items-center gap-2">
                              <span className="h-3 w-3 rounded-full bg-[#e3e7e7] inline-block"></span>
                              <span className="text-xs font-bold text-[#3b4a5c]">Total</span>
                            </div>
                            <span className="font-extrabold text-[#1b2837] text-sm">
                              Rs {totalCollected.toLocaleString()} / Rs {totalExpected.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm space-y-4">
                    <h2 className="text-xl font-bold text-[#1b2837]">Upcoming Exams</h2>
                    <p className="text-sm text-[#5b6b7b]">Assessments grouped by exam name and date across all standards.</p>
                    
                    <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                      {(() => {
                        const upcoming = exams
                          .filter(ex => ex.classId?.standard && new Date(ex.date) >= new Date(new Date().setHours(0,0,0,0)))
                          .sort((a, b) => new Date(a.date) - new Date(b.date));

                        if (upcoming.length === 0) {
                          return <p className="text-xs text-[#5b6b7b] italic">No upcoming exams scheduled.</p>;
                        }

                        // Group exams by name + date
                        const grouped = {};
                        for (const ex of upcoming) {
                          const key = `${ex.name}__${ex.date}`;
                          if (!grouped[key]) {
                            grouped[key] = { name: ex.name, date: ex.date, standards: [] };
                          }
                          const std = ex.classId?.standard;
                          if (std && !grouped[key].standards.includes(std)) {
                            grouped[key].standards.push(std);
                          }
                        }

                        // Sort each group's standards in the correct school order
                        const sortedGroups = Object.values(grouped).map(group => ({
                          ...group,
                          standards: [...group.standards].sort(sortStandards)
                        }));

                        return sortedGroups.map((group, idx) => (
                          <div key={idx} className="flex justify-between items-start p-3 bg-white border border-[#e3e7e7]/60 rounded-xl shadow-xs gap-3">
                            <div>
                              <p className="font-bold text-[#1b2837]">{group.name}</p>
                              <p className="text-[10px] text-[#5b6b7b] mt-1">
                                Std: {group.standards.length > 0
                                  ? group.standards.map(s => s.match(/^\d+$/) ? s : s).join(', ')
                                  : 'N/A'}
                              </p>
                            </div>
                            <span className="bg-emerald-500/10 text-emerald-700 text-xs font-bold px-2 py-1 rounded-md whitespace-nowrap shrink-0">
                              {new Date(group.date).toLocaleDateString()}
                            </span>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                </div>
            )}

            {/* TEACHERS TAB */}
            {activeTab === 'teachers' && (
              <div className="space-y-6">
                {/* Header row */}
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-2xl font-black text-[#1b2837]">👩‍🏫 Teachers by Standard</h2>
                    <p className="text-xs text-[#5b6b7b] mt-1">Subjects assigned per standard, with teachers linked to each subject.</p>
                  </div>
                  <button
                    onClick={() => { setShowAddTeacherModal(true); resetTeacherForm(); }}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2a5cac] text-white text-xs font-bold hover:bg-[#234c91] transition shadow-sm"
                  >
                    <Plus className="h-4 w-4" /> Add Teacher
                  </button>
                  <ImportPanel module="teachers" title="Teachers" onDone={() => fetchData()} />
                </div>

                <div className="relative max-w-md">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5b6b7b]" />
                  <input
                    type="search"
                    aria-label="Search teachers"
                    placeholder="Search by name, email, phone, employee ID or department"
                    value={teacherSearch}
                    onChange={(e) => setTeacherSearch(e.target.value)}
                    className="w-full rounded-xl border border-[#e3e7e7] bg-[#ffffff] ps-9 pe-3 py-2.5 text-sm outline-none focus:border-[#2a5cac]"
                  />
                </div>

                {(() => {
                  // Which standard a teacher belongs to, read from the fields the Teacher model
                  // actually has. An earlier version of this screen filtered on `assignedSubjects`
                  // and `assignedClasses`, which exist on no record, so every teacher was invisible.
                  const idOf = (v) => String(v?._id || v || '');
                  const subjectsOfTeacher = (t) => [
                    ...(t.subjectIds || []).map(idOf),
                    ...(t.assignedSubjectStandards || []).map(a => idOf(a.subjectId)),
                    ...(t.subjectClassAssignments || []).map(a => idOf(a.subjectId)),
                  ];
                  const classesOfTeacher = (t) => [
                    ...(t.classIds || []).map(idOf),
                    ...(t.subjectClassAssignments || []).map(a => idOf(a.classId)),
                    ...(t.classTeacherOf ? [idOf(t.classTeacherOf)] : []),
                  ];
                  // Standards named directly on a per-subject assignment, with no class behind them.
                  const standardsOfTeacher = (t) => (t.assignedSubjectStandards || []).flatMap(a => a.standards || []);
                  const classIdsOfStd = (std) => classes.filter(c => c.standard === std).map(c => c._id).map(idOf);
                  const subjectIdsOfStd = (std) => subjects
                    .filter(s => s.standard && s.standard.split(',').map(x => x.trim()).includes(std))
                    .map(s => s._id).map(idOf);
                  // A teacher is in this standard through a subject of it, a class of it, or a named standard.
                  const inStandard = (t, std) => {
                    const subIds = subjectIdsOfStd(std); const clsIds = classIdsOfStd(std);
                    return subjectsOfTeacher(t).some(id => subIds.includes(id))
                      || classesOfTeacher(t).some(id => clsIds.includes(id))
                      || standardsOfTeacher(t).includes(std);
                  };
                  // A teacher teaches this subject in this standard. A subject-and-class pairing is
                  // the precise answer; a bare subject or a named standard counts when no pairing exists.
                  const teachesSubject = (t, sub, std) => {
                    const sId = idOf(sub._id); const clsIds = classIdsOfStd(std);
                    if ((t.subjectClassAssignments || []).some(a => idOf(a.subjectId) === sId && clsIds.includes(idOf(a.classId)))) return true;
                    if ((t.assignedSubjectStandards || []).some(a => idOf(a.subjectId) === sId && (a.standards || []).includes(std))) return true;
                    return (t.subjectIds || []).map(idOf).includes(sId)
                      && (classesOfTeacher(t).some(id => clsIds.includes(id)) || !classesOfTeacher(t).length);
                  };

                  // One filtered list, used by every section below, so a search narrows the whole
                  // screen — the standards, their subjects and the unassigned — rather than one part.
                  const q = teacherSearch.trim().toLowerCase();
                  const shown = !q ? teachers : teachers.filter((t) => [t.name, t.email, t.phone, t.employeeId, t.department]
                    .some((f) => String(f || '').toLowerCase().includes(q)));

                  // All unique standards that have at least a class or a subject
                  const allStds = [...new Set([
                    ...classes.map(c => c.standard),
                    ...subjects.flatMap(s => s.standard ? s.standard.split(',').map(x => x.trim()) : [])
                  ])].sort(sortStandards);

                  if (allStds.length === 0) {
                    return (
                      <div className="text-center py-20 text-[#5b6b7b]">
                        <Users className="h-14 w-14 mx-auto mb-4 opacity-25" />
                        <p className="font-bold text-base">No standards or subjects configured yet.</p>
                      </div>
                    );
                  }

                  // A teacher who matches no standard at all would otherwise appear nowhere on this
                  // screen, which is how a newly added teacher came to look as though they had not saved.
                  const homeless = shown.filter(t => !allStds.some(std => inStandard(t, std)));

                  if (q && shown.length === 0) {
                    return (
                      <div className="text-center py-16 text-[#5b6b7b]">
                        <Users className="h-12 w-12 mx-auto mb-3 opacity-25" />
                        <p className="font-bold text-base">No teacher matches “{teacherSearch.trim()}”.</p>
                        <button type="button" onClick={() => setTeacherSearch('')} className="mt-3 text-xs font-bold text-[#2a5cac] hover:underline">Clear the search</button>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-6">
                      {homeless.length > 0 && (
                        <div className="rounded-3xl border border-amber-300 bg-amber-50/60 p-5 space-y-3">
                          <div>
                            <p className="text-sm font-black text-[#1b2837]">Not yet assigned to any standard</p>
                            <p className="text-[11px] text-[#5b6b7b] mt-0.5">
                              {homeless.length} teacher{homeless.length !== 1 ? 's' : ''} with no class and no subject yet.
                              Edit one to give them a class or a subject and they will move into that standard below.
                            </p>
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {homeless.map(teacher => (
                              <div key={teacher._id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-amber-200 bg-white">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="h-8 w-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 font-black text-xs shrink-0">
                                    {teacher.name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-bold text-[#1b2837] text-xs leading-tight truncate">{teacher.name}</p>
                                    <p className="text-[10px] text-[#5b6b7b] truncate">{teacher.email}</p>
                                  </div>
                                </div>
                                <div className="flex gap-1 shrink-0">
                                  <button onClick={() => handleOpenEditTeacher(teacher)} className="p-1.5 text-[#2a5cac] hover:bg-[#2a5cac]/10 rounded-lg transition" title="Edit Teacher"><Edit className="h-3.5 w-3.5" /></button>
                                  <button type="button" onClick={() => setDocsFor({ kind: 'teacher', id: teacher._id, name: teacher.name })} className="p-1.5 text-[#2a5cac] hover:bg-[#2a5cac]/10 rounded-lg transition" title="Badge, certificates and letters"><FileText className="h-3.5 w-3.5" /></button>
                                  <button onClick={() => handleDeleteTeacher(teacher._id)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition" title="Delete Teacher"><Trash2 className="h-3.5 w-3.5" /></button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {allStds.map(std => {
                        // Subjects assigned to this standard
                        const stdSubjects = subjects.filter(s =>
                          s.standard && s.standard.split(',').map(x => x.trim()).includes(std)
                        );

                        return (() => {
                          const isOpen = expandedStds.has(std) || (!!q && shown.some(t => inStandard(t, std)));
                          const toggleStd = () => setExpandedStds(prev => {
                            const next = new Set(prev);
                            next.has(std) ? next.delete(std) : next.add(std);
                            return next;
                          });

                          // Count total teachers assigned across all subjects in this standard
                          // Everyone who belongs to this standard, by subject, by class or by named
                          // standard — not subject assignments alone, or a class teacher reads as zero.
                          const totalTeachers = new Set(
                            shown.filter(t => inStandard(t, std)).map(t => t._id)
                          ).size;

                          // A search should show its results, not leave them folded away behind a
                          // header. While one is typed, a standard with a match opens itself and a
                          // standard with none is left out.
                          if (q && totalTeachers === 0) return null;

                          return (
                            <div key={std} className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] shadow-sm overflow-hidden">
                              {/* Clickable Standard Header */}
                              <button
                                type="button"
                                onClick={toggleStd}
                                className="w-full flex items-center gap-4 px-6 py-5 hover:bg-[#2a5cac]/5 transition text-left"
                              >
                                {/* Badge */}
                                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2a5cac] text-white font-black text-base shrink-0">
                                  {std.match(/^\d+$/) ? std : std.charAt(0).toUpperCase()}
                                </div>

                                {/* Title + subtitle */}
                                <div className="flex-1 min-w-0">
                                  <h3 className="text-base font-black text-[#1b2837]">
                                    {std.match(/^\d+$/) ? `Standard ${std}` : std}
                                  </h3>
                                  <div className="flex gap-3 mt-0.5 flex-wrap">
                                    <span className="text-[10px] font-bold text-[#5b6b7b]">
                                      📚 {stdSubjects.length} subject{stdSubjects.length !== 1 ? 's' : ''}
                                    </span>
                                    <span className="text-[10px] font-bold text-[#5b6b7b]">
                                      👩‍🏫 {totalTeachers} teacher{totalTeachers !== 1 ? 's' : ''}
                                    </span>
                                  </div>
                                </div>

                                {/* Chevron */}
                                <svg
                                  className={`h-5 w-5 text-[#5b6b7b] shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                </svg>
                              </button>

                              {/* Expandable body */}
                              {isOpen && (
                                <div className="border-t border-[#e3e7e7] p-5 space-y-4 bg-white/50">
                                  {stdSubjects.length === 0 ? (
                                    <p className="text-xs text-[#5b6b7b] italic text-center py-4">No subjects assigned to this standard yet.</p>
                                  ) : (
                                    stdSubjects.map(sub => {
                                      const subTeachers = shown.filter(t => teachesSubject(t, sub, std));
                                      return (
                                        <div key={sub._id} className="rounded-2xl border border-[#e3e7e7]/70 bg-white p-4 space-y-3">
                                          {/* Subject row */}
                                          <div className="flex items-center gap-2">
                                            <BookOpen className="h-4 w-4 text-[#2a5cac] shrink-0" />
                                            <span className="font-black text-[#1b2837] text-sm">{sub.name}</span>
                                            {sub.code && (
                                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2a5cac]/10 text-[#2a5cac]">{sub.code}</span>
                                            )}
                                            <span className="ml-auto text-[10px] text-[#5b6b7b]">{subTeachers.length} teacher{subTeachers.length !== 1 ? 's' : ''}</span>
                                          </div>
                                          {/* Teachers */}
                                          {subTeachers.length === 0 ? (
                                            <p className="text-[10px] text-[#5b6b7b] italic pl-6">No teacher assigned to this subject yet.</p>
                                          ) : (
                                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 pl-2">
                                              {subTeachers.map(teacher => (
                                                <div key={teacher._id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#e3e7e7]/50 bg-[#ffffff] hover:border-[#2a5cac]/40 transition">
                                                  <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="h-8 w-8 rounded-xl bg-[#2a5cac]/15 flex items-center justify-center text-[#2a5cac] font-black text-xs shrink-0">
                                                      {teacher.name?.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0">
                                                      <p className="font-bold text-[#1b2837] text-xs leading-tight truncate">{teacher.name}</p>
                                                      <p className="text-[10px] text-[#5b6b7b] truncate">{teacher.email}</p>
                                                      {teacher.phone && <p className="text-[10px] text-[#5b6b7b]">{teacher.phone}</p>}
                                                    </div>
                                                  </div>
                                                  <div className="flex gap-1 shrink-0">
                                                    <button onClick={() => handleOpenEditTeacher(teacher)} className="p-1.5 text-[#2a5cac] hover:bg-[#2a5cac]/10 rounded-lg transition" title="Edit Teacher">
                                                      <Edit className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button type="button" onClick={() => setDocsFor({ kind: 'teacher', id: teacher._id, name: teacher.name })} className="p-1.5 text-[#2a5cac] hover:bg-[#2a5cac]/10 rounded-lg transition" title="Badge, certificates and letters">
                                                      <FileText className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button onClick={() => handleDeleteTeacher(teacher._id)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition" title="Delete Teacher">
                                                      <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                  </div>
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })
                                  )}

                                  {/* Unassigned teachers */}
                                  {(() => {
                                    // In this standard, but under none of its subjects: a class teacher,
                                    // or someone given the class without a subject yet.
                                    const unassigned = shown.filter(t =>
                                      inStandard(t, std) && !stdSubjects.some(sub => teachesSubject(t, sub, std))
                                    );
                                    if (unassigned.length === 0) return null;
                                    return (
                                      <div className="rounded-2xl border border-dashed border-[#e3e7e7] bg-white/60 p-4 space-y-2">
                                        <p className="text-[10px] font-bold text-[#5b6b7b] uppercase">Teachers without subject assignment</p>
                                        <div className="grid gap-2 sm:grid-cols-2">
                                          {unassigned.map(teacher => (
                                            <div key={teacher._id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#e3e7e7]/40 bg-white">
                                              <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="h-8 w-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 font-black text-xs shrink-0">
                                                  {teacher.name?.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                  <p className="font-bold text-[#1b2837] text-xs leading-tight truncate">{teacher.name}</p>
                                                  <p className="text-[10px] text-[#5b6b7b] truncate">{teacher.email}</p>
                                                </div>
                                              </div>
                                              <div className="flex gap-1 shrink-0">
                                                <button onClick={() => handleOpenEditTeacher(teacher)} className="p-1.5 text-[#2a5cac] hover:bg-[#2a5cac]/10 rounded-lg transition" title="Edit"><Edit className="h-3.5 w-3.5" /></button>
                                                <button type="button" onClick={() => setDocsFor({ kind: 'teacher', id: teacher._id, name: teacher.name })} className="p-1.5 text-[#2a5cac] hover:bg-[#2a5cac]/10 rounded-lg transition" title="Badge, certificates and letters"><FileText className="h-3.5 w-3.5" /></button>
                                                <button onClick={() => handleDeleteTeacher(teacher._id)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition" title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}
                            </div>
                          );
                        })();
                      })}
                    </div>
                  );
                })()}
              </div>
            )}


            {/* STUDENTS TAB */}
            {activeTab === 'students' && (
              <div className="space-y-4">
                {!selectedStandard ? (
                  <div className="space-y-6">
                    <div className="bg-[#ffffff] border border-[#e3e7e7] rounded-3xl p-6 shadow-sm">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-lg font-bold text-[#1b2837] mb-1">Standard-Wise Student Records</h3>
                          <p className="text-sm text-[#5b6b7b]">Select a standard and division card below to view its enrolled students.</p>
                        </div>
                        <ImportPanel module="students" title="Students" onDone={() => fetchData()} />
                      </div>
                      <div className="mt-4">
                        <label htmlFor="student-search" className="sr-only">Search students</label>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5b6b7b]" />
                          <input
                            id="student-search"
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search any student by name, roll number, registration number or email"
                            className="w-full rounded-2xl border border-[#e3e7e7] bg-[#f7f6f2] py-2.5 pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#2a5cac]"
                          />
                        </div>
                      </div>
                    </div>

                    {searchQuery.trim() ? (
                      <div className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-3 shadow-sm">
                        {sortedStudents.length === 0 ? (
                          <p className="px-3 py-8 text-center text-sm font-semibold text-[#5b6b7b]">No student matches "{searchQuery.trim()}". Try a shorter name or a roll number.</p>
                        ) : (
                          <ul className="divide-y divide-[#f1f1ee]">
                            {sortedStudents.slice(0, 50).map((s) => {
                              const cls = (s.classId && s.classId.standard) ? s.classId : classes.find((c) => c._id === (s.classId?._id || s.classId));
                              return (
                                <li key={s._id}>
                                  <button
                                    onClick={() => {
                                      if (!cls) return;
                                      setSelectedStandard(cls.standard);
                                      setSelectedDivision(cls.division);
                                      setSelectedClassId(cls._id);
                                    }}
                                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-[#f7f6f2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2a5cac]"
                                  >
                                    <span className="min-w-0">
                                      <span className="block truncate text-sm font-bold text-[#1b2837]">{s.name}</span>
                                      <span className="block truncate text-xs text-[#5b6b7b]">Roll {s.rollNumber || '—'}{s.registrationNumber ? ` · Reg ${s.registrationNumber}` : ''}</span>
                                    </span>
                                    <span className="shrink-0 rounded-full bg-[#2a5cac]/10 px-2.5 py-1 text-[11px] font-extrabold text-[#2a5cac]">{cls ? `${cls.standard} ${cls.division}` : 'No class'}</span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        {sortedStudents.length > 50 && <p className="px-3 pt-2 text-center text-xs text-[#5b6b7b]">Showing the first 50 of {sortedStudents.length}. Type more to narrow down.</p>}
                      </div>
                    ) : classes.length === 0 ? (
                      <div className="text-center py-12 rounded-3xl border border-dashed border-[#e3e7e7] bg-[#ffffff]">
                        <p className="text-[#5b6b7b] font-semibold">No classes or standards configured yet.</p>
                        <p className="text-xs text-[#2a5cac] mt-1">Click the "Class Setup" button above to configure your school standards.</p>
                      </div>
                    ) : (
                      <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                        {[...new Set(classes.map(c => c.standard))].sort(sortStandards).map((std) => {
                          const divisions = [...new Set(classes.filter(c => c.standard === std).map(c => c.division))].sort();
                          return (
                            <div key={std} className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between space-y-4">
                              <div>
                                <h4 className="text-2xl font-black text-[#2a5cac]">{std}</h4>
                                <p className="text-xs text-[#5b6b7b] mt-1 font-medium">{divisions.length} Division(s) available</p>
                              </div>
                              <div className="pt-2 border-t border-[#f7f6f2]">
                                <p className="text-[10px] uppercase tracking-[0.1em] font-semibold text-[#2a5cac] mb-2">Divisions</p>
                                <div className="flex flex-wrap gap-2">
                                  {divisions.map((div) => {
                                    const classObj = classes.find(c => c.standard === std && c.division === div);
                                    return (
                                      <button
                                        key={div}
                                        onClick={() => {
                                          setSelectedStandard(std);
                                          setSelectedDivision(div);
                                          setSelectedClassId(classObj?._id);
                                        }}
                                        className="px-3.5 py-1.5 text-xs font-extrabold rounded-xl bg-[#2a5cac] text-white hover:bg-[#234c91] transition shadow-sm"
                                      >
                                        {div}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Header back button */}
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between bg-[#ffffff] border border-[#e3e7e7] rounded-3xl p-5 shadow-sm">
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => {
                            setSelectedStandard(null);
                            setSelectedDivision(null);
                            setSelectedClassId(null);
                          }}
                          className="flex items-center gap-1 bg-[#2a5cac] text-white hover:bg-[#234c91] text-xs font-bold px-3 py-1.5 rounded-xl transition"
                        >
                          ← Back
                        </button>
                        <div>
                          <h3 className="text-lg font-bold text-[#1b2837]">
                            Standard {selectedStandard} &mdash; Division {selectedDivision}
                          </h3>
                          <p className="text-xs text-[#5b6b7b]">Sorted by last name in ascending order</p>
                        </div>
                      </div>
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-[#2a5cac]/10 text-[#2a5cac]">
                        {sortedStudents.length} Student(s)
                      </span>
                    </div>

                    <div className="relative">
                      <Search className="absolute left-4 top-3.5 h-5 w-5 text-[#2a5cac]" />
                      <input
                        type="text"
                        placeholder="Search students in this class by name, email, roll number..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full rounded-2xl border border-[#e3e7e7] bg-[#ffffff] py-3 pl-12 pr-4 outline-none focus:border-[#2a5cac]"
                      />
                    </div>

                    <div className="grid gap-6 md:grid-cols-2">
                      {sortedStudents.length > 0 ? (
                        sortedStudents.map((student) => (
                          <div key={student._id} className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm space-y-4 hover:shadow-md transition">
                            <div className="flex items-start justify-between">
                              <div>
                                <h3 className="text-xl font-bold text-[#1b2837]">
                                  {student.name}
                                </h3>
                                <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#2a5cac]/10 text-[#2a5cac]">
                                  Roll: {student.rollNumber || 'Not Assigned'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                <button 
                                  type="button"
                                  onClick={() => handleOpenEditStudent(student)}
                                  className="p-2 text-[#2a5cac] hover:bg-[#2a5cac]/10 rounded-xl transition"
                                  title="Edit Student"
                                >
                                  <Edit className="h-5 w-5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDocsFor({ kind: 'student', id: student._id, name: student.name })}
                                  className="p-2 text-[#2a5cac] hover:bg-[#2a5cac]/10 rounded-xl transition"
                                  title="Cards, certificates and report cards"
                                >
                                  <FileText className="h-5 w-5" />
                                </button>
                                <button 
                                  onClick={() => handleDeleteStudent(student._id)}
                                  className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition"
                                  title="Delete Student"
                                >
                                  <Trash2 className="h-5 w-5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3 text-sm border-t border-[#f7f6f2] pt-4">
                              <div className="flex items-center gap-2 text-[#3b4a5c]">
                                <Mail className="h-4 w-4 text-[#2a5cac]" />
                                <span className="truncate">{student.email}</span>
                              </div>
                              <div className="flex items-center gap-2 text-[#3b4a5c]">
                                <BookOpen className="h-4 w-4 text-[#2a5cac]" />
                                <span>Class: {student.classId?.standard || 'N/A'} ({student.division || 'N/A'})</span>
                              </div>
                            </div>

                            <div className="flex justify-end pt-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedStudentForDetails(student);
                                  setShowStudentDetailsModal(true);
                                }}
                                className="text-xs font-bold text-[#2a5cac] bg-[#2a5cac]/10 hover:bg-[#2a5cac]/20 px-3 py-1.5 rounded-xl transition"
                              >
                                View Full Details
                              </button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="col-span-2 text-center py-10 text-[#5b6b7b]">
                          No students found matching current criteria.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* CLASSES DIRECTORY TAB */}
            {activeTab === 'classes' && (
              <div className="space-y-6">
                {/* Header */}
                <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm flex justify-between items-center flex-wrap gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#1b2837]">Classes & Divisions Directory</h2>
                    <p className="text-sm text-[#5b6b7b]">View, add divisions, or delete classes. Deleting a division will automatically redistribute students.</p>
                  </div>
                  <button
                    onClick={handleOpenClassSetupModal}
                    className="flex items-center gap-2 rounded-xl bg-[#2a5cac] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#234c91] transition shadow-sm"
                  >
                    <Settings className="h-4 w-4" /> Class Setup Config
                  </button>
                </div>
                {classes && classes.length > 0 ? (() => {
                  // Group classes by standard
                  const grouped = {};
                  for (const cls of classes) {
                    const std = cls.standard;
                    if (!grouped[std]) grouped[std] = [];
                    grouped[std].push(cls);
                  }
                  
                  const sortedStds = Object.keys(grouped).sort(sortStandards);

                  // IF A STANDARD IS SELECTED: SHOW DETAILED VIEW (INSIDE VIEW)
                  if (selectedManageClassStd) {
                    const divs = grouped[selectedManageClassStd];
                    if (!divs || divs.length === 0) {
                      setSelectedManageClassStd(null);
                      return null;
                    }
                    const sortedDivs = divs.sort((a, b) => a.division.localeCompare(b.division));
                    const stdLabel = selectedManageClassStd.match(/^\d+$/) ? `Standard ${selectedManageClassStd}` : selectedManageClassStd;
                    const totalStudents = students.filter(s => sortedDivs.some(cls => s.classId?._id === cls._id || s.classId === cls._id)).length;

                    return (
                      <div className="rounded-3xl border border-[#e3e7e7] bg-white p-6 shadow-md space-y-6">
                        {/* Detail View Header */}
                        <div className="flex items-center justify-between border-b border-[#f7f6f2] pb-4 flex-wrap gap-4">
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => setSelectedManageClassStd(null)}
                              className="flex items-center gap-1 bg-[#2a5cac] text-white hover:bg-[#234c91] text-xs font-bold px-3 py-1.5 rounded-xl transition"
                            >
                              ← Back
                            </button>
                            <div>
                              <h3 className="text-xl font-black text-[#1b2837]">{stdLabel}</h3>
                              <p className="text-xs text-[#5b6b7b] font-medium mt-0.5">
                                Divisions: <span className="font-bold">{sortedDivs.length}</span> | Total Students: <span className="font-bold">{totalStudents}</span>
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddDivision(selectedManageClassStd)}
                            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition"
                          >
                            <Plus className="h-4 w-4" /> Add Division
                          </button>
                        </div>

                        {/* List of Divisions in Detail View */}
                        <div className="space-y-3">
                          <h4 className="text-xs font-bold text-[#5b6b7b] uppercase tracking-wider">Configured Divisions</h4>
                          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                            {sortedDivs.map(cls => (
                              <div key={cls._id} className="p-4 rounded-2xl border border-[#e3e7e7]/40 bg-[#ffffff] flex items-center justify-between shadow-sm hover:shadow-md transition">
                                <div>
                                  <span className="text-sm font-bold text-[#1b2837]">Division {cls.division}</span>
                                  <p className="text-xs text-[#5b6b7b] mt-0.5">Students: {students.filter(s => s.classId?._id === cls._id || s.classId === cls._id).length}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleDeleteClass(cls._id);
                                  }}
                                  className="text-rose-600 hover:bg-rose-100 p-2 rounded-xl transition"
                                  title={`Delete Division ${cls.division}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // DEFAULT VIEW: LIST OF STANDARDS (OUTSIDE VIEW)
                  return (
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {sortedStds.map(std => {
                        const divs = grouped[std];
                        const stdLabel = std.match(/^\d+$/) ? `Standard ${std}` : std;
                        const totalStudents = students.filter(s => divs.some(cls => s.classId?._id === cls._id || s.classId === cls._id)).length;

                        return (
                          <div
                            key={std}
                            onClick={() => setSelectedManageClassStd(std)}
                            className="rounded-3xl border border-[#e3e7e7] bg-white p-6 shadow-sm hover:shadow-md transition flex flex-col justify-between cursor-pointer group hover:border-[#2a5cac]"
                          >
                            <div className="space-y-4">
                              {/* Header: Standard Name and Delete Class */}
                              <div className="flex justify-between items-start gap-3">
                                <div>
                                  <h3 className="text-base font-black text-[#1b2837] group-hover:text-[#2a5cac] transition">{stdLabel}</h3>
                                  <p className="text-[10px] text-[#5b6b7b] font-mono mt-0.5">
                                    Total Divisions: {divs.length}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation(); // prevent card click
                                    if (window.confirm(`Are you sure you want to delete the whole Class "${stdLabel}" and all of its divisions?`)) {
                                      handleDeleteStandard(std);
                                    }
                                  }}
                                  className="text-rose-600 hover:bg-rose-50 p-2 rounded-xl transition"
                                  title="Delete Whole Class"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>

                              {/* Division and Student counts */}
                              <div className="grid grid-cols-2 gap-2 text-center text-xs bg-[#ffffff] border border-[#e3e7e7]/30 p-2.5 rounded-xl">
                                <div>
                                  <span className="text-[10px] text-[#5b6b7b] uppercase font-bold">Divisions</span>
                                  <p className="font-extrabold text-[#3b4a5c] mt-0.5">{divs.length}</p>
                                </div>
                                <div className="border-l border-[#e3e7e7]/30">
                                  <span className="text-[10px] text-[#5b6b7b] uppercase font-bold">Students</span>
                                  <p className="font-extrabold text-[#3b4a5c] mt-0.5">{totalStudents}</p>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })() : (
                  <div className="col-span-4 text-center py-12 text-[#5b6b7b] rounded-2xl border border-dashed border-[#e3e7e7] bg-[#ffffff]">
                    No classes configured yet. Click "Class Setup Config" to configure your standards.
                  </div>
                )}
              </div>
            )}

            {/* GRIEVANCES TAB */}
            {/* SUBJECTS TAB */}
            {activeTab === 'subjects' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm flex justify-between items-center flex-wrap gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#1b2837]">Subject Directory</h2>
                    <p className="text-sm text-[#5b6b7b]">Configure academic subjects, syllabus parameters, and map them standard-wise.</p>
                  </div>
                  <button
                    onClick={() => setShowAddSubjectModal(true)}
                    className="flex items-center gap-2 rounded-xl bg-[#2a5cac] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#234c91] transition shadow-sm"
                  >
                    <Plus className="h-4 w-4" /> Add Subject
                  </button>
                  <ImportPanel module="subjects" title="Subjects" onDone={() => fetchData()} />
                </div>

                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {subjects && subjects.length > 0 ? (
                    subjects.map((sub) => (
                      <div key={sub._id} className="rounded-3xl border border-[#e3e7e7] bg-white p-6 shadow-sm hover:shadow-md transition flex flex-col justify-between group hover:border-[#2a5cac]">
                        <div className="space-y-4">
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <h3 className="font-bold text-base text-[#1b2837] group-hover:text-[#2a5cac] transition">{sub.name}</h3>
                              <p className="text-[10px] text-[#5b6b7b] font-mono mt-0.5">Code: {sub.code}</p>
                            </div>
                            <div className="flex gap-1">
                              <button
                                onClick={() => handleEditSubject(sub)}
                                className="text-[#2a5cac] hover:bg-[#f7f6f2] p-1.5 rounded-lg transition"
                                title="Edit Subject"
                              >
                                <Edit className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteSubject(sub._id)}
                                className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition"
                                title="Delete Subject"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          {/* Marks Info */}
                          {(() => {
                            const stdsCount = sub.standard
                              ? sub.standard.split(',').map(s => s.trim()).filter(Boolean).length
                              : 0;
                            return (
                              <div className="grid grid-cols-3 gap-2 text-center text-xs bg-[#ffffff] border border-[#e3e7e7]/30 p-2.5 rounded-xl">
                                <div>
                                  <span className="text-[10px] text-[#5b6b7b] uppercase font-bold">Max Marks</span>
                                  <p className="font-extrabold text-[#3b4a5c] mt-0.5">{sub.maxMarks || 100}</p>
                                </div>
                                <div className="border-l border-[#e3e7e7]/30">
                                  <span className="text-[10px] text-[#5b6b7b] uppercase font-bold">Passing Marks</span>
                                  <p className="font-extrabold text-[#3b4a5c] mt-0.5">{sub.minMarks || 35}</p>
                                </div>
                                <div className="border-l border-[#e3e7e7]/30">
                                  <span className="text-[10px] text-[#5b6b7b] uppercase font-bold">Total Stds</span>
                                  <p className="font-extrabold text-[#3b4a5c] mt-0.5">{stdsCount}</p>
                                </div>
                              </div>
                            );
                          })()}

                          {/* Small Standards Text */}
                          <div className="pt-2 border-t border-[#f7f6f2]">
                            <span className="text-[9px] font-bold text-[#5b6b7b] uppercase tracking-wider block">Assigned Standards</span>
                            <p className="text-xs font-semibold text-[#2a5cac] truncate mt-0.5">
                              {sub.standard ? sub.standard.split(',').sort(sortStandards).map(s => s.match(/^\d+$/) ? `Std ${s}` : s).join(', ') : 'All Standards'}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-4 text-center py-10 text-[#5b6b7b] rounded-2xl border border-dashed border-[#e3e7e7] bg-[#ffffff]">
                      No subjects configured yet. Click "Add Subject" to define your curriculum.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* EXAMS DIRECTORY TAB */}
            {activeTab === 'exams' && (
              <div className="space-y-6">
                {/* Every piece of a date sheet was already on these exam rows; what was missing was
                    a way to group a term's papers and show them to the school. */}
                <DateSheet classes={classes} subjects={subjects} />

                {/* Header */}
                <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm flex justify-between items-center flex-wrap gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#1b2837]">Exams & Assessments Directory</h2>
                    <p className="text-sm text-[#5b6b7b]">Click a standard card to view and manage its exams.</p>
                  </div>
                  <button
                    onClick={() => setShowAddExamModal(true)}
                    className="flex items-center gap-2 rounded-xl bg-[#2a5cac] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#234c91] transition shadow-sm"
                  >
                    <Plus className="h-4 w-4" /> Add Exam
                  </button>
                </div>

                {!exams || exams.filter(ex => ex.classId?.standard).length === 0 ? (
                  <div className="text-center py-12 text-[#5b6b7b] rounded-2xl border border-dashed border-[#e3e7e7] bg-[#ffffff]">
                    No exams configured yet. Click "Add Exam" to get started.
                  </div>
                ) : (() => {
                  const validExams = exams.filter(ex => ex.classId?.standard);
                  
                  // Group valid exams by name and date to distinguish exams of different dates
                  const groupedByGroupKey = {};
                  for (const ex of validExams) {
                    const dateStr = ex.date ? new Date(ex.date).toISOString().split('T')[0] : '';
                    const groupKey = `${ex.name}_${dateStr}`;
                    if (!groupedByGroupKey[groupKey]) groupedByGroupKey[groupKey] = [];
                    groupedByGroupKey[groupKey].push(ex);
                  }
                  const examGroupKeys = Object.keys(groupedByGroupKey).sort();

                  // IF AN EXAM IS SELECTED: SHOW DETAILED VIEW (INSIDE VIEW)
                  if (selectedExamName) {
                    const examList = groupedByGroupKey[selectedExamName];
                    if (!examList || examList.length === 0) {
                      setSelectedExamName(null);
                      return null;
                    }
                    const date = examList[0].date;
                    const maxMarks = examList[0].totalMarks;
                    const passingMarks = examList[0].passingMarks;
                    
                    const selectedForThisExam = selectedExamKeys.filter(id => examList.some(e => e._id === id));
                    const allSelected = examList.every(e => selectedExamKeys.includes(e._id));
                    const selectedStudentsCount = students.filter(s => {
                      const selectedExs = examList.filter(e => selectedExamKeys.includes(e._id));
                      return selectedExs.some(e => (e.classId?._id || e.classId) === (s.classId?._id || s.classId));
                    }).length;
                    
                    const handleToggleSelectAll = () => {
                      const examIds = examList.map(e => e._id);
                      if (allSelected) {
                        setSelectedExamKeys(prev => prev.filter(id => !examIds.includes(id)));
                      } else {
                        setSelectedExamKeys(prev => [...new Set([...prev, ...examIds])]);
                      }
                    };
                    
                    const handleDeleteSelectedForThisExam = async () => {
                      if (selectedForThisExam.length === 0) return;
                      const toDelete = [...selectedForThisExam];
                      const last = toDelete.pop();
                      await Promise.all([
                        ...toDelete.map(id => handleDeleteExam(id, true)),
                        handleDeleteExam(last, false)
                      ]);
                      setSelectedExamKeys(prev => prev.filter(id => !selectedForThisExam.includes(id)));
                    };

                    return (
                      <div className="rounded-3xl border border-[#e3e7e7] bg-white p-6 shadow-md space-y-6">
                        {/* Header Row */}
                        <div className="flex items-center justify-between border-b border-[#f7f6f2] pb-4 flex-wrap gap-4">
                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => { setSelectedExamName(null); setSelectedExamKeys([]); }}
                              className="flex items-center gap-1 bg-[#2a5cac] text-white hover:bg-[#234c91] text-xs font-bold px-3 py-1.5 rounded-xl transition"
                            >
                              ← Back
                            </button>
                            <div>
                              <h3 className="text-xl font-black text-[#1b2837]">{examList[0]?.name}</h3>
                              <p className="text-xs text-[#5b6b7b] font-mono mt-0.5">
                                📅 Date: {new Date(date).toLocaleDateString()} | Max: {maxMarks} | Pass: {passingMarks}
                              </p>
                              <p className="text-[10px] text-[#5b6b7b] font-semibold mt-1">
                                Selected Students: <span className="font-bold text-[#2a5cac]">{selectedStudentsCount}</span> (from {selectedForThisExam.length} selected classes)
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={handleToggleSelectAll}
                              className="text-xs font-bold text-[#2a5cac] hover:underline"
                            >
                              {allSelected ? 'Deselect All' : 'Select All'}
                            </button>
                            {selectedForThisExam.length > 0 && (
                              <button
                                type="button"
                                onClick={handleDeleteSelectedForThisExam}
                                className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 transition"
                              >
                                <Trash2 className="h-3 w-3" /> Delete Selected ({selectedForThisExam.length})
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Inside checklist: Standards & Divisions */}
                        <div className="space-y-3">
                          <h4 className="text-xs font-bold text-[#5b6b7b] uppercase tracking-wider">Assigned Classes & Divisions Checklist</h4>
                          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                            {(() => {
                              const stdGrouped = {};
                              for (const ex of examList) {
                                const std = ex.classId.standard;
                                if (!stdGrouped[std]) stdGrouped[std] = [];
                                stdGrouped[std].push(ex);
                              }
                              const sortedStds = Object.keys(stdGrouped).sort(sortStandards);

                              return sortedStds.map(std => {
                                const stdExams = stdGrouped[std].sort((a, b) => a.classId.division.localeCompare(b.classId.division));
                                const stdLabel = std.match(/^\d+$/) ? `Std ${std}` : std;
                                const stdExamIds = stdExams.map(e => e._id);
                                const allStdSelected = stdExamIds.every(id => selectedExamKeys.includes(id));
                                
                                const handleToggleStd = () => {
                                  if (allStdSelected) {
                                    setSelectedExamKeys(prev => prev.filter(id => !stdExamIds.includes(id)));
                                  } else {
                                    setSelectedExamKeys(prev => [...new Set([...prev, ...stdExamIds])]);
                                  }
                                };

                                return (
                                  <div key={std} className="p-4 rounded-2xl border border-[#e3e7e7]/40 bg-[#ffffff] space-y-3 flex flex-col justify-between hover:shadow-sm transition">
                                    <div className="flex items-center justify-between border-b border-[#f7f6f2] pb-2">
                                      <div className="flex items-center gap-2">
                                        <input
                                          type="checkbox"
                                          checked={allStdSelected}
                                          onChange={handleToggleStd}
                                          className="h-4 w-4 rounded border-[#e3e7e7] text-rose-600 focus:ring-rose-400 cursor-pointer"
                                        />
                                        <span className="text-sm font-bold text-[#2a5cac]">{stdLabel}</span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const toDelete = [...stdExams];
                                          const last = toDelete.pop();
                                          await Promise.all([
                                            ...toDelete.map(e => handleDeleteExam(e._id, true)),
                                            handleDeleteExam(last._id, false)
                                          ]);
                                        }}
                                        className="text-rose-600 hover:bg-rose-100 p-1.5 rounded-lg transition"
                                        title={`Delete Exam for ${stdLabel}`}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                      {stdExams.map(ex => (
                                        <div key={ex._id} className="bg-white border border-[#e3e7e7]/40 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#1b2837]">
                                          Div {ex.classId.division}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // DEFAULT VIEW: LIST OF EXAMS (OUTSIDE VIEW)
                  return (
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {examGroupKeys.map(groupKey => {
                        const examList = groupedByGroupKey[groupKey];
                        const examName = examList[0].name;
                        const date = examList[0].date;
                        const maxMarks = examList[0].totalMarks;
                        const passingMarks = examList[0].passingMarks;
                        
                        // Get list of sorted standards for small text
                        const stds = [...new Set(examList.map(e => e.classId.standard))].sort(sortStandards);
                        const stdsLabel = stds.map(s => s.match(/^\d+$/) ? `Std ${s}` : s).join(', ');

                        return (
                          <div
                            key={groupKey}
                            onClick={() => setSelectedExamName(groupKey)}
                            className="rounded-3xl border border-[#e3e7e7] bg-white p-6 shadow-sm hover:shadow-md transition flex flex-col justify-between cursor-pointer group hover:border-[#2a5cac]"
                          >
                            <div className="space-y-4">
                              {/* Header: Exam Name and Whole Exam Delete */}
                              <div className="flex justify-between items-start gap-3">
                                <div>
                                  <h3 className="text-lg font-black text-[#1b2837] group-hover:text-[#2a5cac] transition">{examName}</h3>
                                  <p className="text-[10px] text-[#5b6b7b] font-mono mt-0.5">
                                    📅 Date: {new Date(date).toLocaleDateString()}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={async (e) => {
                                    e.stopPropagation(); // prevent card click
                                    const toDelete = [...examList];
                                    const last = toDelete.pop();
                                    await Promise.all([
                                      ...toDelete.map(ex => handleDeleteExam(ex._id, true)),
                                      handleDeleteExam(last._id, false)
                                    ]);
                                  }}
                                  className="text-rose-600 hover:bg-rose-50 p-2 rounded-xl transition"
                                  title="Delete Whole Exam"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>

                              {/* Marks Info */}
                              {(() => {
                                const stdsCount = [...new Set(examList.map(e => e.classId?.standard || (typeof e.classId === 'string' ? classes.find(c => c._id === e.classId)?.standard : '')))].filter(Boolean).length;
                                return (
                                  <div className="grid grid-cols-3 gap-2 text-center text-xs bg-[#ffffff] border border-[#e3e7e7]/30 p-2.5 rounded-xl">
                                    <div>
                                      <span className="text-[10px] text-[#5b6b7b] uppercase font-bold">Max Marks</span>
                                      <p className="font-extrabold text-[#3b4a5c] mt-0.5">{maxMarks || 100}</p>
                                    </div>
                                    <div className="border-l border-[#e3e7e7]/30">
                                      <span className="text-[10px] text-[#5b6b7b] uppercase font-bold">Passing</span>
                                      <p className="font-extrabold text-[#3b4a5c] mt-0.5">{passingMarks || 35}</p>
                                    </div>
                                    <div className="border-l border-[#e3e7e7]/30">
                                      <span className="text-[10px] text-[#5b6b7b] uppercase font-bold">Total Stds</span>
                                      <p className="font-extrabold text-[#3b4a5c] mt-0.5">{stdsCount}</p>
                                    </div>
                                  </div>
                                );
                              })()}

                              {/* Small Standards Text */}
                              <div className="pt-2 border-t border-[#f7f6f2]">
                                <span className="text-[9px] font-bold text-[#5b6b7b] uppercase tracking-wider block">Assigned Standards</span>
                                <p className="text-xs font-semibold text-[#2a5cac] truncate mt-0.5">{stdsLabel}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* ===================== MANAGE FEES TAB ===================== */}
            {activeTab === 'setup' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-2xl font-black text-[#1b2837]">School Setup</h2>
                  <p className="text-xs text-[#5b6b7b] mt-1">Logo, name, contact details, payment details, your plan and offers, and the documents people have uploaded.</p>
                </div>
                <SchoolSetup />
              </div>
            )}

            {activeTab === 'feesCenter' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-2xl font-black text-[#1b2837]">Payments & Other Fees</h2>
                  <p className="text-xs text-[#5b6b7b] mt-1">Check payment screenshots from students and parents, add uniform / book / exam fees, and manage transport.</p>
                </div>
                <FeesCenter classes={classes} students={students} transportOn={has('transport')} />
              </div>
            )}

            {activeTab === 'fees' && (
              <div className="space-y-6">
                {/* Header */}
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div>
                    <h2 className="text-2xl font-black text-[#1b2837]">
                      {selectedFeeStd ? `📋 ${selectedFeeStd === selectedFeeStd ? `Standard ${selectedFeeStd}` : selectedFeeStd} — Student Fees` : '💰 Manage Fees'}
                    </h2>
                    <p className="text-xs text-[#5b6b7b] mt-1">
                      {selectedFeeStd ? 'Click quarters to toggle payment status for each student.' : 'Configure standard-wise annual fees split into 4 equal quarters.'}
                    </p>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {selectedFeeStd && (
                      <button
                        onClick={() => setSelectedFeeStd(null)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#e3e7e7] bg-white text-[#2a5cac] text-xs font-bold hover:bg-[#2a5cac]/10 transition"
                      >
                        ← Back
                      </button>
                    )}
                    {!selectedFeeStd && (
                      <button
                        onClick={() => { setFeeForm({ standard: '', totalAmount: '', totalMonths: 12, totalInstallments: 4, academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}` }); setShowSetFeeModal(true); }}
                        className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2a5cac] text-white text-xs font-bold hover:bg-[#234c91] transition shadow-sm"
                      >
                        <Plus className="h-4 w-4" /> Set Fees
                      </button>
                    )}
                  </div>
                </div>

                {/* INSIDE VIEW: Student fees for selected standard */}
                {selectedFeeStd ? (
                  <div className="space-y-4">
                    {(() => {
                      const struct = feeStructures.find(f => f.standard === selectedFeeStd);
                      const totalInst = struct ? (struct.totalInstallments || 4) : 4;
                      const instAmt = struct ? Math.round(struct.totalAmount / totalInst) : 0;
                      if (studentFees.length === 0) {
                        return (
                          <div className="text-center py-16 text-[#5b6b7b]">
                            <DollarSign className="h-12 w-12 mx-auto mb-3 opacity-30" />
                            <p className="font-bold text-sm">No students found for this standard.</p>
                            <p className="text-xs mt-1">Add students to Standard {selectedFeeStd} to track fees.</p>
                          </div>
                        );
                      }
                      return (
                        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                          {studentFees.map(fee => {
                            const paidCount = fee.paidInstallments?.length ?? ['q1Status','q2Status','q3Status','q4Status'].filter(k => fee[k] === 'Paid').length;
                            const totalPaid = fee.paidInstallments 
                              ? fee.paidInstallments.length * instAmt 
                              : ['q1Status','q2Status','q3Status','q4Status'].filter(k => fee[k] === 'Paid').length * instAmt;
                            const totalPending = struct ? struct.totalAmount - totalPaid : 0;
                            const overallStatus = totalPending === 0 ? 'Full Paid' : totalPaid > 0 ? 'Partial' : 'Pending';
                            const statusColor = overallStatus === 'Full Paid' ? 'bg-emerald-100 text-emerald-700' : overallStatus === 'Partial' ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700';
                            const student = fee.studentId;
                            const cls = fee.classId;
                            return (
                              <div key={fee._id} className="rounded-3xl border border-[#e3e7e7] bg-white p-5 shadow-sm hover:shadow-md transition space-y-4">
                                {/* Student Header */}
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <h3 className="font-black text-[#1b2837] text-base leading-tight">{student?.name || 'Unknown'}</h3>
                                    <p className="text-[10px] text-[#5b6b7b] mt-0.5">
                                      Roll: {student?.rollNumber || '—'} &nbsp;|&nbsp; Div: {cls?.division || '—'}
                                    </p>
                                    <p className="text-[10px] text-[#5b6b7b]">{student?.email || ''}</p>
                                  </div>
                                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${statusColor}`}>
                                    {overallStatus}
                                  </span>
                                </div>

                                {/* Fee Summary */}
                                <div className="grid grid-cols-2 gap-2 text-center text-xs bg-[#ffffff] border border-[#e3e7e7]/30 p-2.5 rounded-xl">
                                  <div>
                                    <span className="text-[10px] text-[#5b6b7b] font-bold uppercase block">Paid</span>
                                    <span className="font-extrabold text-emerald-600">Rs {totalPaid.toLocaleString()}</span>
                                  </div>
                                  <div className="border-l border-[#e3e7e7]/30">
                                    <span className="text-[10px] text-[#5b6b7b] font-bold uppercase block">Pending</span>
                                    <span className="font-extrabold text-rose-600">Rs {totalPending.toLocaleString()}</span>
                                  </div>
                                </div>

                                {/* Installment Toggles */}
                                <div className="grid grid-cols-4 gap-1.5">
                                  {Array.from({ length: totalInst }, (_, i) => {
                                    const idx = i + 1;
                                    const isPaid = fee.paidInstallments?.includes(idx) || (idx <= 4 && fee[`q${idx}Status`] === 'Paid');
                                    const dateKey = `q${idx}PaidDate`;
                                    const dateValue = fee.paidInstallments?.includes(idx) 
                                      ? (fee.paidDates?.[idx.toString()] || fee.paidDates?.get?.(idx.toString()))
                                      : fee[dateKey];
                                    return (
                                      <button
                                        key={idx}
                                        onClick={() => handleToggleQuarterFee(fee._id, idx.toString())}
                                        title={isPaid && dateValue ? `Paid on ${new Date(dateValue).toLocaleDateString()}` : 'Click to mark as paid'}
                                        className={`rounded-xl py-2 px-1 text-[10px] font-bold transition border ${isPaid ? 'bg-emerald-500 text-white border-emerald-500 hover:bg-emerald-600' : 'bg-white text-[#5b6b7b] border-[#e3e7e7] hover:border-[#2a5cac]'}`}
                                      >
                                        Term {idx}
                                        <br />
                                        <span className="text-[8px]">{isPaid ? '✓' : '○'}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                                <p className="text-[10px] text-[#5b6b7b] text-center">Rs {instAmt.toLocaleString()} per installment ({totalInst} terms)</p>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  /* OUTSIDE VIEW: Standard fee structure cards */
                  <div className="space-y-4">
                    {feeStructures.length === 0 ? (
                      <div className="text-center py-20 text-[#5b6b7b]">
                        <DollarSign className="h-14 w-14 mx-auto mb-4 opacity-25" />
                        <p className="font-bold text-base">No fee structures configured yet.</p>
                        <p className="text-xs mt-1">Click "Set Standard Fee" to configure fees for a standard.</p>
                      </div>
                    ) : (
                      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {feeStructures.map(struct => {
                          const totalInst = struct.totalInstallments || 4;
                          const instAmt = Math.round(struct.totalAmount / totalInst);
                          const stdStudentCount = students.filter(s => {
                            const cls = classes.find(c => c._id === (s.classId?._id || s.classId));
                            return cls && cls.standard === struct.standard;
                          }).length;
                          return (
                            <div
                              key={struct._id}
                              onClick={() => setSelectedFeeStd(struct.standard)}
                              className="rounded-3xl border border-[#e3e7e7] bg-white p-6 shadow-sm hover:shadow-md cursor-pointer transition group hover:border-[#2a5cac] space-y-4"
                            >
                              {/* Card Header */}
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h3 className="text-xl font-black text-[#1b2837] group-hover:text-[#2a5cac] transition">
                                    {struct.standard.match(/^\d+$/) ? `Standard ${struct.standard}` : struct.standard}
                                  </h3>
                                  <p className="text-[10px] text-[#5b6b7b] mt-0.5">{struct.totalMonths} months · {struct.academicYear || ''} · {stdStudentCount} student{stdStudentCount !== 1 ? 's' : ''}</p>
                                </div>
                                <div className="flex gap-1 shrink-0">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingFeeId(struct.standard);
                                      setFeeForm({ standard: struct.standard, totalAmount: struct.totalAmount, totalMonths: struct.totalMonths, totalInstallments: struct.totalInstallments || 4, academicYear: struct.academicYear || '' });
                                      setShowSetFeeModal(true);
                                    }}
                                    className="text-[#2a5cac] hover:bg-[#2a5cac]/10 p-2 rounded-xl transition"
                                    title="Edit Fee Structure"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleDeleteFeeStructure(struct.standard); }}
                                    className="text-rose-500 hover:bg-rose-50 p-2 rounded-xl transition"
                                    title="Delete Fee Structure"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>

                              {/* Amounts grid */}
                              <div className="grid grid-cols-2 gap-2 text-center text-xs bg-[#ffffff] border border-[#e3e7e7]/30 p-2.5 rounded-xl">
                                <div>
                                  <span className="text-[10px] text-[#5b6b7b] font-bold uppercase block">Annual Fee</span>
                                  <span className="font-extrabold text-[#3b4a5c] text-base">Rs {struct.totalAmount.toLocaleString()}</span>
                                </div>
                                <div className="border-l border-[#e3e7e7]/30">
                                  <span className="text-[10px] text-[#5b6b7b] font-bold uppercase block">Per Term</span>
                                  <span className="font-extrabold text-[#3b4a5c] text-base">Rs {instAmt.toLocaleString()}</span>
                                </div>
                              </div>

                              {/* Installment labels */}
                              <div className="grid grid-cols-4 gap-1.5">
                                {Array.from({ length: Math.min(totalInst, 4) }, (_, i) => (
                                  <div key={i} className="rounded-lg bg-[#2a5cac]/10 text-[#2a5cac] text-[10px] font-bold text-center py-1.5">
                                    Term {i+1}<br/><span className="text-[8px]">Rs {instAmt.toLocaleString()}</span>
                                  </div>
                                ))}
                                {totalInst > 4 && (
                                  <div className="rounded-lg bg-[#5b6b7b]/10 text-[#5b6b7b] text-[9px] font-bold text-center py-1.5 flex items-center justify-center">
                                    + {totalInst - 4} more
                                  </div>
                                )}
                              </div>

                              <p className="text-[10px] text-[#5b6b7b] text-center pt-1">Click to view student payment status →</p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ===================== SET FEE MODAL ===================== */}
            {showSetFeeModal && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4">
                <div className="w-full max-w-md rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between border-b border-[#e3e7e7] pb-3">
                    <h3 className="text-lg font-black text-[#1b2837]">{editingFeeId ? 'Edit Fee Structure' : 'Set Fees'}</h3>
                    <button onClick={() => { setShowSetFeeModal(false); setEditingFeeId(null); }} className="rounded-full p-1.5 text-[#5b6b7b] hover:bg-[#f7f6f2]">
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <form onSubmit={handleFeeSubmit} className="space-y-4">
                    {/* Standard selector */}
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Standard *</label>
                      {editingFeeId ? (
                        <div className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2.5 text-sm text-[#3b4a5c] font-bold flex items-center gap-2">
                          <span>🔒</span>
                          <span>{feeForm.standard.match(/^\d+$/) ? `Standard ${feeForm.standard}` : feeForm.standard}</span>
                        </div>
                      ) : (
                        <select
                          value={feeForm.standard}
                          onChange={e => setFeeForm(prev => ({ ...prev, standard: e.target.value }))}
                          required
                          className="w-full rounded-xl border border-[#e3e7e7] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2a5cac]"
                        >
                          <option value="">— Select Standard —</option>
                          {[...new Set(classes.map(c => c.standard))]
                            .filter(std => !feeStructures.some(f => f.standard === std))
                            .sort(sortStandards)
                            .map(std => (
                              <option key={std} value={std}>{std.match(/^\d+$/) ? `Standard ${std}` : std}</option>
                            ))
                          }
                        </select>
                      )}
                    </div>

                    {/* Total annual fee */}
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Annual Total Fee (Rs ) *</label>
                      <input aria-label="Annual Total Fee (Rs )"
                        type="number"
                        min="1"
                        value={feeForm.totalAmount}
                        onChange={e => setFeeForm(prev => ({ ...prev, totalAmount: e.target.value }))}
                        placeholder="e.g. 12000"
                        required
                        className="w-full rounded-xl border border-[#e3e7e7] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2a5cac]"
                      />
                    </div>

                    {/* Total months */}
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Total Billing Months</label>
                      <input aria-label="Total Billing Months"
                        type="number"
                        min="1"
                        max="12"
                        value={feeForm.totalMonths}
                        onChange={e => setFeeForm(prev => ({ ...prev, totalMonths: e.target.value }))}
                        className="w-full rounded-xl border border-[#e3e7e7] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2a5cac]"
                      />
                    </div>

                    {/* Total Installments */}
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Total Fee Installments (Terms) *</label>
                      <input aria-label="Total Fee Installments (Terms)"
                        type="number"
                        min="1"
                        max="12"
                        value={feeForm.totalInstallments}
                        onChange={e => setFeeForm(prev => ({ ...prev, totalInstallments: Number(e.target.value) }))}
                        required
                        className="w-full rounded-xl border border-[#e3e7e7] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2a5cac]"
                      />
                    </div>

                    {/* Academic Year */}
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Academic Year *</label>
                      <input aria-label="Academic Year"
                        type="text"
                        value={feeForm.academicYear}
                        onChange={e => setFeeForm(prev => ({ ...prev, academicYear: e.target.value }))}
                        placeholder="e.g. 2024-2025"
                        required
                        className="w-full rounded-xl border border-[#e3e7e7] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#2a5cac]"
                      />
                    </div>

                    {/* Calculated installments preview */}
                    {feeForm.totalAmount > 0 && feeForm.totalInstallments > 0 && (
                      <div className="bg-[#2a5cac]/5 border border-[#e3e7e7] rounded-xl p-3 max-h-36 overflow-y-auto">
                        <p className="text-[10px] font-bold text-[#5b6b7b] uppercase mb-2">Installments Breakdown Preview</p>
                        <div className="grid grid-cols-3 gap-1.5 text-center">
                          {Array.from({ length: feeForm.totalInstallments || 4 }, (_, idx) => (
                            <div key={idx} className="bg-white rounded-lg py-2 border border-[#e3e7e7]/50">
                              <p className="text-[10px] font-bold text-[#2a5cac]">Term {idx + 1}</p>
                              <p className="text-xs font-extrabold text-[#1b2837]">Rs {Math.round(Number(feeForm.totalAmount) / (feeForm.totalInstallments || 4)).toLocaleString()}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end gap-3 border-t border-[#e3e7e7]/50 pt-3">
                      <button type="button" onClick={() => { setShowSetFeeModal(false); setEditingFeeId(null); }} className="rounded-xl border border-[#e3e7e7] bg-white px-5 py-2 text-sm font-bold text-[#2a5cac] hover:bg-[#2a5cac]/10 transition">
                        Cancel
                      </button>
                      <button type="submit" disabled={creatingFee} className="rounded-xl bg-[#2a5cac] px-6 py-2 text-sm font-bold text-white hover:bg-[#234c91] transition disabled:opacity-50">
                        {creatingFee ? (editingFeeId ? 'Saving...' : 'Setting...') : (editingFeeId ? 'Save Changes' : 'Set Fees')}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* ADD SUBJECT MODAL */}
            {showAddSubjectModal && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4">
                <div className="w-full max-w-4xl rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between border-b border-[#e3e7e7] pb-3">
                    <h3 className="text-lg font-black text-[#1b2837]">
                      {editingSubjectId ? 'Edit Subject Credentials' : 'Add New Subject'}
                    </h3>
                    <button 
                      onClick={() => {
                        setShowAddSubjectModal(false);
                        setEditingSubjectId(null);
                        setSubjectForm({ name: '', code: '', maxMarks: 100, minMarks: 35, standards: [] });
                      }}
                      className="rounded-full p-1.5 text-[#5b6b7b] hover:bg-[#f7f6f2]"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <form onSubmit={handleSubjectSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Subject Name *</label>
                      <input aria-label="Subject Name"
                        type="text"
                        required
                        placeholder="E.g., Mathematics"
                        value={subjectForm.name}
                        onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                        className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Subject Code *</label>
                        <input aria-label="Subject Code"
                          type="text"
                          required
                          placeholder="E.g., MATH101"
                          value={subjectForm.code}
                          onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value.toUpperCase() })}
                          className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none font-mono"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Max Marks *</label>
                          <input aria-label="Max Marks"
                            type="number"
                            required
                            min="1"
                            value={subjectForm.maxMarks}
                            onChange={(e) => setSubjectForm({ ...subjectForm, maxMarks: Number(e.target.value) })}
                            className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Passing *</label>
                          <input aria-label="Passing"
                            type="number"
                            required
                            min="0"
                            value={subjectForm.minMarks}
                            onChange={(e) => setSubjectForm({ ...subjectForm, minMarks: Number(e.target.value) })}
                            className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">
                        Assign to Standards *
                        <span className="text-[10px] text-[#2a5cac] ml-1 font-extrabold font-mono">
                          (Selected: {subjectForm.standards?.length || 0})
                        </span>
                      </label>
                      {(() => {
                        const createdStds = [...new Set(classes.map(c => c.standard))].sort(sortStandards);
                        return (
                          <>
                            <div className="flex gap-2 mb-1.5">
                              <button
                                type="button"
                                onClick={() => setSubjectForm(prev => ({ ...prev, standards: createdStds }))}
                                className="text-[10px] font-bold text-[#2a5cac] hover:underline"
                              >
                                Select All
                              </button>
                              <span className="text-[10px] text-[#5b6b7b]">|</span>
                              <button
                                type="button"
                                onClick={() => setSubjectForm(prev => ({ ...prev, standards: [] }))}
                                className="text-[10px] font-bold text-[#2a5cac] hover:underline"
                              >
                                Deselect All
                              </button>
                            </div>
                            {createdStds.length === 0 ? (
                              <p className="text-xs text-rose-500 italic">No classes configured yet. Please set up classes first.</p>
                            ) : (
                              <div className="grid grid-cols-3 gap-2 max-h-36 overflow-y-auto p-3 border border-[#e3e7e7] bg-[#f7f6f2] rounded-xl font-medium">
                                {createdStds.map(std => {
                                  const isChecked = subjectForm.standards?.includes(std);
                                  return (
                                    <label key={std} className="flex items-center gap-1.5 text-xs text-[#3b4a5c] cursor-pointer select-none">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={(e) => {
                                          const nextStds = e.target.checked
                                            ? [...(subjectForm.standards || []), std]
                                            : (subjectForm.standards || []).filter(s => s !== std);
                                          setSubjectForm(prev => ({ ...prev, standards: nextStds }));
                                        }}
                                        className="rounded border-[#e3e7e7] text-[#2a5cac] focus:ring-[#2a5cac] h-3.5 w-3.5 cursor-pointer"
                                      />
                                      {std.match(/^\d+$/) ? `Std ${std}` : std}
                                    </label>
                                  );
                                })}
                              </div>
                            )}

                            {subjectForm.standards && subjectForm.standards.length > 0 && (
                              <div className="space-y-3 mt-3 p-3 border border-[#e3e7e7]/55 bg-[#ffffff] rounded-xl">
                                <label className="block text-xs font-bold text-[#3b4a5c]">Standard-wise Yearly Lectures & Duration Config</label>
                                <div className="grid grid-cols-3 gap-4 max-h-[25rem] overflow-y-auto pr-1">
                                  {subjectForm.standards.map(std => {
                                    const matched = subjectForm.lecturesPerStandard?.find(l => l.standard === std);
                                    const currentDuration = matched && matched.lectureDuration !== undefined && matched.lectureDuration !== null
                                      ? String(matched.lectureDuration) : '60';
                                    const currentTotal = matched && matched.totalPortionLectures != null ? matched.totalPortionLectures : '';
                                    // Anything that is not one of the three offered lengths is a school's own
                                    // figure, so the select shows "Custom" and the minutes box opens beside it.
                                    // Choosing Custom clears the field, and an empty value has to stay empty —
                                    // falling back to '60' here closed the box the moment it opened.
                                    const isCustomDuration = !['30', '45', '60'].includes(currentDuration);

                                    const updateField = (field, val) => {
                                      const updated = [...(subjectForm.lecturesPerStandard || [])];
                                      const idx = updated.findIndex(l => l.standard === std);
                                      if (idx > -1) {
                                        updated[idx] = { ...updated[idx], [field]: val };
                                      } else {
                                        updated.push({
                                          standard: std,
                                          weeklyLectures: val && field === 'totalPortionLectures' ? Math.ceil(Number(val) / 30) : 2,
                                          lectureDuration: currentDuration,
                                          totalPortionLectures: currentTotal,
                                          [field]: val
                                        });
                                      }
                                      setSubjectForm(prev => ({ ...prev, lecturesPerStandard: updated }));
                                    };

                                    return (
                                      <div key={std} className="p-3 border border-[#e3e7e7] bg-white rounded-2xl space-y-3 text-xs shadow-xs hover:border-[#2a5cac]/40 transition">
                                        <div className="flex justify-between items-center bg-[#2a5cac]/5 px-2.5 py-1 rounded-lg">
                                          <span className="font-bold text-[#2a5cac]">
                                            {std.match(/^\d+$/) ? `Std ${std}` : std}
                                          </span>
                                        </div>
                                        
                                        <div className="space-y-2">
                                          <div className="flex flex-col gap-0.5">
                                            <span className="text-[10px] text-[#5b6b7b] font-bold">Total Yearly: <span className="font-normal text-[#8a99a8]">(optional)</span></span>
                                            <input
                                              type="number"
                                              min="1"
                                              max="1000"
                                              placeholder="Leave blank"
                                              title="How many lectures this subject needs across the year. Leave it blank and the timetable assumes about two a week."
                                              value={currentTotal}
                                              onChange={(e) => updateField('totalPortionLectures', e.target.value === '' ? '' : Number(e.target.value))}
                                              className="w-full rounded-lg border border-[#e3e7e7] bg-[#f7f6f2] px-2 py-1 font-bold outline-none text-center"
                                            />
                                          </div>

                                          <div className="flex flex-col gap-0.5">
                                            <span className="text-[10px] text-[#5b6b7b] font-bold">Duration:</span>
                                            <select
                                              value={isCustomDuration ? 'custom' : currentDuration}
                                              onChange={(e) => updateField('lectureDuration', e.target.value === 'custom' ? '' : e.target.value)}
                                              className="w-full rounded-lg border border-[#e3e7e7] bg-[#f7f6f2] px-2 py-1 font-bold outline-none text-[11px]"
                                            >
                                              <option value="30">30m</option>
                                              <option value="45">45m</option>
                                              <option value="60">60m</option>
                                              <option value="custom">Custom…</option>
                                            </select>
                                            {isCustomDuration && (
                                              <div className="flex items-center gap-1.5 mt-1">
                                                <input
                                                  type="number"
                                                  min="5"
                                                  max="240"
                                                  autoFocus
                                                  placeholder="E.g., 35"
                                                  aria-label={`Lecture length in minutes for ${std}`}
                                                  value={currentDuration}
                                                  onChange={(e) => updateField('lectureDuration', e.target.value)}
                                                  className="w-full rounded-lg border border-[#2a5cac]/40 bg-white px-2 py-1 font-bold outline-none text-center"
                                                />
                                                <span className="text-[10px] text-[#5b6b7b] font-bold shrink-0">min</span>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[#e3e7e7] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddSubjectModal(false);
                          setEditingSubjectId(null);
                          setSubjectForm({ name: '', code: '', maxMarks: 100, minMarks: 35, standards: [] });
                        }}
                        className="rounded-xl border border-[#e3e7e7] bg-white px-4 py-2 text-xs font-semibold text-[#5b6b7b]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creatingSubject}
                        className="rounded-xl bg-[#2a5cac] px-4 py-2 text-xs font-semibold text-white hover:bg-[#234c91] transition shadow-sm disabled:opacity-50"
                      >
                        {creatingSubject ? 'Saving...' : editingSubjectId ? 'Save Changes' : 'Add Subject'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* ADD EXAM MODAL */}
            {showAddExamModal && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4">
                <div className="w-full max-w-md rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-2xl space-y-4 font-medium">
                  <div className="flex items-center justify-between border-b border-[#e3e7e7] pb-3">
                    <h3 className="text-lg font-black text-[#1b2837]">
                      {editingExamId ? 'Edit Exam Credentials' : 'Create New Exam / Assessment'}
                    </h3>
                    <button 
                      onClick={() => {
                        setShowAddExamModal(false);
                        setEditingExamId(null);
                        setExamForm({ name: '', standards: [], subjectId: '', date: '', maxMarks: 100, passingMarks: 35 });
                      }}
                      className="rounded-full p-1.5 text-[#5b6b7b] hover:bg-[#f7f6f2]"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <form onSubmit={handleExamSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Assessment / Exam Name *</label>
                      <input aria-label="Assessment / Exam Name"
                        type="text"
                        required
                        placeholder="E.g., Term 1 Examination"
                        value={examForm.name}
                        onChange={(e) => setExamForm({ ...examForm, name: e.target.value })}
                        className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                      />
                    </div>

                    {!editingExamId ? (
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">
                          Assign to Standards *
                          <span className="text-[10px] text-[#2a5cac] ml-1 font-extrabold font-mono">
                            (Selected: {examForm.standards?.length || 0})
                          </span>
                        </label>
                        {(() => {
                          const availableStds = [...new Set(classes.map(c => c.standard))].sort(sortStandards);
                          return (
                            <>
                              <div className="flex gap-2 mb-1.5">
                                <button
                                  type="button"
                                  onClick={() => setExamForm(prev => ({ ...prev, standards: availableStds }))}
                                  className="text-[10px] font-bold text-[#2a5cac] hover:underline"
                                >
                                  Select All
                                </button>
                                <span className="text-[10px] text-[#5b6b7b]">|</span>
                                <button
                                  type="button"
                                  onClick={() => setExamForm(prev => ({ ...prev, standards: [] }))}
                                  className="text-[10px] font-bold text-[#2a5cac] hover:underline"
                                >
                                  Deselect All
                                </button>
                              </div>
                              {availableStds.length === 0 ? (
                                <p className="text-xs text-rose-500 italic">No classes configured yet. Please set up classes first.</p>
                              ) : (
                                <div className="grid grid-cols-3 gap-2 max-h-32 overflow-y-auto p-3 border border-[#e3e7e7] bg-[#f7f6f2] rounded-xl font-medium">
                                  {availableStds.map(std => {
                                    const isChecked = examForm.standards?.includes(std);
                                    return (
                                      <label key={std} className="flex items-center gap-1.5 text-xs text-[#3b4a5c] cursor-pointer select-none">
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={(e) => {
                                            const nextStds = e.target.checked
                                              ? [...(examForm.standards || []), std]
                                              : (examForm.standards || []).filter(s => s !== std);
                                            setExamForm(prev => ({ ...prev, standards: nextStds }));
                                          }}
                                          className="rounded border-[#e3e7e7] text-[#2a5cac] focus:ring-[#2a5cac] h-3.5 w-3.5 cursor-pointer"
                                        />
                                        {std.match(/^\d+$/) ? `Std ${std}` : std}
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Standard (Read-only during edit)</label>
                        <input aria-label="Standard (Read-only during edit)"
                          type="text"
                          disabled
                          value={examForm.standards?.[0] ? `Standard ${examForm.standards[0]}` : 'N/A'}
                          className="w-full rounded-xl border border-[#e3e7e7] bg-[#f1f2f2] px-3 py-2 text-sm outline-none cursor-not-allowed"
                        />
                      </div>
                    )}



                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Exam Date *</label>
                      <input aria-label="Exam Date"
                        type="date"
                        required
                        value={examForm.date}
                        onChange={(e) => setExamForm({ ...examForm, date: e.target.value })}
                        className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Maximum Marks *</label>
                        <input aria-label="Maximum Marks"
                          type="number"
                          required
                          min="1"
                          value={examForm.maxMarks}
                          onChange={(e) => setExamForm({ ...examForm, maxMarks: Number(e.target.value) })}
                          className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Passing Marks *</label>
                        <input aria-label="Passing Marks"
                          type="number"
                          required
                          min="0"
                          value={examForm.passingMarks}
                          onChange={(e) => setExamForm({ ...examForm, passingMarks: Number(e.target.value) })}
                          className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[#e3e7e7] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddExamModal(false);
                          setEditingExamId(null);
                          setExamForm({ name: '', standards: [], subjectId: '', date: '', maxMarks: 100, passingMarks: 35 });
                        }}
                        className="rounded-xl border border-[#e3e7e7] bg-white px-4 py-2 text-xs font-semibold text-[#5b6b7b]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creatingExam}
                        className="rounded-xl bg-[#2a5cac] px-4 py-2 text-xs font-semibold text-white hover:bg-[#234c91] transition shadow-sm disabled:opacity-50"
                      >
                        {creatingExam ? 'Saving...' : editingExamId ? 'Save Changes' : 'Create Exam'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {activeTab === 'grievances' && (() => {
              const sortedGrievances = [...grievances].sort((a, b) => {
                const statusOrder = { 'Pending': 1, 'In Progress': 2, 'Resolved': 3 };
                const orderA = statusOrder[a.status] || 99;
                const orderB = statusOrder[b.status] || 99;
                if (orderA !== orderB) return orderA - orderB;
                return new Date(b.createdAt) - new Date(a.createdAt);
              });

              const teacherPendingCount = grievances.filter(g => g.raisedByModel === 'Teacher' && g.status === 'Pending').length;
              const studentPendingCount = grievances.filter(g => g.raisedByModel === 'Student' && g.status === 'Pending').length;

              const displayGrievances = sortedGrievances.filter(g => 
                grievanceSubTab === 'teacher' ? g.raisedByModel === 'Teacher' : g.raisedByModel === 'Student'
              );

              return (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm">
                    <h2 className="text-xl font-bold text-[#1b2837]">Grievances & Complaints</h2>
                    <p className="mt-1 text-sm text-[#5b6b7b]">Review and resolve complaints raised by students and teachers.</p>
                  </div>

                  {/* Grievance Sub-Tabs */}
                  <div className="flex border-b border-[#e3e7e7] gap-4 pb-2">
                    <button
                      onClick={() => setGrievanceSubTab('teacher')}
                      className={`relative px-4 py-2 text-sm font-bold transition flex items-center gap-1.5 ${grievanceSubTab === 'teacher' ? 'text-[#2a5cac] border-b-2 border-[#2a5cac]' : 'text-[#5b6b7b] hover:text-[#2a5cac]'}`}
                    >
                      Teacher Grievances
                      {teacherPendingCount > 0 && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[9px] font-black text-white shrink-0 leading-none">
                          {teacherPendingCount}
                        </span>
                      )}
                    </button>
                    <button
                      onClick={() => setGrievanceSubTab('student')}
                      className={`relative px-4 py-2 text-sm font-bold transition flex items-center gap-1.5 ${grievanceSubTab === 'student' ? 'text-[#2a5cac] border-b-2 border-[#2a5cac]' : 'text-[#5b6b7b] hover:text-[#2a5cac]'}`}
                    >
                      Student Grievances
                      {studentPendingCount > 0 && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[9px] font-black text-white shrink-0 leading-none">
                          {studentPendingCount}
                        </span>
                      )}
                    </button>
                  </div>

                  <div className="grid gap-6 md:grid-cols-2">
                    {displayGrievances.length > 0 ? (
                      displayGrievances.map((grievance) => (
                        <div key={grievance._id} className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm space-y-4 hover:shadow-md transition">
                          <div className="flex items-start justify-between">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  grievance.raisedByModel === 'Teacher' ? 'bg-amber-500/10 text-amber-700' : 'bg-sky-500/10 text-sky-700'
                                }`}>
                                  From: {grievance.raisedByModel} ({grievance.raisedBy?.name || 'Unknown'})
                                </span>
                                {grievance.status === 'Pending' && (
                                  <span className="flex h-2 w-2 rounded-full bg-red-600 animate-pulse" title="New Grievance" />
                                )}
                              </div>
                              <h3 className="text-lg font-bold text-[#1b2837] mt-2">{grievance.title}</h3>
                            </div>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${
                              grievance.status === 'Resolved' 
                                ? 'bg-emerald-500/10 text-emerald-700' 
                                : grievance.status === 'In Progress'
                                  ? 'bg-amber-500/10 text-amber-700'
                                  : 'bg-rose-500/10 text-rose-700'
                            }`}>
                              {grievance.status === 'In Progress' ? 'Under Process' : (grievance.status === 'Resolved' ? 'Completed' : 'Pending')}
                            </span>
                          </div>

                          <p className="text-sm text-[#3b4a5c] leading-relaxed bg-[#f7f6f2] p-3 rounded-2xl">
                            {grievance.description}
                          </p>

                          {grievance.attachments && grievance.attachments.length > 0 && (
                            <div className="border border-[#e3e7e7] p-2 rounded-2xl bg-white max-w-[200px]">
                              <p className="text-xs font-bold text-[#5b6b7b] mb-1">Attached image/photo:</p>
                              <a href={grievance.attachments[0]} target="_blank" rel="noopener noreferrer">
                                <img src={grievance.attachments[0]} alt="Grievance Attach" className="h-24 w-full object-cover rounded-xl hover:opacity-80 transition" />
                              </a>
                            </div>
                          )}

                          {grievance.resolution && (
                            <div className="border-t border-[#f7f6f2] pt-3 mt-2">
                              <p className="text-xs font-bold text-emerald-700">Revert Message:</p>
                              <p className="text-xs text-[#3b4a5c] italic mt-0.5">{grievance.resolution}</p>
                            </div>
                          )}

                          {grievance.status !== 'Resolved' && (
                            <div className="flex gap-2 border-t border-[#f7f6f2] pt-4">
                              {grievance.status === 'Pending' && (
                                <button
                                  onClick={() => handleUpdateGrievanceStatus(grievance._id, 'In Progress')}
                                  className="text-xs font-bold text-[#2a5cac] bg-[#2a5cac]/10 hover:bg-[#2a5cac]/20 px-3 py-1.5 rounded-xl transition"
                                >
                                  Mark Under Process
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setSelectedGrievance(grievance);
                                  setRevertMessage('');
                                }}
                                className="text-xs font-bold text-white bg-[#2a5cac] hover:bg-[#234c91] px-3 py-1.5 rounded-xl transition"
                              >
                                Resolve / Complete
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="col-span-2 text-center py-10 text-[#5b6b7b]">
                        No grievances found.
                      </div>
                    )}
                  </div>

                  {/* RESOLUTION MODAL */}
                  {selectedGrievance && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
                      <div className="w-full max-w-md bg-[#ffffff] rounded-2xl border border-[#e3e7e7] p-6 shadow-2xl space-y-4">
                        <div className="flex justify-between items-center border-b border-[#e3e7e7] pb-2">
                          <h3 className="text-lg font-black text-[#1b2837]">Resolve Grievance</h3>
                          <button onClick={() => setSelectedGrievance(null)} className="p-1 text-[#5b6b7b] hover:bg-[#f7f6f2] rounded-full">
                            <X className="h-5 w-5" />
                          </button>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-[#3b4a5c]">Title: {selectedGrievance.title}</p>
                          <p className="text-xs text-[#5b6b7b] mt-1">{selectedGrievance.description}</p>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Revert Message / Resolution Details *</label>
                          <textarea aria-label="Revert Message / Resolution Details"
                            required
                            value={revertMessage}
                            onChange={(e) => setRevertMessage(e.target.value)}
                            placeholder="Type details of the action taken..."
                            className="w-full h-24 rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none focus:border-[#2a5cac]"
                          />
                        </div>
                        <div className="flex justify-end gap-2 pt-2 border-t border-[#e3e7e7]">
                          <button
                            type="button"
                            onClick={() => setSelectedGrievance(null)}
                            className="rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-4 py-2 text-xs font-semibold text-[#5b6b7b]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!revertMessage.trim()}
                            onClick={() => handleUpdateGrievanceStatus(selectedGrievance._id, 'Resolved')}
                            className="rounded-xl bg-[#2a5cac] px-4 py-2 text-xs font-semibold text-white hover:bg-[#234c91] transition disabled:opacity-50"
                          >
                            Mark Completed
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* NOTICES TAB */}
            {activeTab === 'notices' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm flex justify-between items-center flex-wrap gap-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#1b2837]">Notice Board Management</h2>
                    <p className="text-sm text-[#5b6b7b]">Publish official updates, achievements, events, and results announcements.</p>
                  </div>
                  <button
                    onClick={() => setShowAddNoticeModal(true)}
                    className="flex items-center gap-2 rounded-xl bg-[#2a5cac] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#234c91] transition shadow-sm"
                  >
                    <Plus className="h-4 w-4" /> Publish Notice
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {notices && notices.length > 0 ? (
                    notices.map((notice) => (
                      <div key={notice._id} className="rounded-2xl border border-[#e3e7e7] bg-white p-5 shadow-sm space-y-3 relative hover:shadow-md transition">
                        <div className="flex justify-between items-start gap-4">
                          <div>
                            <div className="flex gap-2 flex-wrap items-center">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                notice.category === 'Event'
                                  ? 'bg-sky-500/10 text-sky-700'
                                  : notice.category === 'Achievement'
                                    ? 'bg-amber-500/10 text-amber-700'
                                    : notice.category === 'Exam'
                                      ? 'bg-rose-500/10 text-rose-700'
                                      : notice.category === 'Result'
                                        ? 'bg-emerald-500/10 text-emerald-700'
                                        : 'bg-[#5b6b7b]/10 text-[#3b4a5c]'
                              }`}>
                                {notice.category}
                              </span>
                              {notice.isPinned && (
                                <span className="bg-amber-600 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-md">
                                  Pinned
                                </span>
                              )}
                            </div>
                            <h3 className="font-bold text-base text-[#1b2837] mt-1.5">{notice.title}</h3>
                            <p className="text-[10px] text-[#5b6b7b] mt-0.5">By: {notice.createdBy?.name || 'Admin'} | To: {notice.targetAudience} | {new Date(notice.createdAt).toLocaleDateString()}</p>
                          </div>
                          <button
                            onClick={() => handleDeleteNotice(notice._id)}
                            className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <p className="text-xs text-[#3b4a5c] bg-[#ffffff] p-3 rounded-xl whitespace-pre-line">{notice.content}</p>
                      </div>
                    ))
                  ) : (
                    <div className="col-span-2 text-center py-10 text-[#5b6b7b]">
                      No notices found. Get started by publishing your first notice!
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ADD NOTICE MODAL */}
            {showAddNoticeModal && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4">
                <div className="w-full max-w-lg rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between border-b border-[#e3e7e7] pb-3">
                    <h3 className="text-lg font-black text-[#1b2837]">Publish New Notice</h3>
                    <button 
                      onClick={() => setShowAddNoticeModal(false)}
                      className="rounded-full p-1.5 text-[#5b6b7b] hover:bg-[#f7f6f2]"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <form onSubmit={handleNoticeSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Notice Title *</label>
                      <input aria-label="Notice Title"
                        type="text"
                        required
                        placeholder="E.g., Sports Day Schedule Announcement"
                        value={noticeForm.title}
                        onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                        className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Notice Category *</label>
                        <select aria-label="Notice Category"
                          value={noticeForm.category}
                          onChange={(e) => setNoticeForm({ ...noticeForm, category: e.target.value })}
                          className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                        >
                          <option value="General">General</option>
                          <option value="Event">Event</option>
                          <option value="Achievement">Achievement</option>
                          <option value="Exam">Exam/Test</option>
                          <option value="Result">Result Announcement</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Target Audience *</label>
                        <select aria-label="Target Audience"
                          value={noticeForm.targetAudience}
                          onChange={(e) => setNoticeForm({ ...noticeForm, targetAudience: e.target.value })}
                          className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                        >
                          <option value="All">All Users</option>
                          <option value="Students">Students Only</option>
                          <option value="Teachers">Teachers Only</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Priority *</label>
                        <select aria-label="Priority"
                          value={noticeForm.priority}
                          onChange={(e) => setNoticeForm({ ...noticeForm, priority: e.target.value })}
                          className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2 pt-5">
                        <input
                          type="checkbox"
                          id="isPinned"
                          checked={noticeForm.isPinned}
                          onChange={(e) => setNoticeForm({ ...noticeForm, isPinned: e.target.checked })}
                          className="h-4 w-4 rounded border-[#e3e7e7] text-[#2a5cac] focus:ring-[#2a5cac]"
                        />
                        <label htmlFor="isPinned" className="text-xs font-bold text-[#3b4a5c] select-none cursor-pointer">Pin to top</label>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Attach PDF or Document</label>
                        <input aria-label="Attach PDF or Document"
                          type="file"
                          onChange={handleNoticeFileUpload}
                          className="w-full text-xs text-[#3b4a5c] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#2a5cac] file:text-white hover:file:bg-[#234c91] cursor-pointer"
                        />
                        {uploadingNoticeFile && <p className="text-xs text-amber-600 mt-1">Uploading file...</p>}
                        {noticeForm.attachments?.[0] && (
                          <p className="text-xs text-green-600 mt-1">
                            ✓ Document Attached: <a href={noticeForm.attachments[0]} target="_blank" rel="noopener noreferrer" className="underline font-semibold">View File</a>
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Visibility Duration (Days)</label>
                        <input aria-label="Visibility Duration (Days)"
                          type="number"
                          min="0"
                          value={noticeForm.visibleDays}
                          onChange={(e) => setNoticeForm({ ...noticeForm, visibleDays: Number(e.target.value) })}
                          placeholder="0 = Persistent notice"
                          className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                        />
                        <p className="text-[10px] text-[#5b6b7b] mt-0.5">Notice & files auto-delete after these days.</p>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Notice Content *</label>
                      <textarea aria-label="Notice Content"
                        required
                        rows={4}
                        placeholder="Write the details here..."
                        value={noticeForm.content}
                        onChange={(e) => setNoticeForm({ ...noticeForm, content: e.target.value })}
                        className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"
                      />
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[#e3e7e7] pt-3">
                      <button
                        type="button"
                        onClick={() => setShowAddNoticeModal(false)}
                        className="rounded-xl border border-[#e3e7e7] bg-white px-4 py-2 text-xs font-semibold text-[#5b6b7b]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creatingNotice}
                        className="rounded-xl bg-[#2a5cac] px-4 py-2 text-xs font-semibold text-white hover:bg-[#234c91] transition shadow-sm disabled:opacity-50"
                      >
                        {creatingNotice ? 'Publishing...' : 'Publish Update'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* TEACHER ASSIGNMENTS TAB */}
            {activeTab === 'teacherAssignments' && (() => {
              const filteredTeachers = teachers.filter(t => 
                t.name?.toLowerCase().includes(assignSearchQuery.toLowerCase()) ||
                t.employeeId?.toLowerCase().includes(assignSearchQuery.toLowerCase()) ||
                t.department?.toLowerCase().includes(assignSearchQuery.toLowerCase())
              );

              const handleOpenAssignModal = (teacher) => {
                setAssigningTeacher(teacher);
                const initialAssignments = {};
                if (teacher.assignedSubjectStandards) {
                  teacher.assignedSubjectStandards.forEach(ass => {
                    initialAssignments[ass.subjectId?._id || ass.subjectId] = ass.standards || [];
                  });
                }
                setTempAssignments(initialAssignments);
                setShowAssignModal(true);
              };

              return (
                <div className="space-y-6">
                  {/* Header Card */}
                  <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm flex justify-between items-center flex-wrap gap-4">
                    <div>
                      <h2 className="text-xl font-bold text-[#1b2837]">Teacher Assignments</h2>
                      <p className="text-sm text-[#5b6b7b]">Manage teacher subject and standard assignments. Divisions are automatically balanced based on workload.</p>
                    </div>
                  </div>

                  {/* Search Bar */}
                  <div className="flex gap-4 items-center bg-[#ffffff] border border-[#e3e7e7] px-4 py-3 rounded-2xl max-w-md shadow-sm">
                    <Search className="h-5 w-5 text-[#5b6b7b]" />
                    <input
                      type="text"
                      placeholder="Search teachers by name, employee ID, or department..."
                      value={assignSearchQuery}
                      onChange={(e) => setAssignSearchQuery(e.target.value)}
                      className="w-full bg-transparent text-sm text-[#1b2837] outline-none placeholder-[#5b6b7b]/60"
                    />
                  </div>

                  {/* Teachers Grid */}
                  <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    {filteredTeachers.map(teacher => (
                      <div key={teacher._id} className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm space-y-4 hover:shadow-md transition flex flex-col justify-between">
                        <div className="space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl bg-[#2a5cac] text-white flex items-center justify-center font-black text-sm shrink-0">
                              {teacher.name?.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase() || '?'}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-base font-bold text-[#1b2837] truncate">{teacher.name}</h3>
                              <p className="text-xs text-[#5b6b7b]">ID: {teacher.employeeId || 'N/A'} • {teacher.department || 'General'}</p>
                            </div>
                          </div>

                          {/* Active Assignments list */}
                          <div className="border-t border-[#e3e7e7]/40 pt-3 space-y-2">
                            <p className="text-[10px] font-bold text-[#5b6b7b] uppercase tracking-wider">Assigned Subjects & Standards</p>
                            {teacher.assignedSubjectStandards && teacher.assignedSubjectStandards.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {teacher.assignedSubjectStandards.map(ass => {
                                  const sub = subjects.find(s => s._id === (ass.subjectId?._id || ass.subjectId));
                                  return (
                                    <span key={ass._id || ass.subjectId} className="text-[10px] font-bold bg-[#2a5cac]/10 text-[#2a5cac] px-2 py-0.5 rounded-full flex items-center gap-1">
                                      {sub?.name || 'Subject'}: {ass.standards?.join(', ')}
                                    </span>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-xs text-[#5b6b7b] italic">No active assignments</p>
                            )}

                            {/* Dynamically Allocated Divisions list */}
                            <p className="text-[10px] font-bold text-[#5b6b7b] uppercase tracking-wider pt-1">Allocated Divisions (Auto-Balanced)</p>
                            {teacher.subjectClassAssignments && teacher.subjectClassAssignments.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {teacher.subjectClassAssignments.map(ass => {
                                  const sub = subjects.find(s => s._id === (ass.subjectId?._id || ass.subjectId));
                                  const cls = classes.find(c => c._id === (ass.classId?._id || ass.classId));
                                  return (
                                    <span key={ass._id} className="text-[9px] font-semibold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                                      {sub?.name || 'Sub'} ({cls?.standard}{cls?.division})
                                    </span>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-xs text-[#5b6b7b] italic">No allocated divisions</p>
                            )}
                          </div>
                        </div>

                        <button
                          onClick={() => handleOpenAssignModal(teacher)}
                          className="w-full mt-4 rounded-xl border border-[#2a5cac] px-4 py-2 text-xs font-bold text-[#2a5cac] hover:bg-[#2a5cac] hover:text-white transition duration-200"
                        >
                          Assign Subjects & Standards
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* TIMETABLE TAB */}
            {activeTab === 'timetable' && (() => {
              const createdStds = [...new Set(classes.map(c => c.standard))].sort(sortStandards);
              const daysOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
              
              return (
                <div className="space-y-6 font-medium">
                  {/* Header Card */}
                  <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm flex justify-between items-center flex-wrap gap-4">
                    <div>
                      <h2 className="text-xl font-bold text-[#1b2837]">Timetable Manager</h2>
                      <p className="text-sm text-[#5b6b7b]">Configure school timings, breaks, and auto-generate class timetables with a single click.</p>
                    </div>
                  </div>

                  <div className="grid gap-6 lg:grid-cols-2">
                    {/* TIMING CONFIGURATION CARD */}
                    <div className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm space-y-4">
                      <h3 className="text-lg font-bold text-[#1b2837]">1. School Timings & Breaks</h3>
                      <form onSubmit={handleSaveTimetableConfig} className="space-y-4 font-semibold">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-[#3b4a5c] mb-1">School Start Time</label>
                            <input aria-label="School Start Time"
                              type="time"
                              required
                              value={timetableConfig.schoolStartTime}
                              onChange={(e) => setTimetableConfig({ ...timetableConfig, schoolStartTime: e.target.value })}
                              className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none font-bold text-[#1b2837]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-[#3b4a5c] mb-1">School End Time</label>
                            <input aria-label="School End Time"
                              type="time"
                              required
                              value={timetableConfig.schoolEndTime}
                              onChange={(e) => setTimetableConfig({ ...timetableConfig, schoolEndTime: e.target.value })}
                              className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none font-bold text-[#1b2837]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Lecture Duration (mins)</label>
                            <input aria-label="Lecture Duration (mins)"
                              type="number"
                              required
                              min="10"
                              max="180"
                              value={timetableConfig.lectureDurationMinutes}
                              onChange={(e) => setTimetableConfig({ ...timetableConfig, lectureDurationMinutes: Number(e.target.value) })}
                              className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none font-bold text-[#1b2837]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Academic Year</label>
                            <input aria-label="Academic Year"
                              type="text"
                              required
                              value={timetableConfig.academicYear}
                              onChange={(e) => setTimetableConfig({ ...timetableConfig, academicYear: e.target.value })}
                              className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none font-bold text-[#1b2837]"
                            />
                          </div>
                        </div>

                        {/* Working Days */}
                        <div>
                          <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Working Days</label>
                          <div className="flex flex-wrap gap-3">
                            {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(day => {
                              const isChecked = timetableConfig.workingDays?.includes(day);
                              return (
                                <label key={day} className="flex items-center gap-1.5 text-xs text-[#3b4a5c] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      const nextDays = e.target.checked
                                        ? [...(timetableConfig.workingDays || []), day]
                                        : (timetableConfig.workingDays || []).filter(d => d !== day);
                                      setTimetableConfig({ ...timetableConfig, workingDays: nextDays });
                                    }}
                                    className="rounded border-[#e3e7e7] text-[#2a5cac] focus:ring-[#2a5cac]"
                                  />
                                  {day}
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        {/* Breaks list */}
                        <div className="border-t border-[#e3e7e7]/50 pt-4 space-y-3">
                          <h4 className="text-xs font-bold text-[#3b4a5c] uppercase tracking-wider">Breaks Configuration</h4>
                          
                          {/* List of existing breaks */}
                          {timetableConfig.breaks && timetableConfig.breaks.length > 0 ? (
                            <div className="space-y-2">
                              {timetableConfig.breaks.map((br, idx) => (
                                <div key={idx} className="flex items-center justify-between bg-white border border-[#e3e7e7]/60 p-2.5 rounded-xl text-xs">
                                  <div>
                                    <span className="font-bold text-[#1b2837]">{br.name}</span>
                                    <span className="text-[#5b6b7b] ml-2">({br.startTime} - {br.endTime})</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updatedBreaks = timetableConfig.breaks.filter((_, i) => i !== idx);
                                      setTimetableConfig({ ...timetableConfig, breaks: updatedBreaks });
                                    }}
                                    className="text-rose-500 hover:text-rose-700 font-bold"
                                  >
                                    Remove
                                  </button>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-[#5b6b7b] italic">No breaks configured yet. Specify breaks below.</p>
                          )}

                          {/* Add New Break Fields */}
                          <div className="bg-[#f7f6f2] p-3 rounded-xl border border-[#e3e7e7] space-y-2">
                            <p className="text-xs font-bold text-[#2a5cac]">Add Custom Break Slot</p>
                            <div className="grid grid-cols-3 gap-2">
                              <input
                                type="text"
                                placeholder="Break Name (e.g. Lunch)"
                                value={newBreak.name}
                                onChange={(e) => setNewBreak({ ...newBreak, name: e.target.value })}
                                className="col-span-1 rounded-lg border border-[#e3e7e7] bg-white px-2 py-1.5 text-xs outline-none"
                              />
                              <input
                                type="time"
                                value={newBreak.startTime}
                                onChange={(e) => setNewBreak({ ...newBreak, startTime: e.target.value })}
                                className="col-span-1 rounded-lg border border-[#e3e7e7] bg-white px-2 py-1.5 text-xs outline-none"
                              />
                              <input
                                type="time"
                                value={newBreak.endTime}
                                onChange={(e) => setNewBreak({ ...newBreak, endTime: e.target.value })}
                                className="col-span-1 rounded-lg border border-[#e3e7e7] bg-white px-2 py-1.5 text-xs outline-none"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (!newBreak.startTime || !newBreak.endTime) {
                                  toast.error('Please specify start and end times for the break.');
                                  return;
                                }
                                const updatedBreaks = [...(timetableConfig.breaks || []), { ...newBreak }];
                                setTimetableConfig({ ...timetableConfig, breaks: updatedBreaks });
                                setNewBreak({ name: 'Short Break', startTime: '', endTime: '' });
                              }}
                              className="w-full text-center text-xs font-bold bg-[#2a5cac]/10 text-[#2a5cac] py-1.5 rounded-lg border border-[#2a5cac]/20 hover:bg-[#2a5cac]/20 transition animate-pulse"
                            >
                              + Add to Breaks
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={isSavingConfig}
                          className="w-full py-2.5 rounded-xl bg-[#2a5cac] text-white text-xs font-bold hover:bg-[#234c91] transition duration-200 disabled:opacity-50"
                        >
                          {isSavingConfig ? 'Saving Settings...' : 'Save Timing Configuration'}
                        </button>
                      </form>
                    </div>

                    {/* TIMETABLE GENERATION & GENERATOR CARD */}
                    <div className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-6 shadow-sm space-y-4">
                      <h3 className="text-lg font-bold text-[#1b2837]">2. Auto-Generate Timetable</h3>
                      <p className="text-xs text-[#3b4a5c] leading-relaxed">
                        Our algorithm automatically constructs a clash-free schedule. It respects subject weightages, assigned teachers' schedules, break times, and total standard lectures configured under Manage Subjects.
                      </p>
                      
                      <div className="bg-[#f7f6f2] p-4 rounded-xl border border-[#e3e7e7] space-y-3">
                        <button
                          type="button"
                          onClick={handleGenerateTimetable}
                          disabled={isGeneratingTimetable}
                          className="w-full py-3 rounded-xl bg-[#2a5cac] text-white text-sm font-black tracking-wide shadow-md hover:bg-[#234c91] transition duration-200 disabled:opacity-50"
                        >
                          {isGeneratingTimetable ? 'Generating Clash-Free Schedule...' : '⚡ One-Click Generate All Timetables'}
                        </button>
                      </div>

                      {/* View generated timetable info placeholder */}
                      <div className="border-t border-[#e3e7e7]/50 pt-3 space-y-1 no-print">
                        <p className="text-[11px] text-[#5b6b7b] italic font-semibold">
                          * Both Student and Teacher View timetables are generated instantly in one single click and displayed below.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* DISPLAY TIMETABLES (STUDENT & TEACHER VIEWS) */}
                  {allTimetables.length === 0 ? (
                    <div className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-8 text-center text-[#5b6b7b] italic text-sm shadow-sm">
                      No timetables have been auto-generated yet. Please configure school timings, breaks, and click "⚡ One-Click Generate All Timetables" above to schedule classes conflict-free.
                    </div>
                  ) : (
                    timetableTabMode === null ? (
                      <div className="grid gap-6 md:grid-cols-2 pt-4">
                        {/* Student Timetables Card */}
                        <button
                          type="button"
                          onClick={() => setTimetableTabMode('student')}
                          className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-8 text-left shadow-sm hover:shadow-md hover:scale-[1.01] transition duration-200 group flex items-start gap-5"
                        >
                          <div className="p-4 bg-[#2a5cac]/10 text-[#2a5cac] rounded-2xl group-hover:bg-[#2a5cac] group-hover:text-white transition duration-200">
                            <GraduationCap className="h-8 w-8" />
                          </div>
                          <div className="space-y-1.5">
                            <h4 className="text-lg font-bold text-[#1b2837]">Student View (All Timetables)</h4>
                            <p className="text-xs text-[#5b6b7b] leading-relaxed">
                              View and print complete weekly timetable schedules for all standard-wise class division groups.
                            </p>
                          </div>
                        </button>

                        {/* Teacher Timetables Card */}
                        <button
                          type="button"
                          onClick={() => setTimetableTabMode('teacher')}
                          className="rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-8 text-left shadow-sm hover:shadow-md hover:scale-[1.01] transition duration-200 group flex items-start gap-5"
                        >
                          <div className="p-4 bg-[#2a5cac]/10 text-[#2a5cac] rounded-2xl group-hover:bg-[#2a5cac] group-hover:text-white transition duration-200">
                            <Users className="h-8 w-8" />
                          </div>
                          <div className="space-y-1.5">
                            <h4 className="text-lg font-bold text-[#1b2837]">Teacher View (All Schedules)</h4>
                            <p className="text-xs text-[#5b6b7b] leading-relaxed">
                              Inspect weekly teaching rosters, periods, and class division schedules for all teaching staff.
                            </p>
                          </div>
                        </button>
                      </div>
                    ) : (() => {
                      const toMin = (hhmm) => {
                        const [h, m] = hhmm.split(':').map(Number);
                        return h * 60 + m;
                      };

                      return (
                        <div className="space-y-6">
                          <div className="flex justify-between items-center no-print">
                            <button
                              type="button"
                              onClick={() => setTimetableTabMode(null)}
                              className="px-3.5 py-2 bg-white border border-[#e3e7e7] text-[#2a5cac] rounded-xl text-xs font-bold shadow-xs hover:bg-[#f7f6f2] transition flex items-center gap-1.5"
                            >
                              ⬅️ Back
                            </button>
                          </div>

                          {timetableTabMode === 'student' ? (
                            /* 1. STUDENT VIEW (CLASS DIVISION WISE GRIDS) */
                            <div className="space-y-4">
                              <div className="border-b border-[#e3e7e7] pb-2 no-print">
                                <h3 className="text-lg font-bold text-[#1b2837]">Class Division Timetables (Student View)</h3>
                                <p className="text-xs text-[#5b6b7b]">Weekly class division grids (Days vs Time Slots)</p>
                              </div>

                              <div className="grid gap-6 md:grid-cols-2">
                                {classes.map(cls => {
                                  const classTTs = allTimetables.filter(t => t.classId?._id?.toString() === cls._id.toString() || t.classId?.toString() === cls._id.toString());
                                  const slotsSet = new Set();
                                  classTTs.forEach(t => t.slots?.forEach(s => slotsSet.add(`${s.startTime} - ${s.endTime}`)));
                                  const classTimeSlots = [...slotsSet].sort((a, b) => toMin(a.split(' - ')[0]) - toMin(b.split(' - ')[0]));

                                  if (classTimeSlots.length === 0) return null;

                                  const cellContent = (day, slot) => {
                                    const tday = classTTs.find(t => t.dayOfWeek?.toLowerCase() === day.toLowerCase());
                                    if (!tday || !tday.slots) return null;
                                    const match = tday.slots.find(s => `${s.startTime} - ${s.endTime}` === slot);
                                    if (!match) return null;
                                    if (match.isBreak) {
                                      return (
                                        <div className="p-1.5 bg-[#eef2f8]/40 border border-dashed border-[#2a5cac]/40 rounded-xl text-center text-[9px] text-[#5b6b7b] font-extrabold select-none">
                                          ☕ {match.breakName || 'Break'}
                                        </div>
                                      );
                                    }
                                    return (
                                      <div className="p-1.5 bg-[#f7f6f2] border border-[#e3e7e7] rounded-xl text-center shadow-xs">
                                        <p className="font-bold text-[#1b2837] text-[11px] leading-tight">{match.subjectId?.name || 'Subject'}</p>
                                        <p className="text-[9px] text-[#5b6b7b] mt-0.5 font-semibold">{match.teacherId?.name || 'Teacher'}</p>
                                      </div>
                                    );
                                  };

                                  const cardId = `print-student-class-${cls._id}`;

                                  return (
                                    <div key={cls._id} id={cardId} className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-5 shadow-xs space-y-3 overflow-x-auto print-card">
                                      <div className="flex justify-between items-center border-b border-[#e3e7e7]/35 pb-1.5 no-print">
                                        <span className="text-xs font-bold text-[#2a5cac]">Std {cls.standard} ({cls.division})</span>
                                        <button
                                          type="button"
                                          onClick={() => setTtEditClassId(ttEditClassId === cls._id ? null : cls._id)}
                                          className={`px-2.5 py-1 rounded-lg text-[9px] font-bold shadow-xs transition flex items-center gap-1 no-print ${ttEditClassId === cls._id ? 'bg-[#d9826a] text-[#2b1510] hover:bg-[#a2543f]' : 'bg-white border border-[#2a5cac] text-[#2a5cac] hover:bg-[#f7f6f2]'}`}
                                        >
                                          <span>{ttEditClassId === cls._id ? '✅' : '✏️'}</span>
                                          <span>{ttEditClassId === cls._id ? 'Done editing' : 'Edit timetable'}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => printSpecificTimetable(cardId)}
                                          className="px-2.5 py-1 bg-[#2a5cac] text-white rounded-lg text-[9px] font-bold shadow-xs hover:bg-[#234c91] transition flex items-center gap-1 no-print"
                                        >
                                          📥 Print / PDF
                                        </button>
                                      </div>

                                      <div className="hidden print:block mb-4 text-center">
                                        <h1 className="text-xl font-black text-[#1b2837]">{schoolName || 'School Hub'}</h1>
                                        <h2 className="text-md font-bold text-[#2a5cac]">Class Timetable — Std {cls.standard} ({cls.division})</h2>
                                        <p className="text-[10px] text-[#5b6b7b]">Academic Year: 2026-2027</p>
                                      </div>

                                      {ttEditClassId === cls._id && (
                                        <p className="text-[11px] font-semibold text-[#8a4636] bg-[#fbf0ec] border border-[#ecc7b9] rounded-lg px-3 py-1.5 no-print">
                                          Click any period to change its subject or teacher, or to make it free.
                                        </p>
                                      )}
                                      <div className="min-w-full overflow-x-auto border border-[#e3e7e7] rounded-xl bg-white shadow-2xs">
                                        <table className="w-full text-left border-collapse text-xs min-w-[500px]">
                                          <thead>
                                            <tr className="bg-[#f7f6f2] border-b border-[#e3e7e7]">
                                              <th className="p-2.5 font-bold text-[#3b4a5c] border-r border-[#e3e7e7] w-24 bg-[#f7f6f2]">
                                                Day / Time
                                              </th>
                                              {classTimeSlots.map(slot => (
                                                <th key={slot} className="p-2.5 font-bold text-[#3b4a5c] text-center border-r border-[#e3e7e7]/40 last:border-r-0">
                                                  {slot}
                                                </th>
                                              ))}
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {daysOrder.map((day, dayIdx) => (
                                              <tr key={day} className="border-b border-[#e3e7e7]/45 last:border-b-0 hover:bg-[#ffffff]/45 transition">
                                                <td className="p-2.5 font-bold text-[#2a5cac] border-r border-[#e3e7e7] bg-[#f7f6f2]">
                                                  {day}
                                                </td>
                                                {classTimeSlots.map(slot => {
                                                  const breakMatch = (() => {
                                                    for (const t of classTTs) {
                                                      const match = t.slots?.find(s => `${s.startTime} - ${s.endTime}` === slot);
                                                      if (match && match.isBreak) return match;
                                                    }
                                                    return null;
                                                  })();

                                                  if (breakMatch) {
                                                    if (dayIdx !== 0) return null;
                                                    return (
                                                      <td key={slot} rowSpan={daysOrder.length} className="p-2 border-r border-[#e3e7e7]/40 last:border-r-0 min-w-[70px] bg-[#eef2f8]/30 text-center font-extrabold text-[#5b6b7b] align-middle select-none">
                                                        <div className="flex flex-col items-center justify-center space-y-1 py-4">
                                                          <span>☕</span>
                                                          <span className="uppercase tracking-widest text-[9px] font-black" style={{ writingMode: 'vertical-rl', textOrientation: 'upright' }}>
                                                            {breakMatch.breakName || 'BREAK'}
                                                          </span>
                                                        </div>
                                                      </td>
                                                    );
                                                  }

                                                  const cell = cellContent(day, slot);
                                                  const isEditing = ttEditClassId === cls._id;
                                                  const tdayForCell = classTTs.find(t => t.dayOfWeek?.toLowerCase() === day.toLowerCase());
                                                  const slotMatch = tdayForCell?.slots?.find(sl => `${sl.startTime} - ${sl.endTime}` === slot);
                                                  const cellBody = cell || (
                                                    <div className="p-1 bg-[#f7f6f2] border border-dashed border-[#e3e7e7] rounded-lg text-center text-[9px] text-[#5b6b7b] font-bold">
                                                      Free Period
                                                    </div>
                                                  );
                                                  return (
                                                    <td key={slot} className="p-1 border-r border-[#e3e7e7]/40 last:border-r-0 min-w-[100px]">
                                                      {isEditing ? (
                                                        <button
                                                          type="button"
                                                          onClick={() => openTimetableCell(cls, day, slot, slotMatch)}
                                                          className="w-full rounded-xl ring-1 ring-transparent hover:ring-2 hover:ring-[#d9826a] focus:ring-2 focus:ring-[#d9826a] outline-none cursor-pointer transition"
                                                          title="Edit this period"
                                                        >
                                                          {cellBody}
                                                        </button>
                                                      ) : cellBody}
                                                    </td>
                                                  );
                                                })}
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            /* 2. TEACHER VIEW (TEACHER SCHEDULE GRIDS) */
                            <div className="space-y-4">
                              <div className="border-b border-[#e3e7e7] pb-2 no-print">
                                <h3 className="text-lg font-bold text-[#1b2837]">Teacher Schedules (Teacher View)</h3>
                                <p className="text-xs text-[#5b6b7b]">Weekly schedules for all teachers (Days vs Time Slots)</p>
                              </div>

                              <div className="grid gap-6 md:grid-cols-2">
                                {teachers.map(teacher => {
                                  const slotsSet = new Set();
                                  allTimetables.forEach(t => t.slots?.forEach(s => {
                                    if (s.startTime && s.endTime) {
                                      if (s.isBreak || (s.teacherId?._id?.toString() === teacher._id.toString() || s.teacherId?.toString() === teacher._id.toString())) {
                                        slotsSet.add(`${s.startTime} - ${s.endTime}`);
                                      }
                                    }
                                  }));
                                  const teacherTimeSlots = [...slotsSet].sort((a, b) => toMin(a.split(' - ')[0]) - toMin(b.split(' - ')[0]));

                                  if (teacherTimeSlots.length === 0) return null;

                                  const cellContent = (day, slot) => {
                                    // 1. Check if it is a break
                                    for (const t of allTimetables) {
                                      if (t.dayOfWeek?.toLowerCase() === day.toLowerCase()) {
                                        const foundBreak = t.slots?.find(s => `${s.startTime} - ${s.endTime}` === slot && s.isBreak);
                                        if (foundBreak) {
                                          return (
                                            <div className="p-1.5 bg-[#eef2f8]/40 border border-dashed border-[#2a5cac]/40 rounded-xl text-center text-[9px] text-[#5b6b7b] font-extrabold select-none">
                                              ☕ {foundBreak.breakName || 'Break'}
                                            </div>
                                          );
                                        }
                                      }
                                    }

                                    let match = null;
                                    let className = '';
                                    for (const t of allTimetables) {
                                      if (t.dayOfWeek?.toLowerCase() === day.toLowerCase()) {
                                        const found = t.slots?.find(s => 
                                          `${s.startTime} - ${s.endTime}` === slot && 
                                          (s.teacherId?._id?.toString() === teacher._id.toString() || s.teacherId?.toString() === teacher._id.toString())
                                        );
                                        if (found) {
                                          match = found;
                                          className = t.classId ? `Std ${t.classId.standard} (${t.classId.division})` : 'Class';
                                          break;
                                        }
                                      }
                                    }
                                    if (!match) return null;
                                    return (
                                      <div className="p-1.5 bg-[#2a5cac]/5 border border-[#2a5cac]/10 rounded-xl text-center shadow-xs">
                                        <p className="font-bold text-[#2a5cac] text-[11px] leading-tight">{match.subjectId?.name || 'Subject'}</p>
                                        <p className="text-[9px] text-[#5b6b7b] mt-0.5 font-bold">{className}</p>
                                      </div>
                                    );
                                  };

                                  const cardId = `print-teacher-${teacher._id}`;

                                  return (
                                    <div key={teacher._id} id={cardId} className="rounded-3xl border border-[#e3e7e7] bg-[#ffffff] p-5 shadow-xs space-y-3 overflow-x-auto print-card">
                                      <div className="flex justify-between items-center border-b border-[#e3e7e7]/35 pb-1.5 no-print">
                                        <span className="text-xs font-bold text-[#2a5cac]">{teacher.name}</span>
                                        <button
                                          type="button"
                                          onClick={() => printSpecificTimetable(cardId)}
                                          className="px-2.5 py-1 bg-[#2a5cac] text-white rounded-lg text-[9px] font-bold shadow-xs hover:bg-[#234c91] transition flex items-center gap-1 no-print"
                                        >
                                          📥 Print / PDF
                                        </button>
                                      </div>

                                      <div className="hidden print:block mb-4 text-center">
                                        <h1 className="text-xl font-black text-[#1b2837]">{schoolName || 'School Hub'}</h1>
                                        <h2 className="text-md font-bold text-[#2a5cac]">Teacher Schedule — {teacher.name}</h2>
                                        <p className="text-[10px] text-[#5b6b7b]">Employee ID: {teacher.employeeId || ''} | Dept: {teacher.department || ''}</p>
                                      </div>

                                      <div className="min-w-full overflow-x-auto border border-[#e3e7e7] rounded-xl bg-white shadow-2xs">
                                        <table className="w-full text-left border-collapse text-xs min-w-[500px]">
                                          <thead>
                                            <tr className="bg-[#f7f6f2] border-b border-[#e3e7e7]">
                                              <th className="p-2.5 font-bold text-[#3b4a5c] border-r border-[#e3e7e7] w-24 bg-[#f7f6f2]">
                                                Day / Time
                                              </th>
                                              {teacherTimeSlots.map(slot => (
                                                <th key={slot} className="p-2.5 font-bold text-[#3b4a5c] text-center border-r border-[#e3e7e7]/40 last:border-r-0">
                                                  {slot}
                                                </th>
                                              ))}
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {daysOrder.map((day, dayIdx) => (
                                              <tr key={day} className="border-b border-[#e3e7e7]/45 last:border-b-0 hover:bg-[#ffffff]/45 transition">
                                                <td className="p-2.5 font-bold text-[#2a5cac] border-r border-[#e3e7e7] bg-[#f7f6f2]">
                                                  {day}
                                                </td>
                                                {teacherTimeSlots.map(slot => {
                                                  const breakMatch = (() => {
                                                    for (const t of allTimetables) {
                                                      const match = t.slots?.find(s => `${s.startTime} - ${s.endTime}` === slot);
                                                      if (match && match.isBreak) return match;
                                                    }
                                                    return null;
                                                  })();

                                                  if (breakMatch) {
                                                    if (dayIdx !== 0) return null;
                                                    return (
                                                      <td key={slot} rowSpan={daysOrder.length} className="p-2 border-r border-[#e3e7e7]/40 last:border-r-0 min-w-[70px] bg-[#eef2f8]/30 text-center font-extrabold text-[#5b6b7b] align-middle select-none">
                                                        <div className="flex flex-col items-center justify-center space-y-1 py-4">
                                                          <span>☕</span>
                                                          <span className="uppercase tracking-widest text-[9px] font-black" style={{ writingMode: 'vertical-rl', textOrientation: 'upright' }}>
                                                            {breakMatch.breakName || 'BREAK'}
                                                          </span>
                                                        </div>
                                                      </td>
                                                    );
                                                  }

                                                  const cell = cellContent(day, slot);
                                                  return (
                                                    <td key={slot} className="p-1 border-r border-[#e3e7e7]/40 last:border-r-0 min-w-[100px]">
                                                      {cell || (
                                                        <div className="p-1 bg-[#f7f6f2] border border-dashed border-[#e3e7e7] rounded-lg text-center text-[9px] text-[#5b6b7b] font-bold">
                                                          Free Period
                                                        </div>
                                                      )}
                                                    </td>
                                                  );
                                                })}
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )}
                  {/* EDIT ONE PERIOD */}
                  {ttEditCell && (
                    <div className="!m-0 fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 no-print">
                      <div className="w-full max-w-md bg-[#ffffff] rounded-2xl border border-[#e3e7e7] p-6 shadow-2xl space-y-4">
                        <div>
                          <h3 className="text-lg font-black text-[#1b2837]">Edit period</h3>
                          <p className="text-xs text-[#5b6b7b] font-semibold">{ttEditCell.className} · {ttEditCell.day} · {ttEditCell.slot}</p>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-[#3b4a5c]">Subject</label>
                          <select aria-label="Subject"
                            value={ttEditCell.subjectId}
                            onChange={(e) => pickTimetableSubject(e.target.value)}
                            className="w-full rounded-xl border border-[#e3e7e7] bg-white px-3 py-2.5 text-sm font-semibold text-[#1b2837] outline-none focus:border-[#2a5cac]"
                          >
                            <option value="">Select subject</option>
                            {subjects.map(sub => <option key={sub._id} value={sub._id}>{sub.name}</option>)}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-[#3b4a5c]">Teacher</label>
                          <select aria-label="Teacher"
                            value={ttEditCell.teacherId}
                            onChange={(e) => setTtEditCell({ ...ttEditCell, teacherId: e.target.value, clash: null })}
                            className="w-full rounded-xl border border-[#e3e7e7] bg-white px-3 py-2.5 text-sm font-semibold text-[#1b2837] outline-none focus:border-[#2a5cac]"
                          >
                            <option value="">Select teacher</option>
                            {teachers.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-[#3b4a5c]">Room (optional)</label>
                          {ttRooms.length ? (
                            <select
                              value={ttEditCell.room}
                              onChange={(e) => setTtEditCell({ ...ttEditCell, room: e.target.value, clash: null })}
                              className="w-full rounded-xl border border-[#e3e7e7] bg-white px-3 py-2.5 text-sm font-semibold text-[#1b2837] outline-none focus:border-[#2a5cac]"
                            >
                              <option value="">No room</option>
                              {ttEditCell.room && !ttRooms.some((r) => r.name === ttEditCell.room) && <option value={ttEditCell.room}>{ttEditCell.room} (not on the room list)</option>}
                              {ttRooms.map((r) => <option key={r._id} value={r.name}>{r.name} · {r.kind} · {r.capacity} seats</option>)}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={ttEditCell.room}
                              onChange={(e) => setTtEditCell({ ...ttEditCell, room: e.target.value })}
                              placeholder="e.g. Room 5"
                              className="w-full rounded-xl border border-[#e3e7e7] bg-white px-3 py-2.5 text-sm font-semibold text-[#1b2837] outline-none focus:border-[#2a5cac]"
                            />
                          )}
                        </div>

                        {ttEditCell.clash && (
                          <div className="rounded-xl border border-[#ecc7b9] bg-[#fbf0ec] p-3 space-y-2">
                            <p className="text-xs font-bold text-[#8a4636]"><span>⚠️</span> {ttEditCell.clash}</p>
                            {ttEditCell.hardClash ? <p className="text-xs text-[#8a4636]">A room cannot be used twice. Choose another room.</p> : <button
                              type="button"
                              disabled={ttSaving}
                              onClick={() => saveTimetableCell({ force: true })}
                              className="px-3 py-1.5 rounded-lg bg-[#d9826a] text-[#2b1510] text-xs font-bold hover:bg-[#a2543f] transition disabled:opacity-60"
                            >
                              Save anyway
                            </button>}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2 justify-between pt-1">
                          {ttEditCell.hasLesson ? (
                            <button
                              type="button"
                              disabled={ttSaving}
                              onClick={() => saveTimetableCell({ clear: true })}
                              className="px-4 py-2 rounded-xl border border-[#e3b4ac] text-[#a3382a] text-sm font-bold hover:bg-[#fbe9e6] transition disabled:opacity-60"
                            >
                              Make free
                            </button>
                          ) : <span />}
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setTtEditCell(null)}
                              className="px-4 py-2 rounded-xl border border-[#e3e7e7] text-[#3b4a5c] text-sm font-bold hover:bg-[#f7f6f2] transition"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={ttSaving}
                              onClick={() => saveTimetableCell()}
                              className="px-4 py-2 rounded-xl bg-[#2a5cac] text-white text-sm font-bold hover:bg-[#234c91] transition disabled:opacity-60"
                            >
                              {ttSaving ? 'Saving...' : 'Save period'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}

        {/* --- ADD TEACHER MODAL --- */}
        {showAddTeacherModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
            <div className="w-full max-w-4xl bg-[#ffffff] rounded-2xl border border-[#e3e7e7] p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b border-[#e3e7e7] pb-4">
                <div>
                  <h2 className="text-2xl font-black text-[#1b2837]">{editingTeacherId ? 'Edit Teacher Details' : 'Add New Teacher'}</h2>
                  <p className="text-sm text-[#5b6b7b]">Provide detailed professional, contact, payroll and qualification data.</p>
                </div>
                <button onClick={() => setShowAddTeacherModal(false)} className="p-2 text-[#5b6b7b] hover:bg-[#f7f6f2] rounded-full transition">
                  <X className="h-6 w-6" />
                </button>
              </div>

              {/* Form Tabs */}
              <div className="flex border-b border-[#e3e7e7] gap-4 overflow-x-auto pb-2">
                {[
                  ['basic', 'Basic Info'],
                  ['contact', 'Contact'],
                  ['professional', 'Professional'],
                  ['qualifications', 'Qualifications'],
                  ['payroll', 'Payroll'],
                  ['documents', 'Documents'],
                ].map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTeacherModalTab(tab)}
                    className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap rounded-xl transition ${teacherModalTab === tab ? 'bg-[#2a5cac] text-white' : 'text-[#5b6b7b] hover:bg-[#f7f6f2]'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleTeacherSubmit} className="space-y-6">
                
                {/* TAB 1: BASIC INFORMATION */}
                {teacherModalTab === 'basic' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Full Name (Display Name) *</label>
                      <input aria-label="Full Name (Display Name)" type="text" required value={teacherForm.name} onChange={(e) => setTeacherForm({...teacherForm, name: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Employee ID / Staff Code</label>
                      <input aria-label="Employee ID / Staff Code" type="text" value={teacherForm.employeeId} onChange={(e) => setTeacherForm({...teacherForm, employeeId: e.target.value, staffCode: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">First Name</label>
                      <input aria-label="First Name" type="text" value={teacherForm.firstName} onChange={(e) => setTeacherForm({...teacherForm, firstName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Middle Name</label>
                      <input aria-label="Middle Name" type="text" value={teacherForm.middleName} onChange={(e) => setTeacherForm({...teacherForm, middleName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Last Name</label>
                      <input aria-label="Last Name" type="text" value={teacherForm.lastName} onChange={(e) => setTeacherForm({...teacherForm, lastName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Gender</label>
                      <select aria-label="Gender" value={teacherForm.gender} onChange={(e) => setTeacherForm({...teacherForm, gender: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none">
                        <option>Male</option>
                        <option>Female</option>
                        <option>Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Date of Birth</label>
                      <input aria-label="Date of Birth" type="date" value={teacherForm.dateOfBirth} onChange={(e) => setTeacherForm({...teacherForm, dateOfBirth: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Blood Group</label>
                      <input aria-label="Blood Group" type="text" placeholder="e.g. O+" value={teacherForm.bloodGroup} onChange={(e) => setTeacherForm({...teacherForm, bloodGroup: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">B-Form / CNIC No. (Optional)</label>
                      <input aria-label="B-Form / CNIC No." type="text" value={teacherForm.cnicNumber} onChange={(e) => setTeacherForm({...teacherForm, cnicNumber: e.target.value})} placeholder="35202-1234567-1" maxLength={15} inputMode="numeric" className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">NTN (Optional)</label>
                      <input aria-label="NTN" type="text" value={teacherForm.ntnNumber} onChange={(e) => setTeacherForm({...teacherForm, ntnNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Nationality</label>
                      <input aria-label="Nationality" type="text" value={teacherForm.nationality} onChange={(e) => setTeacherForm({...teacherForm, nationality: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Marital Status</label>
                      <select aria-label="Marital Status" value={teacherForm.maritalStatus} onChange={(e) => setTeacherForm({...teacherForm, maritalStatus: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none">
                        <option>Single</option>
                        <option>Married</option>
                        <option>Divorced</option>
                        <option>Widowed</option>
                      </select>
                    </div>
                    <div className="border-t border-[#e3e7e7] col-span-2 pt-4">
                      <h4 className="text-sm font-bold text-[#1b2837] mb-3">Login Credentials</h4>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Email / Username *</label>
                      <input aria-label="Email / Username" type="email" required value={teacherForm.email} onChange={(e) => setTeacherForm({...teacherForm, email: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Password *</label>
                      <input aria-label="Password" type="password" required={!editingTeacherId} placeholder={editingTeacherId ? "Leave blank to keep current" : "At least 6 characters"} value={teacherForm.password} onChange={(e) => setTeacherForm({...teacherForm, password: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      <div className="mt-1.5 space-y-1 text-[10px]">
                        <p className="font-semibold text-[#3b4a5c]">Password requirements:</p>
                        <div className="grid grid-cols-2 gap-1 mt-0.5">
                          <div className="flex items-center gap-1">
                            <span className={`inline-block h-1.5 w-1.5 rounded-full ${(teacherForm.password || '').length >= 6 ? 'bg-green-500' : 'bg-red-500'}`} />
                            <span className={(teacherForm.password || '').length >= 6 ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>Min 6 characters</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className={`inline-block h-1.5 w-1.5 rounded-full ${/[A-Z]/.test(teacherForm.password || '') ? 'bg-green-500' : 'bg-red-500'}`} />
                            <span className={/[A-Z]/.test(teacherForm.password || '') ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>1 capital letter</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className={`inline-block h-1.5 w-1.5 rounded-full ${/[0-9]/.test(teacherForm.password || '') ? 'bg-green-500' : 'bg-red-500'}`} />
                            <span className={/[0-9]/.test(teacherForm.password || '') ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>1 number</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className={`inline-block h-1.5 w-1.5 rounded-full ${/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(teacherForm.password || '') ? 'bg-green-500' : 'bg-red-500'}`} />
                            <span className={/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(teacherForm.password || '') ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>1 special character</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: CONTACT INFORMATION */}
                {teacherModalTab === 'contact' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Mobile Number *</label>
                      <input aria-label="Mobile Number" type="tel" required value={teacherForm.phone} onChange={(e) => setTeacherForm({...teacherForm, phone: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Alternate Mobile Number</label>
                      <input aria-label="Alternate Mobile Number" type="tel" value={teacherForm.alternateMobileNumber} onChange={(e) => setTeacherForm({...teacherForm, alternateMobileNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Emergency Contact Number</label>
                      <input aria-label="Emergency Contact Number" type="tel" value={teacherForm.emergencyContactNumber} onChange={(e) => setTeacherForm({...teacherForm, emergencyContactNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Postal Code</label>
                      <input aria-label="Postal Code" type="text" value={teacherForm.postalCode} onChange={(e) => setTeacherForm({...teacherForm, postalCode: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Current Address</label>
                      <textarea aria-label="Current Address" value={teacherForm.currentAddress} onChange={(e) => setTeacherForm({...teacherForm, currentAddress: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none h-16" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Permanent Address</label>
                      <textarea aria-label="Permanent Address" value={teacherForm.permanentAddress} onChange={(e) => setTeacherForm({...teacherForm, permanentAddress: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none h-16" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">City</label>
                      <input aria-label="City" type="text" value={teacherForm.city} onChange={(e) => setTeacherForm({...teacherForm, city: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Province</label>
                      <select aria-label="Province" value={teacherForm.province || ''} onChange={(e) => setTeacherForm({...teacherForm, province: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"><option value="">Select province</option>{PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}</select>
                    </div>
                  </div>
                )}

                {/* TAB 3: PROFESSIONAL INFORMATION */}
                {teacherModalTab === 'professional' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Designation</label>
                      <input aria-label="Designation" type="text" placeholder="e.g. Senior Lecturer" value={teacherForm.designation} onChange={(e) => setTeacherForm({...teacherForm, designation: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Department</label>
                      <input aria-label="Department" type="text" placeholder="e.g. Mathematics" value={teacherForm.department} onChange={(e) => setTeacherForm({...teacherForm, department: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Joining Date</label>
                      <input aria-label="Joining Date" type="date" value={teacherForm.joiningDate} onChange={(e) => setTeacherForm({...teacherForm, joiningDate: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Employment Type</label>
                      <select aria-label="Employment Type" value={teacherForm.employmentType} onChange={(e) => setTeacherForm({...teacherForm, employmentType: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none">
                        <option>Full-Time</option>
                        <option>Part-Time</option>
                        <option>Contract</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Experience (Years)</label>
                      <input aria-label="Experience (Years)" type="number" value={teacherForm.experience} onChange={(e) => setTeacherForm({...teacherForm, experience: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Previous School</label>
                      <input aria-label="Previous School" type="text" value={teacherForm.previousSchool} onChange={(e) => setTeacherForm({...teacherForm, previousSchool: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Employee Status</label>
                      <select aria-label="Employee Status" value={teacherForm.employeeStatus} onChange={(e) => setTeacherForm({...teacherForm, employeeStatus: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none">
                        <option>Active</option>
                        <option>On Leave</option>
                        <option>Resigned</option>
                        <option>Retired</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Reporting To</label>
                      <input aria-label="Reporting To" type="text" placeholder="e.g. Principal" value={teacherForm.reportingTo} onChange={(e) => setTeacherForm({...teacherForm, reportingTo: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div className="border-t border-[#e3e7e7] col-span-2 pt-4">
                      <h4 className="text-sm font-bold text-[#1b2837] mb-3">Class Teacher Assignment</h4>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" id="isClassTeacher" checked={teacherForm.isClassTeacher} onChange={(e) => setTeacherForm({...teacherForm, isClassTeacher: e.target.checked})} className="rounded border-[#e3e7e7]" />
                      <label htmlFor="isClassTeacher" className="text-xs font-bold text-[#3b4a5c]">Is Class Teacher?</label>
                    </div>
                    {teacherForm.isClassTeacher && (
                      <div className="col-span-2 grid grid-cols-2 gap-4 bg-[#f7f6f2]/50 p-4 rounded-2xl border border-[#e3e7e7]">
                        <div className="col-span-2">
                          <h5 className="text-xs font-bold text-[#2a5cac]">Assign Class by Std & Division</h5>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Standard *</label>
                          <select aria-label="Standard"
                            required
                            value={teacherForm.classTeacherStandard || ''}
                            onChange={(e) => {
                              const std = e.target.value;
                              setTeacherForm({
                                ...teacherForm,
                                classTeacherStandard: std,
                                classTeacherDivision: '',
                                classTeacherOf: ''
                              });
                            }}
                            className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none focus:bg-white"
                          >
                            <option value="">-- Select Standard --</option>
                            {[...new Set(classes.map(c => c.standard))].sort(sortStandards).map(std => (
                              <option key={std} value={std}>{std}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Division *</label>
                          <select aria-label="Division"
                            required
                            disabled={!teacherForm.classTeacherStandard}
                            value={teacherForm.classTeacherDivision || ''}
                            onChange={(e) => {
                              const div = e.target.value;
                              setTeacherForm({
                                ...teacherForm,
                                classTeacherDivision: div
                              });
                              handleStdDivChange(teacherForm.classTeacherStandard, div);
                            }}
                            className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none focus:bg-white disabled:opacity-50"
                          >
                            <option value="">-- Select Division --</option>
                            {teacherForm.classTeacherStandard && classes
                              .filter(c => c.standard === teacherForm.classTeacherStandard)
                              .map(c => c.division)
                              .sort()
                              .map(div => (
                                <option key={div} value={div}>{div}</option>
                              ))
                            }
                          </select>
                        </div>
                        <p className="col-span-2 text-xs text-[#5b6b7b] italic">
                          Type any Standard and Division. The system will automatically link or create this Class.
                        </p>
                      </div>
                    )}

                  </div>
                )}

                {/* TAB 4: ACADEMIC QUALIFICATIONS */}
                {teacherModalTab === 'qualifications' && (
                  <div className="space-y-4">
                    <p className="text-xs text-[#5b6b7b]">Provide university, graduation year, and GPA/percentage for each applicable degree.</p>
                    <div className="overflow-x-auto rounded-2xl border border-[#e3e7e7]">
                      <table className="w-full text-left text-sm text-[#3b4a5c]">
                        <thead className="bg-[#f7f6f2] text-xs font-bold uppercase text-[#1b2837]">
                          <tr>
                            <th className="px-4 py-3">Degree</th>
                            <th className="px-4 py-3">University</th>
                            <th className="px-4 py-3">Year</th>
                            <th className="px-4 py-3">Percentage/CGPA</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e3e7e7]">
                          {teacherForm.qualifications.map((q, idx) => (
                            <tr key={q.degree}>
                              <td className="px-4 py-2 font-semibold">{q.degree}</td>
                              <td className="px-4 py-2">
                                <input 
                                  type="text" 
                                  placeholder="University Name" 
                                  value={q.university} 
                                  onChange={(e) => {
                                    const newQuals = [...teacherForm.qualifications];
                                    newQuals[idx].university = e.target.value;
                                    setTeacherForm({...teacherForm, qualifications: newQuals});
                                  }}
                                  className="w-full rounded-lg border border-[#e3e7e7] bg-[#f7f6f2] px-2 py-1 text-xs outline-none"
                                />
                              </td>
                              <td className="px-4 py-2">
                                <input 
                                  type="text" 
                                  placeholder="Year" 
                                  value={q.year} 
                                  onChange={(e) => {
                                    const newQuals = [...teacherForm.qualifications];
                                    newQuals[idx].year = e.target.value;
                                    setTeacherForm({...teacherForm, qualifications: newQuals});
                                  }}
                                  className="w-full rounded-lg border border-[#e3e7e7] bg-[#f7f6f2] px-2 py-1 text-xs outline-none"
                                />
                              </td>
                              <td className="px-4 py-2">
                                  <input 
                                  type="text" 
                                  placeholder="Percentage/CGPA" 
                                  value={q.percentageCGPA} 
                                  onChange={(e) => {
                                    const newQuals = [...teacherForm.qualifications];
                                    newQuals[idx].percentageCGPA = e.target.value;
                                    setTeacherForm({...teacherForm, qualifications: newQuals});
                                  }}
                                  className="w-full rounded-lg border border-[#e3e7e7] bg-[#f7f6f2] px-2 py-1 text-xs outline-none"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* TAB 5: SALARY / PAYROLL */}
                {teacherModalTab === 'payroll' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Basic Salary</label>
                      <input aria-label="Basic Salary" type="number" value={teacherForm.basicSalary} onChange={(e) => setTeacherForm({...teacherForm, basicSalary: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">HRA</label>
                      <input aria-label="HRA" type="number" value={teacherForm.hra} onChange={(e) => setTeacherForm({...teacherForm, hra: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">DA</label>
                      <input aria-label="DA" type="number" value={teacherForm.da} onChange={(e) => setTeacherForm({...teacherForm, da: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Other Allowances</label>
                      <input aria-label="Other Allowances" type="number" value={teacherForm.otherAllowances} onChange={(e) => setTeacherForm({...teacherForm, otherAllowances: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Deductions</label>
                      <input aria-label="Deductions" type="number" value={teacherForm.deductions} onChange={(e) => setTeacherForm({...teacherForm, deductions: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">PF</label>
                      <input aria-label="PF" type="number" value={teacherForm.pf} onChange={(e) => setTeacherForm({...teacherForm, pf: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Tax</label>
                      <input aria-label="Tax" type="number" value={teacherForm.tax} onChange={(e) => setTeacherForm({...teacherForm, tax: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Bank Name</label>
                      <input aria-label="Bank Name" type="text" value={teacherForm.bankName} onChange={(e) => setTeacherForm({...teacherForm, bankName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Account Number</label>
                      <input aria-label="Account Number" type="text" value={teacherForm.accountNumber} onChange={(e) => setTeacherForm({...teacherForm, accountNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">IFSC Code</label>
                      <input aria-label="IFSC Code" type="text" value={teacherForm.ifscCode} onChange={(e) => setTeacherForm({...teacherForm, ifscCode: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                  </div>
                )}

                {/* TAB 6: DOCUMENTS */}
                {teacherModalTab === 'documents' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">CNIC Copy (PDF / Image)</label>
                      <input aria-label="CNIC Copy (PDF / Image)" 
                        type="file" 
                        onChange={(e) => handleFileUpload(e, 'docCnicCopy')} 
                        className="w-full text-xs text-[#3b4a5c] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#2a5cac] file:text-white hover:file:bg-[#234c91]" 
                      />
                      {uploadingField === 'docCnicCopy' && <p className="text-xs text-amber-600 mt-1">Uploading...</p>}
                      {teacherForm.docCnicCopy && (
                        <p className="text-xs text-green-600 mt-1">
                          ✓ File uploaded: <a href={teacherForm.docCnicCopy} target="_blank" rel="noopener noreferrer" className="underline font-semibold">View document</a>
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">NTN Certificate (PDF / Image)</label>
                      <input aria-label="NTN Certificate (PDF / Image)" 
                        type="file" 
                        onChange={(e) => handleFileUpload(e, 'docNtnCertificate')} 
                        className="w-full text-xs text-[#3b4a5c] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#2a5cac] file:text-white hover:file:bg-[#234c91]" 
                      />
                      {uploadingField === 'docNtnCertificate' && <p className="text-xs text-amber-600 mt-1">Uploading...</p>}
                      {teacherForm.docNtnCertificate && (
                        <p className="text-xs text-green-600 mt-1">
                          ✓ File uploaded: <a href={teacherForm.docNtnCertificate} target="_blank" rel="noopener noreferrer" className="underline font-semibold">View document</a>
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Degree Certificates (PDF / Image)</label>
                      <input aria-label="Degree Certificates (PDF / Image)" 
                        type="file" 
                        onChange={(e) => handleFileUpload(e, 'docDegreeCertificates')} 
                        className="w-full text-xs text-[#3b4a5c] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#2a5cac] file:text-white hover:file:bg-[#234c91]" 
                      />
                      {uploadingField === 'docDegreeCertificates' && <p className="text-xs text-amber-600 mt-1">Uploading...</p>}
                      {teacherForm.docDegreeCertificates && (
                        <p className="text-xs text-green-600 mt-1">
                          ✓ File uploaded: <a href={teacherForm.docDegreeCertificates} target="_blank" rel="noopener noreferrer" className="underline font-semibold">View document</a>
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Resume (PDF / DOC)</label>
                      <input aria-label="Resume (PDF / DOC)" 
                        type="file" 
                        onChange={(e) => handleFileUpload(e, 'docResume')} 
                        className="w-full text-xs text-[#3b4a5c] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#2a5cac] file:text-white hover:file:bg-[#234c91]" 
                      />
                      {uploadingField === 'docResume' && <p className="text-xs text-amber-600 mt-1">Uploading...</p>}
                      {teacherForm.docResume && (
                        <p className="text-xs text-green-600 mt-1">
                          ✓ File uploaded: <a href={teacherForm.docResume} target="_blank" rel="noopener noreferrer" className="underline font-semibold">View document</a>
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 7: ASSIGN SUBJECTS */}
                {teacherModalTab === 'subjects' && (() => {
                  // Compute age from DOB
                  const dob = teacherForm.dateOfBirth ? new Date(teacherForm.dateOfBirth) : null;
                  const age = dob ? Math.floor((Date.now() - dob.getTime()) / (1000 * 60 * 60 * 24 * 365.25)) : null;

                  // All unique standards from subjects
                  const stdList = [...new Set(
                    subjects.flatMap(s => s.standard ? s.standard.split(',').map(x => x.trim()) : [])
                  )].sort(sortStandards);

                  return (
                    <div className="space-y-5">
                      {/* Teacher summary card */}
                      <div className="flex items-center gap-4 p-4 bg-white border border-[#e3e7e7] rounded-2xl">
                        <div className="h-12 w-12 rounded-2xl bg-[#2a5cac] flex items-center justify-center text-white font-black text-lg shrink-0">
                          {teacherForm.name?.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase() || '?'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-black text-[#1b2837] text-base truncate">{teacherForm.name || 'Teacher Name'}</p>
                          <div className="flex gap-3 flex-wrap mt-0.5">
                            <span className="text-[10px] font-bold text-[#5b6b7b] bg-[#2a5cac]/10 px-2 py-0.5 rounded-full">
                              {teacherForm.gender || 'Gender N/A'}
                            </span>
                            {age !== null && (
                              <span className="text-[10px] font-bold text-[#5b6b7b] bg-[#2a5cac]/10 px-2 py-0.5 rounded-full">
                                Age: {age} yrs
                              </span>
                            )}
                            <span className="text-[10px] font-bold text-[#5b6b7b] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                              {teacherForm.subjectIds?.length || 0} subject{teacherForm.subjectIds?.length !== 1 ? 's' : ''} assigned
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Subjects grouped by standard */}
                      {stdList.length === 0 ? (
                        <p className="text-xs text-[#5b6b7b] italic text-center py-8">No subjects configured yet. Add subjects in the Manage Subjects section first.</p>
                      ) : (
                        <div className="space-y-4">
                          {stdList.map(std => {
                            const stdSubjects = subjects.filter(s =>
                              s.standard && s.standard.split(',').map(x => x.trim()).includes(std)
                            );
                            const allChecked = stdSubjects.every(s => teacherForm.subjectIds?.includes(s._id));
                            const someChecked = stdSubjects.some(s => teacherForm.subjectIds?.includes(s._id));

                            return (
                              <div key={std} className="rounded-2xl border border-[#e3e7e7] bg-white overflow-hidden">
                                {/* Standard header with select-all */}
                                <div className="flex items-center gap-3 px-4 py-3 bg-[#2a5cac]/5 border-b border-[#e3e7e7]">
                                  <input
                                    type="checkbox"
                                    id={`std-all-${std}`}
                                    checked={allChecked}
                                    ref={el => { if (el) el.indeterminate = someChecked && !allChecked; }}
                                    onChange={e => {
                                      const ids = stdSubjects.map(s => s._id);
                                      if (e.target.checked) {
                                        setTeacherForm(prev => ({ ...prev, subjectIds: [...new Set([...(prev.subjectIds || []), ...ids])] }));
                                      } else {
                                        setTeacherForm(prev => ({ ...prev, subjectIds: (prev.subjectIds || []).filter(id => !ids.includes(id)) }));
                                      }
                                    }}
                                    className="h-4 w-4 accent-[#2a5cac] cursor-pointer"
                                  />
                                  <label htmlFor={`std-all-${std}`} className="font-black text-[#1b2837] text-sm cursor-pointer">
                                    {std.match(/^\d+$/) ? `Standard ${std}` : std}
                                  </label>
                                  <span className="ml-auto text-[10px] text-[#5b6b7b]">{stdSubjects.length} subject{stdSubjects.length !== 1 ? 's' : ''}</span>
                                </div>

                                {/* Subject checkboxes */}
                                <div className="p-3 grid gap-2 sm:grid-cols-2">
                                  {stdSubjects.map(sub => {
                                    const checked = teacherForm.subjectIds?.includes(sub._id);
                                    return (
                                      <label
                                        key={sub._id}
                                        htmlFor={`sub-${sub._id}`}
                                        className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition ${checked ? 'border-[#2a5cac] bg-[#2a5cac]/5' : 'border-[#e3e7e7]/60 hover:border-[#2a5cac]/40'}`}
                                      >
                                        <input
                                          type="checkbox"
                                          id={`sub-${sub._id}`}
                                          checked={checked}
                                          onChange={e => {
                                            if (e.target.checked) {
                                              setTeacherForm(prev => ({ ...prev, subjectIds: [...(prev.subjectIds || []), sub._id] }));
                                            } else {
                                              setTeacherForm(prev => ({ ...prev, subjectIds: (prev.subjectIds || []).filter(id => id !== sub._id) }));
                                            }
                                          }}
                                          className="h-4 w-4 accent-[#2a5cac] shrink-0"
                                        />
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold text-[#1b2837] truncate">{sub.name}</p>
                                          {sub.code && <p className="text-[10px] text-[#5b6b7b]">{sub.code}</p>}
                                        </div>
                                        {checked && <span className="ml-auto text-emerald-600 text-[10px] font-bold shrink-0">✓</span>}
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Selected summary */}
                      {(teacherForm.subjectIds?.length || 0) > 0 && (
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                          <p className="text-[10px] font-bold text-emerald-700 uppercase mb-2">Assigned Subjects ({teacherForm.subjectIds.length})</p>
                          <div className="flex flex-wrap gap-1.5">
                            {teacherForm.subjectIds.map(id => {
                              const sub = subjects.find(s => s._id === id);
                              return sub ? (
                                <span key={id} className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white border border-emerald-300 text-emerald-700">
                                  {sub.name}
                                </span>
                              ) : null;
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}


                <div className="flex justify-end gap-2 border-t border-[#e3e7e7] pt-4">
                  <button type="button" onClick={() => setShowAddTeacherModal(false)} className="rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-4 py-2 text-sm font-semibold text-[#5b6b7b] hover:bg-[#f7f6f2] transition">
                    Cancel
                  </button>
                  <button type="submit" className="rounded-xl bg-[#2a5cac] px-4 py-2 text-sm font-semibold text-white hover:bg-[#234c91] transition">
                    {editingTeacherId ? 'Update Teacher' : 'Save Teacher'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* --- ASSIGN SUBJECTS MODAL --- */}
        {showAssignSubjectsModal && assignSubjectsTeacher && (() => {
          const t = assignSubjectsTeacher;
          const dob = t.dateOfBirth ? new Date(t.dateOfBirth) : null;
          const age = dob ? Math.floor((Date.now() - dob.getTime()) / (1000 * 60 * 60 * 24 * 365.25)) : null;
          const stdList = [...new Set(
            subjects.flatMap(s => s.standard ? s.standard.split(',').map(x => x.trim()) : [])
          )].sort(sortStandards);

          const handleSave = async () => {
            try {
              setSavingSubjects(true);
              await apiClient.put(`/teachers/${t._id}`, { subjectIds: assignSubjectsIds });
              toast.success(`Subjects assigned to ${t.name}!`);
              setShowAssignSubjectsModal(false);
              setAssignSubjectsTeacher(null);
              fetchData();
            } catch (err) {
              toast.error(err.response?.data?.message || 'Failed to assign subjects');
            } finally {
              setSavingSubjects(false);
            }
          };

          return (
            <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4">
              <div className="w-full max-w-lg rounded-2xl border border-[#e3e7e7] bg-[#ffffff] shadow-2xl flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-[#e3e7e7] px-6 py-4 shrink-0">
                  <h3 className="text-lg font-black text-[#1b2837]">📚 Assign Subjects</h3>
                  <button onClick={() => { setShowAssignSubjectsModal(false); setAssignSubjectsTeacher(null); }} className="rounded-full p-1.5 text-[#5b6b7b] hover:bg-[#f7f6f2]">
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Teacher info card */}
                <div className="px-6 pt-5 shrink-0">
                  <div className="flex items-center gap-4 p-4 bg-white border border-[#e3e7e7] rounded-2xl">
                    <div className="h-12 w-12 rounded-2xl bg-[#2a5cac] flex items-center justify-center text-white font-black text-lg shrink-0">
                      {t.name?.split(' ').map(n => n[0]).join('').slice(0,2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-black text-[#1b2837] text-base truncate">{t.name}</p>
                      <div className="flex gap-2 flex-wrap mt-1">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2a5cac]/10 text-[#2a5cac]">
                          {t.gender || 'Gender N/A'}
                        </span>
                        {age !== null && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2a5cac]/10 text-[#2a5cac]">
                            Age {age} yrs
                          </span>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                          {assignSubjectsIds.length} subject{assignSubjectsIds.length !== 1 ? 's' : ''} selected
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Subject list scrollable */}
                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                  {stdList.length === 0 ? (
                    <p className="text-xs text-[#5b6b7b] italic text-center py-8">No subjects configured. Add subjects in Manage Subjects first.</p>
                  ) : stdList.map(std => {
                    const stdSubjects = subjects.filter(s =>
                      s.standard && s.standard.split(',').map(x => x.trim()).includes(std)
                    );
                    const allChecked = stdSubjects.every(s => assignSubjectsIds.includes(s._id));
                    const someChecked = stdSubjects.some(s => assignSubjectsIds.includes(s._id));

                    return (
                      <div key={std} className="rounded-2xl border border-[#e3e7e7] bg-white overflow-hidden">
                        {/* Standard row with select all */}
                        <div className="flex items-center gap-3 px-4 py-3 bg-[#2a5cac]/5 border-b border-[#e3e7e7]">
                          <input
                            type="checkbox"
                            id={`asgn-std-${std}`}
                            checked={allChecked}
                            ref={el => { if (el) el.indeterminate = someChecked && !allChecked; }}
                            onChange={e => {
                              const ids = stdSubjects.map(s => s._id);
                              if (e.target.checked) {
                                setAssignSubjectsIds(prev => [...new Set([...prev, ...ids])]);
                              } else {
                                setAssignSubjectsIds(prev => prev.filter(id => !ids.includes(id)));
                              }
                            }}
                            className="h-4 w-4 accent-[#2a5cac] cursor-pointer"
                          />
                          <label htmlFor={`asgn-std-${std}`} className="font-black text-[#1b2837] text-sm cursor-pointer flex-1">
                            {std.match(/^\d+$/) ? `Standard ${std}` : std}
                          </label>
                          <span className="text-[10px] text-[#5b6b7b]">{stdSubjects.length} subject{stdSubjects.length !== 1 ? 's' : ''}</span>
                        </div>

                        {/* Subjects */}
                        <div className="p-3 grid gap-2 sm:grid-cols-2">
                          {stdSubjects.map(sub => {
                            const checked = assignSubjectsIds.includes(sub._id);
                            return (
                              <label
                                key={sub._id}
                                htmlFor={`asgn-sub-${sub._id}`}
                                className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition ${checked ? 'border-[#2a5cac] bg-[#2a5cac]/5' : 'border-[#e3e7e7]/60 hover:border-[#2a5cac]/40'}`}
                              >
                                <input
                                  type="checkbox"
                                  id={`asgn-sub-${sub._id}`}
                                  checked={checked}
                                  onChange={e => {
                                    if (e.target.checked) {
                                      setAssignSubjectsIds(prev => [...prev, sub._id]);
                                    } else {
                                      setAssignSubjectsIds(prev => prev.filter(id => id !== sub._id));
                                    }
                                  }}
                                  className="h-4 w-4 accent-[#2a5cac] shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold text-[#1b2837] truncate">{sub.name}</p>
                                  {sub.code && <p className="text-[10px] text-[#5b6b7b]">{sub.code}</p>}
                                </div>
                                {checked && <span className="text-emerald-600 text-[10px] font-bold shrink-0">✓</span>}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {/* Selected chips summary */}
                  {assignSubjectsIds.length > 0 && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                      <p className="text-[10px] font-bold text-emerald-700 uppercase mb-2">Assigned ({assignSubjectsIds.length})</p>
                      <div className="flex flex-wrap gap-1.5">
                        {assignSubjectsIds.map(id => {
                          const sub = subjects.find(s => s._id === id);
                          return sub ? (
                            <span key={id} className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white border border-emerald-300 text-emerald-700">
                              {sub.name}
                            </span>
                          ) : null;
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-3 border-t border-[#e3e7e7] px-6 py-4 shrink-0">
                  <button
                    type="button"
                    onClick={() => { setShowAssignSubjectsModal(false); setAssignSubjectsTeacher(null); }}
                    className="rounded-xl border border-[#e3e7e7] bg-white px-5 py-2 text-sm font-bold text-[#2a5cac] hover:bg-[#2a5cac]/10 transition"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={savingSubjects}
                    className="rounded-xl bg-[#2a5cac] px-6 py-2 text-sm font-bold text-white hover:bg-[#234c91] transition disabled:opacity-50"
                  >
                    {savingSubjects ? 'Saving...' : 'Save Assignment'}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* --- ADD STUDENT MODAL --- */}
        {showAddStudentModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
            <div className="w-full max-w-4xl bg-[#ffffff] rounded-2xl border border-[#e3e7e7] p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b border-[#e3e7e7] pb-4">
                <div>
                  <h2 className="text-2xl font-black text-[#1b2837]">{editingStudentId ? 'Edit Student Details' : 'Add New Student'}</h2>
                  <p className="text-sm text-[#5b6b7b]">Register student details, login info, and upload supporting documents.</p>
                </div>
                <button onClick={() => setShowAddStudentModal(false)} className="p-2 text-[#5b6b7b] hover:bg-[#f7f6f2] rounded-full transition">
                  <X className="h-6 w-6" />
                </button>
              </div>

              {/* Form Tabs */}
              <div className="flex border-b border-[#e3e7e7] gap-4 overflow-x-auto pb-2">
                {[
                  ['basic', 'Basic Info'],
                  ['contact', 'Contact'],
                  ['parent', 'Parents/Guardian'],
                  ['academic', 'Academic'],
                  ['health', 'Health & Bus'],
                  ['library', 'Library & Login'],
                  ['documents', 'Documents'],
                ].map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStudentModalTab(tab)}
                    className={`px-3 py-1.5 text-xs font-bold whitespace-nowrap rounded-xl transition ${studentModalTab === tab ? 'bg-[#2a5cac] text-white' : 'text-[#5b6b7b] hover:bg-[#f7f6f2]'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleStudentSubmit} className="space-y-6">
                
                {/* TAB 1: BASIC INFORMATION */}
                {studentModalTab === 'basic' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Full Display Name *</label>
                      <input aria-label="Full Display Name" type="text" required value={studentForm.name} onChange={(e) => setStudentForm({...studentForm, name: e.target.value, fullName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Admission Number</label>
                      <input aria-label="Admission Number" type="text" value={studentForm.admissionNumber || ''} onChange={(e) => setStudentForm({...studentForm, admissionNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Roll Number</label>
                      <input aria-label="Roll Number" type="text" value={studentForm.rollNumber} onChange={(e) => setStudentForm({...studentForm, rollNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">First Name</label>
                      <input aria-label="First Name" type="text" value={studentForm.firstName || ''} onChange={(e) => setStudentForm({...studentForm, firstName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Middle Name</label>
                      <input aria-label="Middle Name" type="text" value={studentForm.middleName || ''} onChange={(e) => setStudentForm({...studentForm, middleName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Last Name</label>
                      <input aria-label="Last Name" type="text" value={studentForm.lastName || ''} onChange={(e) => setStudentForm({...studentForm, lastName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Gender</label>
                      <select aria-label="Gender" value={studentForm.gender} onChange={(e) => setStudentForm({...studentForm, gender: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none">
                        <option>Male</option>
                        <option>Female</option>
                        <option>Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Date of Birth</label>
                      <input aria-label="Date of Birth" type="date" value={studentForm.dateOfBirth || ''} onChange={(e) => setStudentForm({...studentForm, dateOfBirth: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Blood Group</label>
                      <input aria-label="Blood Group" type="text" value={studentForm.bloodGroup || ''} onChange={(e) => setStudentForm({...studentForm, bloodGroup: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" placeholder="e.g. O+" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">B-Form / CNIC No. (Optional)</label>
                      <input aria-label="B-Form / CNIC No." type="text" value={studentForm.cnicNumber || ''} onChange={(e) => setStudentForm({...studentForm, cnicNumber: e.target.value})} placeholder="35202-1234567-1" maxLength={15} inputMode="numeric" className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Nationality</label>
                      <input aria-label="Nationality" type="text" value={studentForm.nationality || ''} onChange={(e) => setStudentForm({...studentForm, nationality: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Religion (Optional)</label>
                      <input aria-label="Religion" type="text" value={studentForm.religion || ''} onChange={(e) => setStudentForm({...studentForm, religion: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Mother Language (Optional)</label>
                      <input aria-label="Mother Language" type="text" value={studentForm.motherTongue || ''} onChange={(e) => setStudentForm({...studentForm, motherTongue: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Student Photo (PDF / Image)</label>
                      <input aria-label="Student Photo (PDF / Image)" 
                        type="file" 
                        onChange={(e) => handleFileUpload(e, 'photo', 'student')} 
                        className="w-full text-xs text-[#3b4a5c] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#2a5cac] file:text-white hover:file:bg-[#234c91]" 
                      />
                      {uploadingField === 'photo' && <p className="text-xs text-amber-600 mt-1">Uploading...</p>}
                      {studentForm.photo && (
                        <p className="text-xs text-green-600 mt-1">
                          ✓ Photo uploaded: <a href={studentForm.photo} target="_blank" rel="noopener noreferrer" className="underline font-semibold">View photo</a>
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 2: CONTACT INFORMATION */}
                {studentModalTab === 'contact' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Mobile Number</label>
                      <input aria-label="Mobile Number" type="tel" value={studentForm.mobileNumber || ''} onChange={(e) => setStudentForm({...studentForm, mobileNumber: e.target.value, phone: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Alternate Mobile Number</label>
                      <input aria-label="Alternate Mobile Number" type="tel" value={studentForm.alternateMobileNumber || ''} onChange={(e) => setStudentForm({...studentForm, alternateMobileNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Email Address</label>
                      <input aria-label="Email Address" type="email" value={studentForm.emailAddress || ''} onChange={(e) => setStudentForm({...studentForm, emailAddress: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">City</label>
                      <input aria-label="City" type="text" value={studentForm.city || ''} onChange={(e) => setStudentForm({...studentForm, city: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Province</label>
                      <select aria-label="Province" value={studentForm.province || ''} onChange={(e) => setStudentForm({...studentForm, province: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none"><option value="">Select province</option>{PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}</select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Country</label>
                      <input aria-label="Country" type="text" value={studentForm.country || ''} onChange={(e) => setStudentForm({...studentForm, country: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Postal Code</label>
                      <input aria-label="Postal Code" type="text" value={studentForm.postalCode || ''} onChange={(e) => setStudentForm({...studentForm, postalCode: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Current Address</label>
                      <textarea aria-label="Current Address" value={studentForm.currentAddress || ''} onChange={(e) => setStudentForm({...studentForm, currentAddress: e.target.value})} rows={2} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Permanent Address</label>
                      <textarea aria-label="Permanent Address" value={studentForm.permanentAddress || ''} onChange={(e) => setStudentForm({...studentForm, permanentAddress: e.target.value})} rows={2} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                  </div>
                )}

                {/* TAB 3: PARENT/GUARDIAN DETAILS */}
                {studentModalTab === 'parent' && (
                  <div className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2 border-b border-[#e3e7e7]/50 pb-4">
                      <h4 className="col-span-2 font-bold text-[#2a5cac] text-sm">Father Details</h4>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Father Name</label>
                        <input aria-label="Father Name" type="text" value={studentForm.fatherName || ''} onChange={(e) => setStudentForm({...studentForm, fatherName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Occupation</label>
                        <input aria-label="Occupation" type="text" value={studentForm.fatherOccupation || ''} onChange={(e) => setStudentForm({...studentForm, fatherOccupation: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Mobile Number</label>
                        <input aria-label="Mobile Number" type="tel" value={studentForm.fatherMobileNumber || ''} onChange={(e) => setStudentForm({...studentForm, fatherMobileNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Email</label>
                        <input aria-label="Email" type="email" value={studentForm.fatherEmail || ''} onChange={(e) => setStudentForm({...studentForm, fatherEmail: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 border-b border-[#e3e7e7]/50 pb-4">
                      <h4 className="col-span-2 font-bold text-[#2a5cac] text-sm">Mother Details</h4>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Mother Name</label>
                        <input aria-label="Mother Name" type="text" value={studentForm.motherName || ''} onChange={(e) => setStudentForm({...studentForm, motherName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Occupation</label>
                        <input aria-label="Occupation" type="text" value={studentForm.motherOccupation || ''} onChange={(e) => setStudentForm({...studentForm, motherOccupation: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Mobile Number</label>
                        <input aria-label="Mobile Number" type="tel" value={studentForm.motherMobileNumber || ''} onChange={(e) => setStudentForm({...studentForm, motherMobileNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Email</label>
                        <input aria-label="Email" type="email" value={studentForm.motherEmail || ''} onChange={(e) => setStudentForm({...studentForm, motherEmail: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <h4 className="col-span-2 font-bold text-[#2a5cac] text-sm">Guardian Details (If different)</h4>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Guardian Name</label>
                        <input aria-label="Guardian Name" type="text" value={studentForm.guardianName || ''} onChange={(e) => setStudentForm({...studentForm, guardianName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Relationship</label>
                        <input aria-label="Relationship" type="text" value={studentForm.guardianRelationship || ''} onChange={(e) => setStudentForm({...studentForm, guardianRelationship: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Mobile Number</label>
                        <input aria-label="Mobile Number" type="tel" value={studentForm.guardianMobileNumber || ''} onChange={(e) => setStudentForm({...studentForm, guardianMobileNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Address</label>
                        <input aria-label="Address" type="text" value={studentForm.guardianAddress || ''} onChange={(e) => setStudentForm({...studentForm, guardianAddress: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: ACADEMIC INFORMATION */}
                {studentModalTab === 'academic' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Standard / Class *</label>
                      <select aria-label="Standard / Class"
                        required
                        value={studentForm.classStandard || ''}
                        onChange={(e) => setStudentForm({ ...studentForm, classStandard: e.target.value, classDivision: '' })}
                        className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none focus:bg-white"
                      >
                        <option value="">-- Select Standard --</option>
                        {[...new Set(classes.map(c => c.standard))].sort(sortStandards).map(std => (
                          <option key={std} value={std}>{std}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Division / Section *</label>
                      <select aria-label="Division / Section"
                        required
                        disabled={!studentForm.classStandard}
                        value={studentForm.classDivision || ''}
                        onChange={(e) => setStudentForm({ ...studentForm, classDivision: e.target.value })}
                        className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none focus:bg-white disabled:opacity-50"
                      >
                        <option value="">-- Select Division --</option>
                        {studentForm.classStandard && classes
                          .filter(c => c.standard === studentForm.classStandard)
                          .map(c => c.division)
                          .sort()
                          .map(div => (
                            <option key={div} value={div}>{div}</option>
                          ))
                        }
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">House (e.g. Red / Blue)</label>
                      <input aria-label="House (e.g. Red / Blue)" type="text" value={studentForm.house || ''} onChange={(e) => setStudentForm({...studentForm, house: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Academic Year</label>
                      <input aria-label="Academic Year" type="text" value={studentForm.academicYear || ''} onChange={(e) => setStudentForm({...studentForm, academicYear: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" placeholder="e.g. 2026-2027" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Admission Date</label>
                      <input aria-label="Admission Date" type="date" value={studentForm.admissionDate || ''} onChange={(e) => setStudentForm({...studentForm, admissionDate: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Previous School (Type prev name or Fresh)</label>
                      <input aria-label="Previous School (Type prev name or Fresh)" type="text" value={studentForm.previousSchool || ''} onChange={(e) => setStudentForm({...studentForm, previousSchool: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Student Status</label>
                      <select aria-label="Student Status" value={studentForm.studentStatus} onChange={(e) => setStudentForm({...studentForm, studentStatus: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none">
                        <option>Active</option>
                        <option>Graduated</option>
                        <option>Transferred</option>
                        <option>Suspended</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Medium</label>
                      <input aria-label="Medium" type="text" value={studentForm.medium || ''} onChange={(e) => setStudentForm({...studentForm, medium: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                    </div>

                    <div className="col-span-2">
                      <label className="block text-xs font-bold text-[#3b4a5c] mb-2">Subjects Enrolled</label>
                      <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-3 border border-[#e3e7e7] bg-[#f7f6f2] rounded-xl">
                        {subjects.length > 0 ? (
                          subjects
                            .filter(sub => !sub.standard || sub.standard === 'All' || !studentForm.classStandard || sub.standard.toLowerCase() === studentForm.classStandard.toLowerCase())
                            .map(sub => (
                            <label key={sub._id} className="flex items-center gap-2 text-xs text-[#3b4a5c] cursor-pointer">
                              <input 
                                type="checkbox" 
                                checked={studentForm.subjectsEnrolled.includes(sub._id)} 
                                onChange={(e) => {
                                  const val = sub._id;
                                  const current = studentForm.subjectsEnrolled;
                                  const nextVal = e.target.checked 
                                    ? [...current, val]
                                    : current.filter(x => x !== val);
                                  setStudentForm({...studentForm, subjectsEnrolled: nextVal});
                                }}
                                className="rounded border-[#e3e7e7]"
                              />
                              {sub.name} ({sub.code})
                            </label>
                          ))
                        ) : (
                          <p className="text-xs text-[#5b6b7b] italic col-span-2">No subjects configured. Add subjects first.</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 5: HEALTH & BUS INFORMATION */}
                {studentModalTab === 'health' && (
                  <div className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2 border-b border-[#e3e7e7]/50 pb-4">
                      <h4 className="col-span-2 font-bold text-[#2a5cac] text-sm">Health Information</h4>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Allergies</label>
                        <input aria-label="Allergies" type="text" value={studentForm.allergies || ''} onChange={(e) => setStudentForm({...studentForm, allergies: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Medical Conditions</label>
                        <input aria-label="Medical Conditions" type="text" value={studentForm.medicalConditions || ''} onChange={(e) => setStudentForm({...studentForm, medicalConditions: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Disability</label>
                        <input aria-label="Disability" type="text" value={studentForm.disability || ''} onChange={(e) => setStudentForm({...studentForm, disability: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Doctor Name</label>
                        <input aria-label="Doctor Name" type="text" value={studentForm.doctorName || ''} onChange={(e) => setStudentForm({...studentForm, doctorName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Medical Notes</label>
                        <input aria-label="Medical Notes" type="text" value={studentForm.medicalNotes || ''} onChange={(e) => setStudentForm({...studentForm, medicalNotes: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div className="col-span-2 grid gap-3 sm:grid-cols-3 bg-[#f7f6f2]/50 p-3 rounded-xl border border-[#e3e7e7]/60">
                        <h5 className="col-span-3 text-xs font-bold text-[#2a5cac]">Emergency Contact Details</h5>
                        <div>
                          <label className="block text-xs text-[#3b4a5c] mb-1">Contact Name</label>
                          <input aria-label="Contact Name" type="text" value={studentForm.emergencyContactName || ''} onChange={(e) => setStudentForm({...studentForm, emergencyContactName: e.target.value})} className="w-full rounded-lg border border-[#e3e7e7] bg-[#f7f6f2] px-2 py-1 text-xs outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs text-[#3b4a5c] mb-1">Relationship</label>
                          <input aria-label="Relationship" type="text" value={studentForm.emergencyContactRelationship || ''} onChange={(e) => setStudentForm({...studentForm, emergencyContactRelationship: e.target.value})} className="w-full rounded-lg border border-[#e3e7e7] bg-[#f7f6f2] px-2 py-1 text-xs outline-none" />
                        </div>
                        <div>
                          <label className="block text-xs text-[#3b4a5c] mb-1">Mobile Number</label>
                          <input aria-label="Mobile Number" type="tel" value={studentForm.emergencyContactMobileNumber || ''} onChange={(e) => setStudentForm({...studentForm, emergencyContactMobileNumber: e.target.value})} className="w-full rounded-lg border border-[#e3e7e7] bg-[#f7f6f2] px-2 py-1 text-xs outline-none" />
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <h4 className="col-span-2 font-bold text-[#2a5cac] text-sm">Transport / School Bus</h4>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Uses School Bus?</label>
                        <select aria-label="Uses School Bus?" value={studentForm.usesSchoolBus} onChange={(e) => setStudentForm({...studentForm, usesSchoolBus: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none">
                          <option>No</option>
                          <option>Yes</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Bus Route</label>
                        <input aria-label="Bus Route" type="text" disabled={studentForm.usesSchoolBus==='No'} value={studentForm.busRoute || ''} onChange={(e) => setStudentForm({...studentForm, busRoute: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none disabled:opacity-50" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Bus Stop</label>
                        <input aria-label="Bus Stop" type="text" disabled={studentForm.usesSchoolBus==='No'} value={studentForm.busStop || ''} onChange={(e) => setStudentForm({...studentForm, busStop: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none disabled:opacity-50" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Bus Number</label>
                        <input aria-label="Bus Number" type="text" disabled={studentForm.usesSchoolBus==='No'} value={studentForm.busNumber || ''} onChange={(e) => setStudentForm({...studentForm, busNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none disabled:opacity-50" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Driver Name</label>
                        <input aria-label="Driver Name" type="text" disabled={studentForm.usesSchoolBus==='No'} value={studentForm.driverName || ''} onChange={(e) => setStudentForm({...studentForm, driverName: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none disabled:opacity-50" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Driver Contact</label>
                        <input aria-label="Driver Contact" type="tel" disabled={studentForm.usesSchoolBus==='No'} value={studentForm.driverContact || ''} onChange={(e) => setStudentForm({...studentForm, driverContact: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none disabled:opacity-50" />
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 6: LIBRARY & LOGIN DETAILS */}
                {studentModalTab === 'library' && (
                  <div className="space-y-6">
                    <div className="grid gap-4 sm:grid-cols-2 border-b border-[#e3e7e7]/50 pb-4">
                      <h4 className="col-span-2 font-bold text-[#2a5cac] text-sm">Library Information</h4>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Library Card Number</label>
                        <input aria-label="Library Card Number" type="text" value={studentForm.libraryCardNumber || ''} onChange={(e) => setStudentForm({...studentForm, libraryCardNumber: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Books Issued</label>
                        <input aria-label="Books Issued" type="number" value={studentForm.booksIssued || 0} onChange={(e) => setStudentForm({...studentForm, booksIssued: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Issue Date</label>
                        <input aria-label="Issue Date" type="date" value={studentForm.issueDate || ''} onChange={(e) => setStudentForm({...studentForm, issueDate: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Return Date</label>
                        <input aria-label="Return Date" type="date" value={studentForm.returnDate || ''} onChange={(e) => setStudentForm({...studentForm, returnDate: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Fine Outstanding</label>
                        <input aria-label="Fine Outstanding" type="number" value={studentForm.fine || 0} onChange={(e) => setStudentForm({...studentForm, fine: Number(e.target.value)})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Book Status</label>
                        <input aria-label="Book Status" type="text" value={studentForm.bookStatus || ''} onChange={(e) => setStudentForm({...studentForm, bookStatus: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" placeholder="e.g. Issued / Returned" />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <h4 className="col-span-2 font-bold text-[#2a5cac] text-sm">Login & Account Details</h4>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Login Email / Username *</label>
                        <input aria-label="Login Email / Username" type="email" required value={studentForm.email} onChange={(e) => setStudentForm({...studentForm, email: e.target.value, username: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Login Password *</label>
                        <input aria-label="Login Password" type="password" required={!editingStudentId} placeholder={editingStudentId ? "Leave blank to keep current" : "At least 6 characters"} value={studentForm.password} onChange={(e) => setStudentForm({...studentForm, password: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none" />
                        <div className="mt-1.5 space-y-1 text-[10px]">
                          <p className="font-semibold text-[#3b4a5c]">Password requirements:</p>
                          <div className="grid grid-cols-2 gap-1 mt-0.5">
                            <div className="flex items-center gap-1">
                              <span className={`inline-block h-1.5 w-1.5 rounded-full ${(studentForm.password || '').length >= 6 ? 'bg-green-500' : 'bg-red-500'}`} />
                              <span className={(studentForm.password || '').length >= 6 ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>Min 6 characters</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className={`inline-block h-1.5 w-1.5 rounded-full ${/[A-Z]/.test(studentForm.password || '') ? 'bg-green-500' : 'bg-red-500'}`} />
                              <span className={/[A-Z]/.test(studentForm.password || '') ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>1 capital letter</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className={`inline-block h-1.5 w-1.5 rounded-full ${/[0-9]/.test(studentForm.password || '') ? 'bg-green-500' : 'bg-red-500'}`} />
                              <span className={/[0-9]/.test(studentForm.password || '') ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>1 number</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className={`inline-block h-1.5 w-1.5 rounded-full ${/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(studentForm.password || '') ? 'bg-green-500' : 'bg-red-500'}`} />
                              <span className={/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(studentForm.password || '') ? 'text-green-700 font-medium' : 'text-red-700 font-medium'}>1 special character</span>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">Account Status</label>
                        <select aria-label="Account Status" value={studentForm.accountStatus} onChange={(e) => setStudentForm({...studentForm, accountStatus: e.target.value})} className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-3 py-2 text-sm outline-none">
                          <option>Active</option>
                          <option>Suspended</option>
                          <option>Inactive</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 7: DOCUMENTS UPLOAD */}
                {studentModalTab === 'documents' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {[
                      ['docBirthCertificate', 'Birth Certificate'],
                      ['docCnicCopy', 'B-Form / CNIC Copy'],
                      ['docPreviousMarksheet', 'Previous Marksheet'],
                      ['docTransferCertificate', 'Transfer Certificate'],
                      ['docLeavingCertificate', 'Leaving Certificate (Optional)'],
                      ['docPassportPhoto', 'Passport Photo'],
                      ['docParentIdProof', 'Parent CNIC Copy'],
                      ['docAddressProof', 'Address Proof'],
                      ['docIncomeCertificate', 'Income Certificate (Optional)'],
                      ['docDomicileCertificate', 'Domicile Certificate (Optional)'],
                    ].map(([fieldName, label]) => (
                      <div key={fieldName} className="p-3 border border-[#e3e7e7]/60 rounded-xl bg-[#f7f6f2]/40">
                        <label className="block text-xs font-bold text-[#3b4a5c] mb-1">{label}</label>
                        <input 
                          type="file" 
                          onChange={(e) => handleFileUpload(e, fieldName, 'student')} 
                          className="w-full text-xs text-[#3b4a5c] file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#2a5cac] file:text-white hover:file:bg-[#234c91] cursor-pointer" 
                        />
                        {uploadingField === fieldName && <p className="text-xs text-amber-600 mt-1">Uploading...</p>}
                        {studentForm[fieldName] && (
                          <p className="text-xs text-green-600 mt-1 font-medium">
                            ✓ Document saved! <a href={studentForm[fieldName]} target="_blank" rel="noopener noreferrer" className="underline font-bold">View Document</a>
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end gap-2 border-t border-[#e3e7e7] pt-4">
                  <button type="button" onClick={() => setShowAddStudentModal(false)} className="rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-4 py-2 text-sm font-semibold text-[#5b6b7b] hover:bg-[#f7f6f2] transition">
                    Cancel
                  </button>
                  <button type="submit" className="rounded-xl bg-[#2a5cac] px-4 py-2 text-sm font-semibold text-white hover:bg-[#234c91] transition">
                    {editingStudentId ? 'Update Student' : 'Save Student'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* --- VIEW STUDENT DETAILS MODAL --- */}
        {showStudentDetailsModal && selectedStudentForDetails && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
            <div className="w-full max-w-4xl bg-[#ffffff] rounded-2xl border border-[#e3e7e7] p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center border-b border-[#e3e7e7] pb-4">
                <div className="flex items-center gap-4">
                  {selectedStudentForDetails.photo ? (
                    <img src={selectedStudentForDetails.photo} alt={selectedStudentForDetails.name} className="h-14 w-14 rounded-2xl object-cover border border-[#e3e7e7]" />
                  ) : (
                    <div className="h-14 w-14 rounded-2xl bg-[#2a5cac]/10 text-[#2a5cac] flex items-center justify-center font-bold text-xl">
                      {selectedStudentForDetails.name?.charAt(0)}
                    </div>
                  )}
                  <div>
                    <h2 className="text-2xl font-black text-[#1b2837]">{selectedStudentForDetails.name}</h2>
                    <p className="text-sm text-[#5b6b7b]">Student ID: <span className="font-semibold">{selectedStudentForDetails.studentId || 'N/A'}</span> | Class: <span className="font-semibold">{selectedStudentForDetails.classId?.standard || 'N/A'} ({selectedStudentForDetails.division || 'N/A'})</span></p>
                  </div>
                </div>
                <button onClick={() => { setShowStudentDetailsModal(false); setSelectedStudentForDetails(null); }} className="p-2 text-[#5b6b7b] hover:bg-[#f7f6f2] rounded-full transition">
                  <X className="h-6 w-6" />
                </button>
              </div>

              {/* Tab Selector */}
              <div className="flex border-b border-[#e3e7e7] gap-4 pb-2">
                {[
                  ['info', 'Basic Info & Parent Details'],
                  ['attendance', 'Attendance & Overrides'],
                  ['fees', 'Fees Installments & Pending Balance'],
                  ['marks', 'Exam Scores & Report Card']
                ].map(([tabId, label]) => (
                  <button
                    key={tabId}
                    onClick={() => {
                      setAdminStudentModalTab(tabId);
                      
                    }}
                    className={`px-4 py-2 text-xs font-black tracking-wide transition-all border-b-2 ${
                      adminStudentModalTab === tabId
                        ? 'text-[#2a5cac] border-[#2a5cac]'
                        : 'text-[#5b6b7b] border-transparent hover:text-[#2a5cac]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {adminLoadingDetails ? (
                <div className="text-center py-20">
                  <div className="inline-block h-8 w-8 animate-spin rounded-full border-b-2 border-[#2a5cac]"></div>
                  <p className="text-xs text-[#5b6b7b] mt-2">Loading details...</p>
                </div>
              ) : (
                <>
                  {/* TAB 1: BASIC INFORMATION */}
                  {adminStudentModalTab === 'info' && (
                    <div className="grid gap-6 md:grid-cols-2 text-[#3b4a5c]">
                      {/* Basic Info */}
                      <div className="p-5 bg-[#f7f6f2]/50 border border-[#e3e7e7] rounded-2xl space-y-3">
                        <h3 className="font-bold text-[#2a5cac] border-b border-[#e3e7e7]/50 pb-1">Basic Student Information</h3>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-xs">
                          <p className="font-bold">Admission Number:</p><p>{selectedStudentForDetails.admissionNumber || 'N/A'}</p>
                          <p className="font-bold">Roll Number:</p><p>{selectedStudentForDetails.rollNumber || 'N/A'}</p>
                          <p className="font-bold">First Name:</p><p>{selectedStudentForDetails.firstName || 'N/A'}</p>
                          <p className="font-bold">Middle Name:</p><p>{selectedStudentForDetails.middleName || 'N/A'}</p>
                          <p className="font-bold">Last Name:</p><p>{selectedStudentForDetails.lastName || 'N/A'}</p>
                          <p className="font-bold">Gender:</p><p>{selectedStudentForDetails.gender || 'N/A'}</p>
                          <p className="font-bold">Date of Birth:</p><p>{selectedStudentForDetails.dateOfBirth ? new Date(selectedStudentForDetails.dateOfBirth).toLocaleDateString() : 'N/A'}</p>
                          <p className="font-bold">Blood Group:</p><p>{selectedStudentForDetails.bloodGroup || 'N/A'}</p>
                          <p className="font-bold">B-Form / CNIC No.:</p><p>{selectedStudentForDetails.cnicNumber || 'N/A'}</p>
                          <p className="font-bold">Nationality:</p><p>{selectedStudentForDetails.nationality || 'Pakistani'}</p>
                          <p className="font-bold">Religion:</p><p>{selectedStudentForDetails.religion || 'N/A'}</p>
                          <p className="font-bold">Mother Language:</p><p>{selectedStudentForDetails.motherTongue || 'N/A'}</p>
                        </div>
                      </div>

                      {/* Contact Info */}
                      <div className="p-5 bg-[#f7f6f2]/50 border border-[#e3e7e7] rounded-2xl space-y-3">
                        <h3 className="font-bold text-[#2a5cac] border-b border-[#e3e7e7]/50 pb-1">Contact Information</h3>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-xs">
                          <p className="font-bold">Mobile Number:</p><p>{selectedStudentForDetails.mobileNumber || 'N/A'}</p>
                          <p className="font-bold">Alternate Mobile:</p><p>{selectedStudentForDetails.alternateMobileNumber || 'N/A'}</p>
                          <p className="font-bold">Email Address:</p><p>{selectedStudentForDetails.emailAddress || selectedStudentForDetails.email || 'N/A'}</p>
                          <p className="font-bold">City:</p><p>{selectedStudentForDetails.city || 'N/A'}</p>
                          <p className="font-bold">Province:</p><p>{selectedStudentForDetails.province || 'N/A'}</p>
                          <p className="font-bold">Country:</p><p>{selectedStudentForDetails.country || 'Pakistan'}</p>
                          <p className="font-bold">Postal Code:</p><p>{selectedStudentForDetails.postalCode || 'N/A'}</p>
                          <p className="col-span-2 font-bold mt-1">Current Address:</p>
                          <p className="col-span-2 bg-[#ffffff] p-2 rounded-lg border border-[#e3e7e7]/40">{selectedStudentForDetails.currentAddress || 'N/A'}</p>
                          <p className="col-span-2 font-bold mt-1">Permanent Address:</p>
                          <p className="col-span-2 bg-[#ffffff] p-2 rounded-lg border border-[#e3e7e7]/40">{selectedStudentForDetails.permanentAddress || 'N/A'}</p>
                        </div>
                      </div>

                      {/* Academic & Transport Details */}
                      <div className="p-5 bg-[#f7f6f2]/50 border border-[#e3e7e7] rounded-2xl space-y-3">
                        <h3 className="font-bold text-[#2a5cac] border-b border-[#e3e7e7]/50 pb-1">Academic & Transport</h3>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-xs">
                          <p className="font-bold">House Color:</p><p>{selectedStudentForDetails.house || 'N/A'}</p>
                          <p className="font-bold">Academic Year:</p><p>{selectedStudentForDetails.academicYear || 'N/A'}</p>
                          <p className="font-bold">Admission Date:</p><p>{selectedStudentForDetails.admissionDate ? new Date(selectedStudentForDetails.admissionDate).toLocaleDateString() : 'N/A'}</p>
                          <p className="font-bold">Previous School:</p><p>{selectedStudentForDetails.previousSchool || 'Fresh'}</p>
                          <p className="font-bold">Status:</p><p>{selectedStudentForDetails.studentStatus || 'Active'}</p>
                          <p className="font-bold">Medium:</p><p>{selectedStudentForDetails.medium || 'English'}</p>
                          <p className="font-bold">Uses School Bus:</p><p>{selectedStudentForDetails.usesSchoolBus || 'No'}</p>
                          {selectedStudentForDetails.usesSchoolBus === 'Yes' && (
                            <>
                              <p className="font-bold">Bus Route / Stop:</p><p>{selectedStudentForDetails.busRoute || 'N/A'} / {selectedStudentForDetails.busStop || 'N/A'}</p>
                              <p className="font-bold">Bus No / Driver:</p><p>{selectedStudentForDetails.busNumber || 'N/A'} ({selectedStudentForDetails.driverName || 'N/A'})</p>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Parent Details */}
                      <div className="p-5 bg-[#f7f6f2]/50 border border-[#e3e7e7] rounded-2xl space-y-3">
                        <h3 className="font-bold text-[#2a5cac] border-b border-[#e3e7e7]/50 pb-1">Parent & Guardian Details</h3>
                        <div className="space-y-2 text-xs">
                          <div>
                            <p className="font-bold text-[#2a5cac]/90">Father:</p>
                            <p className="pl-2">{selectedStudentForDetails.father?.name || 'N/A'} ({selectedStudentForDetails.father?.occupation || 'N/A'}) | {selectedStudentForDetails.father?.mobileNumber || 'N/A'}</p>
                          </div>
                          <div>
                            <p className="font-bold text-[#2a5cac]/90">Mother:</p>
                            <p className="pl-2">{selectedStudentForDetails.mother?.name || 'N/A'} ({selectedStudentForDetails.mother?.occupation || 'N/A'}) | {selectedStudentForDetails.mother?.mobileNumber || 'N/A'}</p>
                          </div>
                          <div>
                            <p className="font-bold text-[#2a5cac]/90">Guardian:</p>
                            <p className="pl-2">{selectedStudentForDetails.guardian?.name || 'N/A'} ({selectedStudentForDetails.guardian?.relationship || 'N/A'}) | {selectedStudentForDetails.guardian?.mobileNumber || 'N/A'}</p>
                          </div>
                        </div>
                      </div>

                      {/* Library details */}
                      <div className="p-5 bg-[#f7f6f2]/50 border border-[#e3e7e7] rounded-2xl space-y-3">
                        <h3 className="font-bold text-[#2a5cac] border-b border-[#e3e7e7]/50 pb-1">Library Information</h3>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-xs">
                          <p className="font-bold">Library Card Number:</p><p>{selectedStudentForDetails.libraryCardNumber || 'N/A'}</p>
                          <p className="font-bold">Books Issued:</p><p>{selectedStudentForDetails.booksIssued || 0}</p>
                          <p className="font-bold">Issue / Return Date:</p><p>{selectedStudentForDetails.issueDate ? new Date(selectedStudentForDetails.issueDate).toLocaleDateString() : 'N/A'} / {selectedStudentForDetails.returnDate ? new Date(selectedStudentForDetails.returnDate).toLocaleDateString() : 'N/A'}</p>
                          <p className="font-bold">Fine Outstanding:</p><p>${selectedStudentForDetails.fine || 0}</p>
                          <p className="font-bold">Book Status:</p><p>{selectedStudentForDetails.bookStatus || 'N/A'}</p>
                        </div>
                      </div>

                      {/* Documents list */}
                      <div className="p-5 bg-[#f7f6f2]/50 border border-[#e3e7e7] rounded-2xl space-y-3 md:col-span-2">
                        <h3 className="font-bold text-[#2a5cac] border-b border-[#e3e7e7]/50 pb-1">Uploaded Documents</h3>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
                          {selectedStudentForDetails.documents ? (
                            Object.entries(selectedStudentForDetails.documents).map(([key, value]) => {
                              const niceLabel = key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
                              return (
                                <div key={key} className="p-2 border border-[#e3e7e7]/40 rounded-lg bg-[#ffffff]">
                                  <p className="font-bold text-[#2a5cac]">{niceLabel}</p>
                                  {value ? (
                                    <a href={value} target="_blank" rel="noopener noreferrer" className="inline-block mt-1 font-bold text-green-700 underline hover:text-green-800">
                                      Download File
                                    </a>
                                  ) : (
                                    <p className="text-[#5b6b7b] mt-1">Not Uploaded</p>
                                  )}
                                </div>
                              );
                            })
                          ) : (
                            <p className="italic text-[#5b6b7b]">No documents uploaded.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: ATTENDANCE (once a day) */}
                  {adminStudentModalTab === 'attendance' && (
                    <StudentAttendanceAdmin
                      studentId={selectedStudentForDetails?._id}
                      attendance={adminStudentProfile?.attendance}
                      today={adminFilterEndDate}
                      onChanged={() => selectedStudentForDetails?._id && fetchAdminStudentProfile(selectedStudentForDetails._id)}
                    />
                  )}

                  {/* TAB 3: PENDING FEES */}
                  {adminStudentModalTab === 'fees' && (() => {
                    const struct = adminStudentProfile?.fees?.structure;
                    const feeRec = adminStudentProfile?.fees?.record;

                    if (!struct) {
                      return (
                        <p className="text-center py-10 text-[#5b6b7b] italic border border-dashed border-[#e3e7e7] rounded-2xl">
                          No annual fees configured for Standard {selectedStudentForDetails.classId?.standard || 'N/A'} yet.
                        </p>
                      );
                    }

                    const totalAmount = struct.totalAmount || 0;
                    const installmentsCount = struct.totalInstallments || 4;
                    const costPerInstallment = Math.round(totalAmount / installmentsCount);

                    const paidInstallments = feeRec?.paidInstallments || [];
                    const paidCount = paidInstallments.length;
                    const totalPaid = paidCount * costPerInstallment;
                    const pendingAmount = Math.max(0, totalAmount - totalPaid);

                    return (
                      <div className="space-y-6 text-[#3b4a5c]">
                        <div className="grid gap-4 sm:grid-cols-3">
                          <div className="p-5 border border-[#e3e7e7] bg-white rounded-2xl space-y-1 text-center">
                            <p className="text-[10px] uppercase font-bold text-[#5b6b7b]">Total Annual Fee</p>
                            <p className="text-2xl font-black text-[#2a5cac]">${totalAmount}</p>
                            <p className="text-xs text-[#5b6b7b]">Standard {struct.standard}</p>
                          </div>
                          <div className="p-5 border border-[#e3e7e7] bg-white rounded-2xl space-y-1 text-center">
                            <p className="text-[10px] uppercase font-bold text-[#5b6b7b]">Total Paid</p>
                            <p className="text-2xl font-black text-emerald-700">${totalPaid}</p>
                            <p className="text-xs text-[#5b6b7b]">{paidCount} of {installmentsCount} installments</p>
                          </div>
                          <div className="p-5 border border-[#e3e7e7] bg-white rounded-2xl space-y-1 text-center">
                            <p className="text-[10px] uppercase font-bold text-[#5b6b7b]">Pending Balance</p>
                            <p className="text-2xl font-black text-rose-700">${pendingAmount}</p>
                            <p className="text-xs text-[#5b6b7b]">{installmentsCount - paidCount} installments pending</p>
                          </div>
                        </div>

                        {/* Installment Cards */}
                        <div className="bg-white border border-[#e3e7e7] rounded-2xl p-5 space-y-4">
                          <h3 className="font-bold text-base text-[#1b2837]">Fee Installment Status Overview</h3>
                          <div className="grid gap-4 sm:grid-cols-4">
                            {Array.from({ length: installmentsCount }).map((_, idx) => {
                              const label = `Q${idx + 1}`;
                              const isPaid = paidInstallments.includes(label);

                              return (
                                <div key={label} className={`p-4 rounded-xl border text-center space-y-2 ${
                                  isPaid ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-200'
                                }`}>
                                  <span className="text-xs font-extrabold text-[#1b2837]">{label} Installment</span>
                                  <p className="font-black text-sm">${costPerInstallment}</p>
                                  <span className={`inline-block text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                                    isPaid ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                                  }`}>
                                    {isPaid ? 'Paid' : 'Pending'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* TAB 4: EXAM SCORES */}
                  {adminStudentModalTab === 'marks' && (
                    <div className="space-y-4 text-[#3b4a5c]">
                      <div className="overflow-x-auto rounded-2xl border border-[#e3e7e7]">
                        <table className="w-full text-left border-collapse bg-white">
                          <thead>
                            <tr className="bg-[#f7f6f2] text-xs font-bold text-[#3b4a5c] uppercase">
                              <th className="p-3">Exam / Assessment</th>
                              <th className="p-3">Subject</th>
                              <th className="p-3">Marks Obtained</th>
                              <th className="p-3 text-center">Passing Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#f7f6f2] text-xs text-[#3b4a5c]">
                            {adminStudentProfile?.marks?.length > 0 ? (
                              adminStudentProfile.marks.map((record) => {
                                const isPass = record.passStatus === 'Pass';
                                return (
                                  <tr key={record._id} className="hover:bg-[#ffffff]/50">
                                    <td className="p-3">
                                      <div className="font-bold text-[#1b2837]">
                                        {record.examId?.name || 'Assessment'}
                                      </div>
                                      <div className="text-[10px] text-[#5b6b7b]">
                                        {record.examId?.date ? new Date(record.examId.date).toLocaleDateString() : 'N/A'}
                                      </div>
                                    </td>
                                    <td className="p-3 font-semibold">
                                      {record.subjectId?.name || 'N/A'}
                                    </td>
                                    <td className="p-3 font-black text-[#2a5cac] text-sm">
                                      {record.marks} <span className="text-[10px] font-bold text-[#5b6b7b] font-normal">/ {record.outOfMarks || 100}</span>
                                    </td>
                                    <td className="p-3 text-center">
                                      <span className={`inline-block px-2.5 py-0.5 rounded-full font-black uppercase text-[9px] ${
                                        isPass ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                      }`}>
                                        {record.passStatus}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })
                            ) : (
                              <tr>
                                <td colSpan="4" className="p-6 text-center italic text-[#5b6b7b]">
                                  No exam marks recorded for this student yet.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="flex justify-end border-t border-[#e3e7e7] pt-4">
                <button onClick={() => { setShowStudentDetailsModal(false); setSelectedStudentForDetails(null); setAdminStudentProfile(null); }} className="rounded-xl bg-[#2a5cac] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#234c91] transition">
                  Close Window
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Class Setup Modal */}
        {showClassSetupModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-2xl rounded-2xl border border-[#e3e7e7] bg-[#ffffff] p-6 text-[#1b2837] shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#e3e7e7]/50 pb-4">
                <div>
                  <h2 className="text-2xl font-black text-[#2a5cac]">School Class Setup</h2>
                  <p className="text-xs text-[#5b6b7b]">Configure standards, pre-primary stages, and their divisions count.</p>
                </div>
                <button
                  onClick={() => setShowClassSetupModal(false)}
                  className="rounded-full p-1.5 hover:bg-[#2a5cac]/10 text-[#2a5cac] transition"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>

              <form onSubmit={handleSaveClassSetup} className="space-y-6">
                <div className="grid gap-6 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#3b4a5c] mb-2">Total Numeric Standards</label>
                    <input aria-label="Total Numeric Standards"
                      type="number"
                      min={0}
                      max={12}
                      value={totalNumericStandards}
                      onChange={(e) => setTotalNumericStandards(parseInt(e.target.value || 0, 10))}
                      className="w-full rounded-xl border border-[#e3e7e7] bg-[#f7f6f2] px-4 py-2.5 text-sm outline-none focus:border-[#2a5cac] focus:bg-white transition"
                    />
                    <p className="text-[10px] text-[#5b6b7b] mt-1">E.g., 10 creates Std 1 to 10 automatically.</p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#3b4a5c] mb-2">Pre-Primary Checklist</label>
                    <div className="grid grid-cols-2 gap-2">
                      {['Playgroup', 'Nursery', 'Junior KG', 'Senior KG'].map((stage) => (
                        <label key={stage} className="flex items-center gap-2 cursor-pointer text-sm text-[#3b4a5c] font-medium">
                          <input
                            type="checkbox"
                            checked={!!prePrimaryChecklist[stage]}
                            onChange={(e) => {
                              setPrePrimaryChecklist(prev => ({
                                ...prev,
                                [stage]: e.target.checked
                              }));
                            }}
                            className="h-4 w-4 rounded border-[#e3e7e7] text-[#2a5cac] focus:ring-[#2a5cac]"
                          />
                          {stage}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#e3e7e7]/50 pt-4">
                  <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
                    <div>
                      <h4 className="text-sm font-bold text-[#1b2837]">Divisions Configuration (Per Standard)</h4>
                      <p className="text-xs text-[#5b6b7b]">Set standard-specific division count (e.g., 4 creates divisions A-D).</p>
                    </div>
                    <div className="flex items-center gap-2 bg-white border border-[#e3e7e7]/50 p-2 rounded-xl">
                      <span className="text-xs font-bold text-[#3b4a5c]">Apply to all:</span>
                      <input
                        type="number"
                        id="bulkDivisionsInput"
                        min={1}
                        max={10}
                        defaultValue={1}
                        className="w-12 text-center rounded-lg border border-[#e3e7e7] px-1 py-0.5 text-xs outline-none focus:border-[#2a5cac]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = Math.max(1, parseInt(document.getElementById('bulkDivisionsInput')?.value || 1, 10));
                          const nextMap = {};
                          for (const std of getActiveStandards()) {
                            nextMap[std] = val;
                          }
                          setDivisionsCountMap(nextMap);
                          toast.success(`Applied ${val} divisions to all active standards!`);
                        }}
                        className="bg-[#2a5cac] hover:bg-[#234c91] text-white text-xs font-bold px-3 py-1 rounded-lg transition"
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 max-h-48 overflow-y-auto p-3 bg-[#f7f6f2] border border-[#e3e7e7]/50 rounded-2xl">
                    {getActiveStandards().map((std) => (
                      <div key={std} className="flex items-center justify-between p-3 rounded-xl border border-[#e3e7e7]/30 bg-white shadow-sm">
                        <span className="text-xs font-bold text-[#2a5cac]">{std}</span>
                        <div className="flex items-center gap-1.5">
                          <label className="text-[9px] text-[#5b6b7b] font-semibold uppercase">Divs:</label>
                          <input aria-label="Divs:"
                            type="number"
                            min={1}
                            max={10}
                            value={divisionsCountMap[std] || 1}
                            onChange={(e) => {
                              const val = Math.max(1, parseInt(e.target.value || 1, 10));
                              setDivisionsCountMap(prev => ({
                                ...prev,
                                [std]: val
                              }));
                            }}
                            className="w-12 text-center rounded-lg border border-[#e3e7e7] px-1 py-0.5 text-xs outline-none focus:border-[#2a5cac]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>



                <div className="flex justify-end gap-3 border-t border-[#e3e7e7]/50 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowClassSetupModal(false)}
                    className="rounded-xl border border-[#e3e7e7] bg-white px-5 py-2.5 text-sm font-bold text-[#2a5cac] hover:bg-[#2a5cac]/10 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="rounded-xl bg-[#2a5cac] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#234c91] transition disabled:opacity-50"
                  >
                    {loading ? 'Setting up...' : 'Save Configuration'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* --- ASSIGN SUBJECTS & STANDARDS MODAL --- */}
        {showAssignModal && assigningTeacher && (() => {
          const t = assigningTeacher;
          const uniqueStandards = [...new Set(classes.map(c => c.standard))].sort(sortStandards);

          const handleSaveAssignments = async () => {
            try {
              setSavingAssignments(true);
              const payload = {
                assignedSubjectStandards: Object.keys(tempAssignments).map(subId => ({
                  subjectId: subId,
                  standards: tempAssignments[subId]
                })).filter(ass => ass.standards && ass.standards.length > 0)
              };

              await apiClient.put(`/teachers/${t._id}`, payload);
              toast.success(`Assignments updated for ${t.name}!`);
              setShowAssignModal(false);
              setAssigningTeacher(null);
              fetchData();
            } catch (err) {
              toast.error(err.response?.data?.message || 'Failed to save assignments');
            } finally {
              setSavingAssignments(false);
            }
          };

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
              <div className="w-full max-w-3xl bg-[#ffffff] rounded-2xl border border-[#e3e7e7] p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center border-b border-[#e3e7e7] pb-4">
                  <div>
                    <h2 className="text-xl font-black text-[#1b2837]">📚 Assign Subjects & Standards</h2>
                    <p className="text-sm text-[#5b6b7b]">Assign subjects and classes for {t.name}. Divisions will be auto-allocated.</p>
                  </div>
                  <button onClick={() => { setShowAssignModal(false); setAssigningTeacher(null); }} className="p-2 text-[#5b6b7b] hover:bg-[#f7f6f2] rounded-full transition">
                    <X className="h-6 w-6" />
                  </button>
                </div>

                <div className="space-y-4 max-h-[55vh] overflow-y-auto pr-2">
                  {subjects.length === 0 ? (
                    <p className="text-sm text-[#5b6b7b] italic text-center py-6">No subjects configured. Add subjects first.</p>
                  ) : (
                    subjects.map(sub => {
                      const isSubjectChecked = !!tempAssignments[sub._id];
                      const activeStds = tempAssignments[sub._id] || [];

                      const allowedStds = sub.standard && sub.standard !== 'All' && sub.standard !== 'all'
                        ? sub.standard.split(',').map(s => s.trim())
                        : null;
                      const subjectStandards = allowedStds 
                        ? uniqueStandards.filter(std => allowedStds.includes(std))
                        : uniqueStandards;

                      return (
                        <div key={sub._id} className={`p-4 rounded-2xl border transition ${isSubjectChecked ? 'border-[#2a5cac] bg-[#2a5cac]/5' : 'border-[#e3e7e7]/60 bg-white'}`}>
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              id={`assign-sub-${sub._id}`}
                              checked={isSubjectChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setTempAssignments({ ...tempAssignments, [sub._id]: [] });
                                } else {
                                  const updated = { ...tempAssignments };
                                  delete updated[sub._id];
                                  setTempAssignments(updated);
                                }
                              }}
                              className="h-4 w-4 accent-[#2a5cac] cursor-pointer rounded border-[#e3e7e7]"
                            />
                            <label htmlFor={`assign-sub-${sub._id}`} className="font-bold text-[#1b2837] text-sm cursor-pointer">
                              {sub.name} <span className="text-xs font-normal text-[#5b6b7b]">({sub.code})</span>
                            </label>
                          </div>

                          {isSubjectChecked && (
                            <div className="mt-3 pl-7 border-t border-[#e3e7e7]/30 pt-3 space-y-2">
                              <p className="text-[10px] font-bold text-[#5b6b7b] uppercase tracking-wider">Select Standards</p>
                              <div className="flex flex-wrap gap-2">
                                {subjectStandards.map(std => {
                                  const isStdChecked = activeStds.includes(std);
                                  return (
                                    <label
                                      key={std}
                                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition select-none ${isStdChecked ? 'border-[#2a5cac] bg-[#2a5cac] text-white' : 'border-[#e3e7e7] bg-white text-[#3b4a5c] hover:bg-[#f7f6f2]'}`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isStdChecked}
                                        onChange={() => {
                                          if (isStdChecked) {
                                            setTempAssignments({
                                              ...tempAssignments,
                                              [sub._id]: activeStds.filter(s => s !== std)
                                            });
                                          } else {
                                            setTempAssignments({
                                              ...tempAssignments,
                                              [sub._id]: [...activeStds, std]
                                            });
                                          }
                                        }}
                                        className="hidden"
                                      />
                                      {std.match(/^\d+$/) ? `Std ${std}` : std}
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex justify-end gap-2 border-t border-[#e3e7e7] pt-4">
                  <button
                    onClick={() => { setShowAssignModal(false); setAssigningTeacher(null); }}
                    className="rounded-xl border border-[#e3e7e7] bg-white px-4 py-2 text-xs font-semibold text-[#5b6b7b]"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveAssignments}
                    disabled={savingAssignments}
                    className="rounded-xl bg-[#2a5cac] px-4 py-2 text-xs font-semibold text-white hover:bg-[#234c91] transition shadow-sm disabled:opacity-50"
                  >
                    {savingAssignments ? 'Saving...' : 'Save Assignments'}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;