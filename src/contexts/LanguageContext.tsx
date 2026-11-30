import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { DirectionProvider } from '@radix-ui/react-direction';

type Language = 'en' | 'ar';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
  isRTL: boolean;
}

const translations: Record<Language, Record<string, string>> = {
  en: {
    // Navigation
    'nav.dashboard': 'Dashboard',
    'nav.logActivity': 'Log Activity',
    'nav.emotionalBalance': 'Emotional Balance',
    'nav.leaderboard': 'Race of Goodness',
    'nav.profile': 'My Profile',
    'nav.reviewSubmissions': 'Review Submissions',
    'nav.userManagement': 'Volunteer Management',
    'nav.committees': 'Committees',
    'nav.activityStructure': 'Activity Structure',
    'nav.activities': 'Task Types Management',
    'nav.badges': 'Badges',
    'nav.reports': 'Reports',
    'nav.navigation': 'Navigation',
    'nav.caravans': 'Caravans',
    'nav.courses': 'Courses',
    'nav.events': 'Events',
    'nav.recentSubmissions': 'Recent Submissions',
    'caravans.title': 'Caravan Management',
    'caravans.add': 'Add Caravan',
    'caravans.name': 'Caravan Name',
    'caravans.type': 'Caravan Type',
    'caravans.location': 'Location',
    'caravans.date': 'Date',
    'caravans.moveTime': 'Move Time',
    'caravans.actualMoveTime': 'Actual Move Time',
    'caravans.busArrivalTime': 'Bus Arrival Time',
    'caravans.returnTime': 'Return Time',
    'caravans.participants': 'Participants',
    'caravans.addVolunteer': 'Add Volunteer',
    'caravans.addGuest': 'Add Guest',
    'caravans.export': 'Export Details',
    'caravans.exportAll': 'Export All Report',
    'caravans.noCaravans': 'No caravans found',
    'caravans.volunteersCount': 'Volunteers Count',
    'caravans.guestsCount': 'Guests Count',

    // Common
    'common.search': 'Search',
    'common.filter': 'Filter',
    'common.add': 'Add',
    'common.edit': 'Edit',
    'common.delete': 'Delete',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.submit': 'Submit',
    'common.pending': 'Pending',
    'common.approved': 'Approved',
    'common.rejected': 'Rejected',
    'common.points': 'Points',
    'common.volunteers': 'Volunteers',
    'common.actions': 'Actions',
    'common.all': 'All',
    'common.logout': 'Log out',
    'common.switchTo': 'Switch to',
    'common.volunteer': 'Volunteer',
    'common.supervisor': 'Head of Branch',
    'common.admin': 'Admin',
    'common.committeeLeader': 'Committee Head',
    'common.hr': 'HR',
    'common.head_hr': 'Head HR',
    'common.head_production': 'Production Head',
    'common.head_fourth_year': 'Fourth Year Head',
    'common.head_caravans': 'Head of Caravans',
    'common.head_events': 'Head of Events',
    'common.head_ethics': 'Ethics Publishing Head',
    'common.head_quran': 'Head of Quran Committee',
    'common.head_marketing': 'Head of Marketing Committee',
    'common.head_ashbal': 'Head of Ashbal Committee',
    'common.marketing_member': 'Marketing Team Member',


    // Ethics
    'ethics.competition': 'Individual Competition',
    'ethics.participants': 'Participants',
    'ethics.addParticipant': 'Add Participant',
    'ethics.entries': 'Entries',
    'ethics.addEntry': 'Add Entry',
    'ethics.calls': 'Calls Outreach',
    'ethics.callsCount': 'Calls Count',
    'ethics.driveLink': 'Drive Link',

    // Committee Leader
    'leader.dashboard': 'Committee Dashboard',
    'leader.overview': 'Manage your committee members and track their progress',
    'leader.myCommittee': 'My Committee',
    'leader.members': 'Committee Members',
    'leader.addMember': 'Add Member',
    'leader.removeMember': 'Remove Member',
    'leader.memberProgress': 'Member Progress',
    'leader.totalMembers': 'Total Members',
    'leader.avgPoints': 'Average Points',
    'leader.topPerformer': 'Top Performer',
    'leader.recentActivities': 'Recent Activities',

    // Auth
    'auth.login': 'Login',
    'auth.email': 'Email',
    'auth.password': 'Password',
    'auth.signIn': 'Sign In',
    'auth.welcomeBack': 'Welcome back',
    'auth.loginSubtitle': 'Sign in to your account',
    'auth.demoAccounts': 'Demo Accounts',
    'auth.sessionExpired': 'Session expired',
    'auth.sessionExpiredDescription': 'Please sign in again to continue.',

    // New Auth translations
    'error': 'Error',
    'welcomeBack': 'Welcome back!',
    'loginSuccess': 'You have successfully logged in.',
    'loginError': 'An error occurred during login.',
    'success': 'Success',
    'accountCreated': 'Your account has been created successfully.',
    'signupError': 'An error occurred during signup.',
    'emailAlreadyExists': 'This email is already registered.',
    'volunteerPortal': 'Volunteer Management Platform',
    'signIn': 'Sign In',
    'signUp': 'Sign Up',
    'email': 'Email',
    'password': 'Password',
    'fullName': 'Full Name',
    'enterFullName': 'Enter your full name',
    'signingIn': 'Signing in...',
    'creatingAccount': 'Creating account...',
    'createAccount': 'Create Account',

    // Dashboard
    'dashboard.title': 'Dashboard',
    'dashboard.welcome': 'Welcome back',
    'dashboard.totalPoints': 'Total Points',
    'dashboard.currentRank': 'Current Rank',
    'dashboard.activitiesCompleted': 'Activities Completed',
    'dashboard.currentLevel': 'Volunteer Grade',
    'dashboard.recentActivity': 'Recent Activity',
    'dashboard.logNewActivity': 'Log New Activity',
    'dashboard.verse': '﴿فَمَن تَطَوَّعَ خَيْرًا فَهُوَ خَيْرٌ لَّهُ ۚ﴾',


    // Admin Dashboard
    'admin.dashboard': 'Admin Dashboard',
    'admin.overview': 'Overview of volunteer management system',
    'admin.totalVolunteers': 'Total Volunteers',
    'admin.totalActivities': 'Total Activities',
    'admin.pointsAwarded': 'Points Awarded',
    'admin.pendingReviews': 'Pending Reviews',
    'admin.activeCommittees': 'Active Committees',
    'admin.recentSubmissions': 'Recent Submissions',
    'admin.topVolunteers': 'Top Volunteers',
    'admin.committeePerformance': 'Committee Performance',

    // User Management
    'users.title': 'Volunteer Management',
    'users.subtitle': '',
    'users.addUser': 'Add User',
    'users.fullName': 'Full Name',
    'users.role': 'Role',
    'users.committee': 'Committee',
    'users.level': 'Volunteer Grade',
    'users.joined': 'Joined',
    'users.viewProfile': 'View Profile',
    'users.sendEmail': 'Send Email',
    'users.sendWhatsapp': 'Send Message (WhatsApp)',
    'users.phoneNumber': 'Phone Number',
    'users.deactivate': 'Deactivate User',
    'users.filters': 'Filters',
    'users.searchPlaceholder': 'Search by name or email...',
    'users.filterByRole': 'Filter by role',
    'users.filterByCommittee': 'Filter by committee',
    'users.allRoles': 'All Roles',
    'users.allCommittees': 'All Committees',
    'users.createUser': 'Create a new user account for the system.',

    // Committee Management
    'committees.title': 'Committee Management',
    'committees.subtitle': 'Create and manage organization committees',
    'committees.addCommittee': 'Add Committee',
    'committees.createNew': 'Create New Committee',
    'committees.createDescription': 'Add a new committee to the organization.',
    'committees.name': 'Committee Name',
    'committees.description': 'Description',
    'committees.totalPoints': 'Total Points',
    'committees.deleteConfirm': 'Delete Committee?',
    'committees.deleteWarning': 'Are you sure you want to delete this committee? This action cannot be undone. All volunteers in this committee will need to be reassigned.',

    // Activity Management
    'activities.title': 'Activity Types',
    'activities.subtitle': 'Manage volunteer activity types and point values',
    'activities.addActivity': 'Add Activity Type',
    'activities.createActivity': 'Create Activity Type',
    'activities.createDescription': 'Define a new type of volunteer activity.',
    'activities.activityName': 'Activity Name',
    'activities.pointsValue': 'Points Value',
    'activities.deleteConfirm': 'Delete Activity Type?',
    'activities.deleteWarning': 'Are you sure you want to delete this activity type? This action cannot be undone.',

    // Reports
    'reports.title': 'Reports & Analytics',
    'reports.subtitle': 'Insights into volunteer engagement and activity',
    'reports.exportReport': 'Export Report',
    'reports.thisWeek': 'This Week',
    'reports.thisMonth': 'This Month',
    'reports.thirdYear': 'Third of Year',
    'reports.thisQuarter': 'This Quarter',
    'reports.thisYear': 'This Year',
    'reports.avgPointsPerVolunteer': 'Avg Points/Volunteer',
    'reports.activityTrend': 'Activity Submissions Trend',
    'reports.activityTrendDesc': 'Submissions Progress Rate',
    'reports.levelDistribution': 'Volunteer Grade Distribution',
    'reports.levelDistributionDesc': 'Breakdown of volunteers by grade',
    'reports.committeePerformance': 'Committee Performance',
    'reports.committeePerformanceDesc': 'Points earned by committee',
    'reports.topActivities': 'Top Activities',
    'reports.topActivitiesDesc': 'Most submitted activity types',
    'reports.exportData': 'Export Data',
    'reports.exportDataDesc': 'Download reports in various formats',
    'reports.volunteerList': 'Volunteer List (CSV)',
    'reports.activityLog': 'Participation Log (CSV)',
    'reports.pointsSummary': 'Points Summary (CSV)',
    'reports.monthlyReport': 'Monthly Report (CSV)',

    // Leaderboard
    'leaderboard.title': 'Race of Goodness',
    'leaderboard.subtitle': 'Top performing volunteers',
    'leaderboard.rank': 'Rank',
    'leaderboard.name': 'Name',
    'leaderboard.global': 'Global',

    // Activity Log
    'activityLog.title': 'تسجيل مشاركة',
    'activityLog.subtitle': '',
    'activityLog.selectCommittee': 'Select Committee',
    'activityLog.selectActivity': 'Select Task Type',
    'activityLog.mode': 'Mode',
    'activityLog.online': 'Online',
    'activityLog.offline': 'Offline',
    'activityLog.description': 'Description',
    'activityLog.descriptionPlaceholder': 'Describe what you did...',
    'activityLog.notes': 'Notes (Optional)',
    'activityLog.notesPlaceholder': 'Add any notes or details...',
    'activityLog.proofUrl': 'Proof URL (optional)',
    'activityLog.submitActivity': 'Submit Activity',
    'activityLog.submissionHistory': 'Submission History',
    'activityLog.location': 'Location',
    'activityLog.branch': 'Branch',
    'activityLog.home': 'Home',

    // Profile
    'profile.title': 'My Profile',
    'profile.memberSince': 'Member since',
    'profile.pointsProgress': 'Points Progress',
    'profile.nextLevel': 'Next Level',
    'profile.badges': 'Badges',
    'profile.activityHistory': 'Activity History',

    // Levels
    'level.under_follow_up': 'Under Follow-up',
    'level.project_responsible': 'Project Responsible',
    'level.responsible': 'Responsible',
    // Mappings for old data
    'level.bronze': 'Under Follow-up',
    'level.silver': 'Under Follow-up',
    'level.gold': 'Project Responsible',
    'level.platinum': 'Responsible',
    'level.diamond': 'Responsible',
    'level.newbie': 'Under Follow-up',
    'level.active': 'Under Follow-up',

    // App
    'app.name': 'برنامج تسجيل المشاركات',
    'app.tagline': 'Volunteer Platform',
    'app.language': 'Language',
    'theme.toggle': 'Theme',
    'theme.light': 'Light',
    'theme.dark': 'Dark',
    'theme.system': 'System',
  },
  ar: {
    // Navigation
    'nav.dashboard': 'داشبورد',
    'nav.logActivity': 'تسجيل مشاركة',
    'nav.emotionalBalance': 'الرصيد العاطفي',
    'nav.leaderboard': 'سباق الخير',
    'nav.profile': 'بروفايل',
    'nav.reviewSubmissions': 'مراجعة الطلبات',
    'nav.userManagement': 'إدارة المتطوعين',
    'nav.committees': 'اللجان',
    'nav.activityStructure': 'هيكلة النشاط',
    'nav.activities': 'إدارة أنواع المهام',
    'nav.badges': 'الشارات',
    'nav.reports': 'التقارير',
    'nav.navigation': 'التنقل',
    'nav.caravans': 'القوافل',
    'nav.courses': 'إدارة الكورسات',
    'nav.events': 'إدارة الايفنتات',
    'nav.recentSubmissions': 'المشاركات الاخيرة',
    'caravans.title': 'إدارة القوافل',
    'caravans.add': 'إضافة قافلة',
    'caravans.name': 'اسم القافلة',
    'caravans.type': 'نوع القافلة',
    'caravans.location': 'المكان',
    'caravans.date': 'التاريخ',
    'caravans.moveTime': 'موعد التحرك',
    'caravans.actualMoveTime': 'موعد التحرك الفعلي',
    'caravans.busArrivalTime': 'وقت وصول الباص',
    'caravans.returnTime': 'وقت الرجوع',
    'caravans.participants': 'المشاركين',
    'caravans.addVolunteer': 'إضافة متطوع',
    'caravans.addGuest': 'إضافة ضيف',
    'caravans.export': 'تصدير التفاصيل',
    'caravans.exportAll': 'تصدير تقرير شامل',
    'caravans.noCaravans': 'لا توجد قوافل مسجلة',
    'caravans.volunteersCount': 'عدد المتطوعين',
    'caravans.guestsCount': 'عدد الغير متطوعين',

    // Common
    'common.search': 'بحث',
    'common.filter': 'تصفية',
    'common.add': 'إضافة',
    'common.edit': 'تعديل',
    'common.delete': 'حذف',
    'common.save': 'حفظ',
    'common.cancel': 'إلغاء',
    'common.submit': 'إرسال',
    'common.pending': 'قيد الانتظار',
    'common.approved': 'مقبول',
    'common.rejected': 'مرفوض',
    'common.points': 'أثر',
    'common.volunteers': 'المتطوعين',
    'common.actions': 'إجراءات',
    'common.all': 'الكل',
    'common.logout': 'تسجيل الخروج',
    'common.switchTo': 'التبديل إلى',
    'common.volunteer': 'متطوع',
    'common.supervisor': 'هيد الفرع',
    'common.admin': 'مسؤول',
    'common.committeeLeader': 'هيد اللجنة',
    'common.hr': 'HR',
    'common.head_hr': 'Head HR',
    'common.head_production': 'هيد لجان انتاج',
    'common.head_fourth_year': 'هيد لجان سنة رابعة',
    'common.head_caravans': 'هيد لجنة قوافل',
    'common.head_events': 'هيد لجنة ايفنتات',
    'common.head_ethics': 'هيد نشر اخلاقيات وتحقيق اماني',
    'common.head_quran': 'هيد لجنة القرآن',
    'common.head_marketing': 'هيد لجنة التسويق',
    'common.head_ashbal': 'هيد لجنة الأشبال',
    'common.marketing_member': 'عضو لجنة تسويق',


    // Ethics
    'ethics.competition': 'المسابقة الفردية',
    'ethics.participants': 'المشاركين',
    'ethics.addParticipant': 'إضافة مشارك',
    'ethics.entries': 'المشاركات',
    'ethics.addEntry': 'إضافة مشاركة',
    'ethics.calls': 'المكالمات',
    'ethics.callsCount': 'عدد المكالمات',
    'ethics.driveLink': 'لينك الدرايف',

    // Committee Leader
    'leader.dashboard': 'إدارة مشاركات اللجنة',
    'leader.overview': 'إدارة أعضاء لجنتك ومتابعة تقدمهم',
    'leader.myCommittee': 'لجنتي',
    'leader.members': 'أعضاء اللجنة',
    'leader.addMember': 'إضافة عضو',
    'leader.removeMember': 'إزالة عضو',
    'leader.memberProgress': 'تقدم الأعضاء',
    'leader.totalMembers': 'إجمالي الأعضاء',
    'leader.avgPoints': 'متوسط الأثر',
    'leader.topPerformer': 'الأفضل أداءً',
    'leader.recentActivities': 'الأنشطة الأخيرة',

    // Auth
    'auth.login': 'تسجيل الدخول',
    'auth.email': 'البريد الإلكتروني',
    'auth.password': 'كلمة المرور',
    'auth.signIn': 'دخول',
    'auth.welcomeBack': 'مرحباً بعودتك',
    'auth.loginSubtitle': 'سجل دخولك إلى حسابك',
    'auth.demoAccounts': 'حسابات تجريبية',
    'auth.sessionExpired': 'انتهت الجلسة',
    'auth.sessionExpiredDescription': 'سجل دخولك مرة أخرى للمتابعة.',

    // New Auth translations
    'error': 'خطأ',
    'welcomeBack': 'مرحباً بعودتك!',
    'loginSuccess': 'تم تسجيل الدخول بنجاح.',
    'loginError': 'حدث خطأ أثناء تسجيل الدخول.',
    'success': 'نجاح',
    'accountCreated': 'تم إنشاء حسابك بنجاح.',
    'signupError': 'حدث خطأ أثناء إنشاء الحساب.',
    'emailAlreadyExists': 'هذا البريد الإلكتروني مسجل بالفعل.',
    'volunteerPortal': 'منصة إدارة المتطوعين',
    'signIn': 'تسجيل الدخول',
    'signUp': 'إنشاء حساب',
    'email': 'البريد الإلكتروني',
    'password': 'كلمة المرور',
    'fullName': 'الاسم الكامل',
    'enterFullName': 'أدخل اسمك الكامل',
    'signingIn': 'جاري تسجيل الدخول...',
    'creatingAccount': 'جاري إنشاء الحساب...',
    'createAccount': 'إنشاء حساب',

    // Dashboard
    'dashboard.title': 'داشبورد',
    'dashboard.welcome': 'مرحباً بعودتك',
    'dashboard.totalPoints': 'إجمالي الأثر',
    'dashboard.currentRank': 'الترتيب الحالي',
    'dashboard.activitiesCompleted': 'الأنشطة المكتملة',
    'dashboard.currentLevel': 'الدرجة التطوعية',
    'dashboard.recentActivity': 'النشاط الأخير',
     'dashboard.logNewActivity': 'تسجيل مشاركة جديدة',
    'dashboard.verse': '﴿فَمَن تَطَوَّعَ خَيْرًا فَهُوَ خَيْرٌ لَّهُ ۚ﴾',


    // Admin Dashboard
    'admin.dashboard': 'لوحة تحكم المسؤول',
    'admin.overview': 'نظرة عامة على نظام برنامج تسجيل المشاركات',
    'admin.totalVolunteers': 'إجمالي المتطوعين',
    'admin.totalActivities': 'إجمالي الأنشطة',
    'admin.pointsAwarded': 'الأثر المحقق',
    'admin.pendingReviews': 'المراجعات المعلقة',
    'admin.activeCommittees': 'اللجان النشطة',
    'admin.recentSubmissions': 'الطلبات الأخيرة',
    'admin.topVolunteers': 'أفضل المتطوعين',
    'admin.committeePerformance': 'أداء اللجان',

    // User Management
    'users.title': 'إدارة المتطوعين',
    'users.subtitle': '',
    'users.addUser': 'إضافة متطوع جديد',
    'users.fullName': 'الاسم الكامل',
    'users.role': 'الدور',
    'users.committee': 'اللجنة',
    'users.level': 'الدرجة التطوعية',
    'users.joined': 'تاريخ الانضمام',
    'users.viewProfile': 'عرض الملف',
    'users.sendEmail': 'إرسال بريد',
    'users.sendWhatsapp': 'إرسال رسالة (Whatsapp)',
    'users.phoneNumber': 'رقم الهاتف',
    'users.deactivate': 'إلغاء التفعيل',
    'users.filters': 'التصفية',
    'users.searchPlaceholder': 'البحث بالاسم أو البريد...',
    'users.filterByRole': 'تصفية حسب الدور',
    'users.filterByCommittee': 'تصفية حسب اللجنة',
    'users.allRoles': 'جميع الأدوار',
    'users.allCommittees': 'جميع اللجان',
    'users.createUser': 'إنشاء حساب مستخدم جديد في النظام.',

    // Committee Management
    'committees.title': 'إدارة اللجان الانتاجية',
    'committees.subtitle': 'إنشاء وإدارة لجان المنظمة',
    'committees.addCommittee': 'إضافة لجنة',
    'committees.createNew': 'إنشاء لجنة جديدة',
    'committees.createDescription': 'إضافة لجنة جديدة للمنظمة.',
    'committees.name': 'اسم اللجنة',
    'committees.description': 'الوصف',
    'committees.totalPoints': 'إجمالي الأثر',
    'committees.deleteConfirm': 'حذف اللجنة؟',
    'committees.deleteWarning': 'هل أنت متأكد من حذف هذه اللجنة؟ لا يمكن التراجع عن هذا الإجراء. سيحتاج جميع المتطوعين في هذه اللجنة إلى إعادة تعيين.',

    // Activity Management
    'activities.title': 'أنواع الأنشطة',
    'activities.subtitle': 'إدارة أنواع أنشطة المتطوعين وقيم الأثر',
    'activities.addActivity': 'إضافة نوع نشاط',
    'activities.createActivity': 'إنشاء نوع نشاط',
    'activities.createDescription': 'تحديد نوع جديد من أنشطة التطوع.',
    'activities.activityName': 'اسم النشاط',
    'activities.pointsValue': 'قيمة الأثر',
    'activities.deleteConfirm': 'حذف نوع النشاط؟',
    'activities.deleteWarning': 'هل أنت متأكد من حذف نوع النشاط هذا؟ لا يمكن التراجع عن هذا الإجراء.',

    // Reports
    'reports.title': 'التقارير',
    'reports.subtitle': 'رؤى حول مشاركة المتطوعين والنشاط',
    'reports.exportReport': 'تصدير التقرير',
    'reports.thisWeek': 'هذا الأسبوع',
    'reports.thisMonth': 'هذا الشهر',
    'reports.thirdYear': 'الثلث السنوي',
    'reports.thisQuarter': 'هذا الربع',
    'reports.thisYear': 'هذا العام',
    'reports.avgPointsPerVolunteer': 'متوسط الأثر/متطوع',
    'reports.activityTrend': 'اتجاه تقديم المشاركات',
    'reports.activityTrendDesc': 'معدل تقدم المشاركات',
    'reports.levelDistribution': 'توزيع الدرجات التطوعية',
    'reports.levelDistributionDesc': 'تفصيل المتطوعين حسب المستوى',
    'reports.committeePerformance': 'أداء اللجان',
    'reports.committeePerformanceDesc': 'الأثر المحقق حسب اللجنة',
    'reports.topActivities': 'أكثر أنواع المهام مشاركة',
    'reports.topActivitiesDesc': 'أكثر أنواع الأنشطة تقديماً',
    'reports.exportData': 'تصدير البيانات',
    'reports.exportDataDesc': 'تنزيل التقارير بتنسيقات مختلفة',
    'reports.volunteerList': 'قائمة المتطوعين (CSV)',
    'reports.activityLog': 'تقرير المشاركات (CSV)',
    'reports.pointsSummary': 'ملخص الأثر (CSV)',
    'reports.monthlyReport': 'التقرير الشهري (CSV)',

    // Leaderboard
    'leaderboard.title': 'سباق الخير',
    'leaderboard.subtitle': 'أفضل المتطوعين أداءً',
    'leaderboard.rank': 'الترتيب',
    'leaderboard.name': 'الاسم',
    'leaderboard.global': 'عام',

    // Activity Log
    'activityLog.title': 'تسجيل مشاركة',
    'activityLog.subtitle': '',
    'activityLog.selectCommittee': 'اختر اللجنة',
    'activityLog.selectActivity': 'اختر نوع المهمة',
    'activityLog.mode': 'الوضع',
    'activityLog.online': 'عن بعد',
    'activityLog.offline': 'حضوري',
    'activityLog.description': 'الوصف',
    'activityLog.descriptionPlaceholder': 'صف ما فعلته...',
    'activityLog.notes': 'ملاحظات (اختياري)',
    'activityLog.notesPlaceholder': 'أضف أي ملاحظات أو تفاصيل...',
    'activityLog.proofUrl': 'رابط الإثبات (اختياري)',
    'activityLog.submitActivity': 'تسجيل المشاركة',
    'activityLog.submissionHistory': 'سجل المشاركات',
    'activityLog.location': 'المكان',
    'activityLog.branch': 'الفرع',
    'activityLog.home': 'البيت',

    // Profile
    'profile.title': 'ملفي الشخصي',
    'profile.memberSince': 'عضو منذ',
    'profile.pointsProgress': 'تقدم الأثر',
    'profile.nextLevel': 'المستوى التالي',
    'profile.badges': 'الشارات',
    'profile.activityHistory': 'سجل المشاركات',

    // Levels
    // Levels
    'level.under_follow_up': 'تحت المتابعة',
    'level.project_responsible': 'مشروع مسؤول',
    'level.responsible': 'مسؤول',
    // Mappings for old data
    'level.bronze': 'تحت المتابعة',
    'level.silver': 'تحت المتابعة',
    'level.gold': 'مشروع مسئول',
    'level.platinum': 'مسؤول',
    'level.diamond': 'مسؤول',
    'level.newbie': 'تحت المتابعة',
    'level.active': 'تحت المتابعة',

    // App
    'app.name': '',
    'app.tagline': 'تسجيل المشاركات',
    'app.language': 'اللغة',
    'theme.toggle': 'المظهر',
    'theme.light': 'فاتح',
    'theme.dark': 'داكن',
    'theme.system': 'النظام',
  },
};



const LanguageContext = createContext<LanguageContextType | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('rtc-language');
    return (saved as Language) || 'ar';
  });

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('rtc-language', lang);
  };

  const t = (key: string): string => {
    return translations[language][key] || key;
  };

  const isRTL = language === 'ar';

  useEffect(() => {
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language, isRTL]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, isRTL }}>
      <DirectionProvider dir={isRTL ? 'rtl' : 'ltr'}>
        {children}
      </DirectionProvider>
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
