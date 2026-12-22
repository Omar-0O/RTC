import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { validateCourseBeneficiary } from '@/utils/courseBeneficiaryValidation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { BookOpen, Calendar, Clock, MapPin, Users, Check, X, Loader2, GraduationCap, Search, UserPlus, Table as TableIcon, Megaphone, Image, FileText, MessageSquare, Pin, RotateCcw, ArrowUpDown, ClipboardCheck, History } from 'lucide-react';
import { MonthPicker } from '@/components/ui/calendar';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { format, parseISO } from 'date-fns';
import { ar, enUS } from 'date-fns/locale';
import { Plus, Trash2, Pencil, MoreHorizontal, Download } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { exportCourseReportToXlsx } from '@/utils/courseExport';
import { cn } from '@/lib/utils';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CACHE_TTL, getLocalCache, setLocalCache } from '@/utils/localCache';
import { getCourseDetails } from '@/services/courseDetails.service';
import { createCourseTrainerParticipation } from '@/services/courseParticipation.service';
import {
    addCourseBeneficiary,
    createCourseAd,
    deleteCourseAd,
    deleteCourseBeneficiary,
    toggleCourseAttendance,
    updateCourseAd,
    updateCourseBeneficiary,
    updateCourseLectureStatus,
    getCourseRooms,
    getBranchCourses,
} from '@/services/myCourses.service';

type SupabaseErrorWithDetails = { code?: string; status?: number; message?: string };

const getErrorMessage = (error: unknown, isRTL: boolean, fallback: string): string => {
    if (typeof error === 'object' && error !== null) {
        const err = error as SupabaseErrorWithDetails;
        if (err.code === '23505') {
            return isRTL ? 'هذا الرقم مسجل بالفعل في هذا الكورس' : 'This phone is already registered in this course';
        }
        if (err.status === 403 || err.status === 401 || err.code === '42501' || /invalid refresh token|not authorized|permission denied|jwt/i.test(err.message || '')) {
            return isRTL ? 'انتهت صلاحية الجلسة أو ليس لديك صلاحية، يرجى تحديث الصفحة أو إعادة تسجيل الدخول' : 'Session expired or permission denied. Please refresh or re-login.';
        }
    }
    return fallback;
};

interface Course {
    id: string;
    name: string;
    trainer_id: string | null;
    trainer_name: string;
    trainer_phone: string | null;
    room: string;
    schedule_days: string[];
    schedule_time: string;
    schedule_end_time: string | null;
    has_interview: boolean;
    interview_date: string | null;
    total_lectures: number;
    start_date: string;
    end_date: string | null;
    committee_id: string | null;
    course_lectures?: { status: string }[];
    course_trainers?: { trainer_id: string; trainers?: { name_ar: string; name_en: string } }[];
    trainers?: { name_ar: string; name_en: string } | null;
}

const getTrainerDisplayName = (course: Course | null | undefined, isRTL: boolean) => {
    if (!course) return '';
    if (course.course_trainers && course.course_trainers.length > 0) {
        const names = course.course_trainers
            .map(ct => (isRTL ? ct.trainers?.name_ar : (ct.trainers?.name_en || ct.trainers?.name_ar)))
            .filter(Boolean);
        if (names.length > 0) return names.join(' · ');
    }
    if (course.trainers) {
        const name = isRTL ? course.trainers.name_ar : (course.trainers.name_en || course.trainers.name_ar);
        if (name) return name;
    }
    return course.trainer_name || '';
};

interface CourseLecture {
    id: string;
    course_id: string;
    lecture_number: number;
    date: string;
    status: 'scheduled' | 'completed' | 'cancelled';
}

interface Attendance {
    id: string;
    lecture_id: string;
    student_name: string;
    student_phone: string;
    status: 'present' | 'absent' | 'excused';
}

interface CourseBeneficiary {
    id: string;
    course_id: string;
    name: string;
    phone: string;
    national_id?: string | null;
}

interface CourseAd {
    id: string;
    course_id: string;
    ad_number: number;
    ad_date: string;
    poster_url: string | null;
    content: string | null;
    poster_done: boolean;
    content_done: boolean;
    created_by: string | null;
    updated_by: string | null;
    created_at: string | null;
    updated_at: string | null;
    updater?: { full_name: string | null, full_name_ar: string | null } | null;
}

type MyCoursesCache = {
    courses?: Course[];
};

const isMyCoursesCache = (value: unknown): value is MyCoursesCache =>
    typeof value === 'object' && value !== null;

const DAYS_LABELS: Record<string, { en: string; ar: string }> = {
    'saturday': { en: 'Sat', ar: 'سبت' },
    'sunday': { en: 'Sun', ar: 'أحد' },
    'monday': { en: 'Mon', ar: 'إثنين' },
    'tuesday': { en: 'Tue', ar: 'ثلاثاء' },
    'wednesday': { en: 'Wed', ar: 'أربعاء' },
    'thursday': { en: 'Thu', ar: 'خميس' },
    'friday': { en: 'Fri', ar: 'جمعة' },
};

const MY_COURSE_COLUMNS = 'id, name, trainer_id, trainer_name, trainer_phone, room, schedule_days, schedule_time, schedule_end_time, has_interview, interview_date, total_lectures, start_date, end_date, committee_id, course_lectures(status)';

export type CourseSortOption = 'date-desc' | 'date-asc' | 'name-asc' | 'name-desc' | 'lectures-desc' | 'lectures-asc';
export const MY_COURSES_PAGE_SIZE = 9;

export default function MyCourses() {
    const { user, profile } = useAuth();
    const { language, isRTL } = useLanguage();
    const locale = language === 'ar' ? ar : enUS;

    const [courses, setCourses] = useState<Course[]>([]);
    const [rooms, setRooms] = useState<Record<string, { en: string; ar: string }>>({});
    const [loading, setLoading] = useState(true);
    const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
    const [lectures, setLectures] = useState<CourseLecture[]>([]);
    const [beneficiaries, setBeneficiaries] = useState<CourseBeneficiary[]>([]);
    const [attendanceData, setAttendanceData] = useState<Record<string, Attendance[]>>({});
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);

    // Beneficiary State
    const [newBeneficiary, setNewBeneficiary] = useState({ name: '', phone: '', national_id: '' });
    const [editingBeneficiary, setEditingBeneficiary] = useState<CourseBeneficiary | null>(null);
    const [courseAds, setCourseAds] = useState<CourseAd[]>([]);
    // All branch volunteers are treated as full organizers — no marketer-only mode
    const [isOrganizer] = useState(true);
    const [isMarketer] = useState(true);
    const [activeTab, setActiveTab] = useState('beneficiaries');
    const [beneficiaryTabSearch, setBeneficiaryTabSearch] = useState('');
    const [attendanceSearch, setAttendanceSearch] = useState('');
    const [selectedAttendanceLectureId, setSelectedAttendanceLectureId] = useState<string>('');
    const [savingAttendanceKey, setSavingAttendanceKey] = useState<string | null>(null);
    const [addingBeneficiary, setAddingBeneficiary] = useState(false);
    const beneficiaryNameInputRef = useRef<HTMLInputElement | null>(null);
    const [showAddForm, setShowAddForm] = useState(false);
    const [isEditStudentDialogOpen, setIsEditStudentDialogOpen] = useState(false);
    const [historyStudent, setHistoryStudent] = useState<CourseBeneficiary | null>(null);
    const [isHistoryDialogOpen, setIsHistoryDialogOpen] = useState(false);
    const [beneficiaryToDelete, setBeneficiaryToDelete] = useState<CourseBeneficiary | null>(null);
    const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

    // Search, Filter & Pin State
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'upcoming' | 'completed'>('all');
    const [roomFilter, setRoomFilter] = useState<string>('all');
    const [filterDate, setFilterDate] = useState<string>('');
    const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
    const [sortBy, setSortBy] = useState<CourseSortOption>('date-desc');
    const [onlyPinned, setOnlyPinned] = useState(false);
    const [visibleCount, setVisibleCount] = useState<number>(MY_COURSES_PAGE_SIZE);
    const sentinelRef = useRef<HTMLDivElement | null>(null);
    const [pinnedCourseIds, setPinnedCourseIds] = useState<string[]>(() => {
        if (typeof window === 'undefined') return [];
        try {
            const currentUserId = user?.id || 'anonymous';
            const saved = localStorage.getItem(`rtc_pinned_courses_${currentUserId}`);
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        if (user) {
            try {
                const saved = localStorage.getItem(`rtc_pinned_courses_${user.id}`);
                setPinnedCourseIds(saved ? JSON.parse(saved) : []);
            } catch {
                setPinnedCourseIds([]);
            }
        }
    }, [user]);

    useEffect(() => {
        if (user) {
            const cacheKey = `rtc_branch_courses_data_${user.id}`;
            const cached = getLocalCache<MyCoursesCache>(cacheKey, isMyCoursesCache);
            let hasCache = false;
            if (cached) {
                setCourses(cached.courses || []);
                setLoading(false);
                hasCache = true;
            }

            fetchBranchCourses(hasCache);
            fetchRooms();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const fetchRooms = async () => {
        try {
            const roomsData = await getCourseRooms();
            setRooms(Object.fromEntries(roomsData.map((room) => [room.id, { en: room.name, ar: room.name_ar }])));
        } catch (error) {
            console.error("Error fetching rooms:", error);
        }
    };

    const fetchBranchCourses = async (hasCache = false) => {
        if (!user) return;
        const branchId = profile?.branch_id;
        if (!hasCache) setLoading(true);
        try {
            const coursesData = (await getBranchCourses(branchId)) as Course[];
            setCourses(coursesData);
            setLocalCache(`rtc_branch_courses_data_${user.id}`, { courses: coursesData }, CACHE_TTL.short);
        } catch (error) {
            console.error("Error fetching branch courses:", error);
            toast.error(isRTL ? "فشل في تحميل الكورسات" : "Failed to fetch courses");
        } finally {
            setLoading(false);
        }
    };

    const handleAddAd = async () => {
        if (!selectedCourse) return;
        try {
            const nextAdNumber = (courseAds.length ? Math.max(...courseAds.map((ad) => ad.ad_number)) : 0) + 1;
            const ad = await createCourseAd(selectedCourse.id, nextAdNumber, user?.id);
            setCourseAds((previous) => [...previous, ad as CourseAd]);
            toast.success(isRTL ? "تم إضافة إعلان جديد" : "New ad added successfully");
        } catch (error) {
            console.error("Error adding ad:", error);
            toast.error(isRTL ? "حدث خطأ أثناء إضافة الإعلان" : "Error adding ad");
        }
    };

    const handleUpdateAd = async (adId: string, updates: Partial<CourseAd>) => {
        try {
            await updateCourseAd(adId, updates, user?.id);
            setCourseAds((previous) => previous.map((ad) => ad.id === adId ? { ...ad, ...updates } : ad));
            toast.success(isRTL ? "تم تحديث الإعلان" : "Ad updated successfully");
        } catch (error) {
            console.error("Error updating ad:", error);
            toast.error(isRTL ? "حدث خطأ أثناء تحديث الإعلان" : "Error updating ad");
        }
    };

    const handleDeleteAd = async (adId: string) => {
        if (!confirm(isRTL ? "هل أنت متأكد من حذف هذا الإعلان؟" : "Are you sure you want to delete this ad?")) return;
        try {
            await deleteCourseAd(adId);
            setCourseAds((previous) => previous.filter((ad) => ad.id !== adId));
            toast.success(isRTL ? "تم حذف الإعلان" : "Ad deleted successfully");
        } catch (error) {
            console.error("Error deleting ad:", error);
            toast.error(isRTL ? "حدث خطأ أثناء حذف الإعلان" : "Error deleting ad");
        }
    };

    const openCourseDetails = async (course: Course, tab: string = 'beneficiaries') => {
        setSelectedCourse(course);
        setIsDetailsOpen(true);
        setCourseAds([]);
        setBeneficiaryTabSearch('');
        setAttendanceSearch('');
        // All branch volunteers have full organizer access
        setActiveTab(tab);

        try {
            const details = await getCourseDetails(course.id);
            const loadedLectures = details.lectures as CourseLecture[];
            setCourseAds(details.ads as unknown as CourseAd[]);
            setLectures(loadedLectures);
            setBeneficiaries(details.beneficiaries as CourseBeneficiary[]);
            setAttendanceData(details.attendanceByLecture as Record<string, Attendance[]>);

            // Auto-select the latest open non-cancelled lecture for 1-tap mobile attendance
            const openNonCancelled = loadedLectures.filter(
                (l) => l.status !== 'cancelled' && (l.status === 'completed' || isLectureOpen(l.date))
            );
            const defaultLecture =
                openNonCancelled[openNonCancelled.length - 1] ||
                loadedLectures.find((l) => l.status !== 'cancelled') ||
                loadedLectures[0];
            setSelectedAttendanceLectureId(defaultLecture?.id || '');
        } catch (error) {
            console.error('Error fetching course details:', error);
            toast.error(isRTL ? 'فشل في تحميل تفاصيل الكورس' : 'Failed to fetch course details');
        }
    };

    const updateLectureStatus = async (lectureId: string, status: 'scheduled' | 'completed' | 'cancelled') => {
        const targetLecture = lectures.find(l => l.id === lectureId);
        if (status === 'completed' && targetLecture && !isLectureOpen(targetLecture.date)) {
            toast.error(isRTL ? 'لا يمكن إتمام محاضرة تاريخها في المستقبل' : 'Cannot complete a future lecture');
            return;
        }

        const wasCompleted = targetLecture?.status === 'completed';

        try {
            await updateCourseLectureStatus(lectureId, status);
        } catch (error) {
            console.error('Error updating lecture status:', error);
            toast.error(isRTL ? 'فشل تحديث الحالة' : 'Failed to update status');
            return;
        }

        const nextLectures = lectures.map(l => l.id === lectureId ? { ...l, status } : l);
        setLectures(nextLectures);

        if (selectedCourse) {
            const nextCourseLectures = nextLectures.map(l => ({ status: l.status }));
            setSelectedCourse(prev => prev ? { ...prev, course_lectures: nextCourseLectures } : prev);
            setCourses(prevCourses => {
                const updatedCourses = prevCourses.map(course =>
                    course.id === selectedCourse.id
                        ? { ...course, course_lectures: nextCourseLectures }
                        : course
                );
                if (user?.id) {
                    setLocalCache(`rtc_branch_courses_data_${user.id}`, { courses: updatedCourses }, CACHE_TTL.short);
                }
                return updatedCourses;
            });
        }

        toast.success(isRTL ? 'تم التحديث' : 'Updated');

        // If marked as completed, create trainer participation in background-safe try/catch
        // Only register if lecture was NOT already completed (prevent duplicate)
        if (status === 'completed' && selectedCourse && !wasCompleted) {
            try {
                await createTrainerParticipation(selectedCourse, lectureId);
            } catch (error) {
                console.error('Error creating trainer participation:', error);
            }
        }
    };

    // Create trainer participation when lecture is completed
    // Always logs in trainer_lecture_records (name + phone, no account needed)
    // Additionally logs in activity_submissions if the trainer has a system profile
    const createTrainerParticipation = async (course: Course, lectureId: string) => {
        try {
            const lecture = lectures.find((item) => item.id === lectureId);
            if (!lecture) return;
            await createCourseTrainerParticipation({
                course,
                lectureId,
                lectureNumber: lecture.lecture_number,
                lectureDate: lecture.date,
            });
        } catch (error) {
            console.error('Error in createTrainerParticipation:', error);
        }
    };

    const isLectureOpen = (dateStr: string) => {
        // Use parseISO to avoid UTC midnight timezone shift (+03:00 would make it previous day)
        const lectureDate = parseISO(dateStr);
        const now = new Date();
        lectureDate.setHours(0, 0, 0, 0);
        now.setHours(0, 0, 0, 0);
        return now >= lectureDate;
    };

    const studentStatsByPhone = useMemo(() => {
        const completedLectureIds = new Set(lectures.filter((lecture) => lecture.status === 'completed').map((lecture) => lecture.id));
        const attendanceCountByPhone = new Map<string, number>();

        Object.entries(attendanceData).forEach(([lectureId, attendance]) => {
            if (!completedLectureIds.has(lectureId)) return;
            attendance.forEach((record) => {
                if (record.status === 'present') {
                    attendanceCountByPhone.set(record.student_phone, (attendanceCountByPhone.get(record.student_phone) || 0) + 1);
                }
            });
        });

        const totalCompleted = completedLectureIds.size;
        return new Map(beneficiaries.map((beneficiary) => {
            const attended = attendanceCountByPhone.get(beneficiary.phone) || 0;
            return [beneficiary.phone, {
                attended,
                missed: totalCompleted - attended,
                rate: totalCompleted > 0 ? Math.round((attended / totalCompleted) * 100) : 0,
            }];
        }));
    }, [attendanceData, beneficiaries, lectures]);

    const getStudentStats = (studentPhone: string) =>
        studentStatsByPhone.get(studentPhone) || { attended: 0, missed: 0, rate: 0 };

    const toggleBeneficiaryAttendance = async (lectureId: string, beneficiary: CourseBeneficiary) => {
        const targetLecture = lectures.find(l => l.id === lectureId);
        if (targetLecture && targetLecture.status !== 'completed' && !isLectureOpen(targetLecture.date)) {
            toast.error(isRTL ? 'لا يمكن تسجيل الحضور لمحاضرة تاريخها في المستقبل' : 'Cannot mark attendance for a future lecture');
            return;
        }

        const key = `${lectureId}:${beneficiary.phone}`;
        if (savingAttendanceKey === key) return;
        setSavingAttendanceKey(key);

        const existingAttendance = attendanceData[lectureId]?.find(a => a.student_phone === beneficiary.phone);

        try {
            const attendance = await toggleCourseAttendance({
                lectureId,
                existingAttendanceId: existingAttendance?.id,
                beneficiary,
                userId: user?.id,
            });

            if (existingAttendance) {
                setAttendanceData(prev => ({
                    ...prev,
                    [lectureId]: (prev[lectureId] || []).filter(a => a.id !== existingAttendance.id)
                }));
            } else {
                setAttendanceData(prev => ({
                    ...prev,
                    [lectureId]: [...(prev[lectureId] || []), attendance as Attendance]
                }));
            }
        } catch (error) {
            console.error('Error toggling attendance:', error);
            toast.error(isRTL ? 'فشل تحديث الحضور' : 'Failed to update attendance');
        } finally {
            setSavingAttendanceKey((prev) => (prev === key ? null : prev));
        }
    };

    const formatTime = (timeStr: string | null) => {
        if (!timeStr) return '';
        try {
            const [hours, minutes] = timeStr.split(':').map(Number);
            const date = new Date();
            date.setHours(hours, minutes);
            return format(date, 'h:mm a', { locale });
        } catch {
            return timeStr;
        }
    };

    const getRoomLabel = useCallback((room: string) => rooms[room]?.[language as 'en' | 'ar'] || room, [rooms, language]);

    const getProgress = (course: Course) => {
        const completed = course.course_lectures?.filter(l => l.status === 'completed').length || 0;
        return { completed, total: course.total_lectures };
    };

    const togglePinCourse = (courseId: string, e?: React.MouseEvent) => {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        setPinnedCourseIds(prev => {
            const isPinned = prev.includes(courseId);
            const next = isPinned ? prev.filter(id => id !== courseId) : [courseId, ...prev];
            if (user) {
                try {
                    localStorage.setItem(`rtc_pinned_courses_${user.id}`, JSON.stringify(next));
                } catch {
                    // Ignore storage errors
                }
            }
            toast.success(
                isRTL
                    ? (isPinned ? 'تم إلغاء تثبيت الكورس' : 'تم تثبيت الكورس في المقدمة 📌')
                    : (isPinned ? 'Course unpinned' : 'Course pinned to top 📌')
            );
            return next;
        });
    };

    const getCourseStatus = (course: Course): 'completed' | 'upcoming' | 'active' => {
        const totalLecs = Number(course.total_lectures) || 0;
        const finishedLectures = course.course_lectures?.filter((lecture) =>
            lecture.status === 'completed' || lecture.status === 'cancelled'
        ).length || 0;

        if (totalLecs > 0 && finishedLectures >= totalLecs) {
            return 'completed';
        }

        if (course.start_date) {
            const startDate = new Date(course.start_date);
            startDate.setHours(0, 0, 0, 0);
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            if (startDate > today && finishedLectures === 0) {
                return 'upcoming';
            }
        }

        return 'active';
    };

    const availableRooms = useMemo(() => {
        const roomIds = Array.from(new Set(courses.map(c => c.room).filter(Boolean)));
        return roomIds.map(roomId => ({
            id: roomId,
            label: getRoomLabel(roomId)
        }));
    }, [courses, getRoomLabel]);

    const filteredCourses = useMemo(() => {
        return courses
            .filter(course => {
                // 1. Text Search Filter
                if (searchQuery.trim()) {
                    const q = searchQuery.toLowerCase().trim();
                    const nameMatch = course.name?.toLowerCase().includes(q);
                    const trainerName = getTrainerDisplayName(course, isRTL).toLowerCase();
                    const trainerMatch = trainerName.includes(q) || (course.trainer_name && course.trainer_name.toLowerCase().includes(q));
                    const roomLabel = getRoomLabel(course.room).toLowerCase();
                    const roomMatch = roomLabel.includes(q) || (course.room && course.room.toLowerCase().includes(q));
                    if (!nameMatch && !trainerMatch && !roomMatch) return false;
                }

                // 2. Status Filter
                if (statusFilter !== 'all') {
                    const status = getCourseStatus(course);
                    if (status !== statusFilter) return false;
                }

                // 3. Room Filter
                if (roomFilter !== 'all') {
                    if (course.room !== roomFilter) return false;
                }

                // 4. Month Filter (overlap between course start/end date and selected month)
                if (filterDate) {
                    const selDate = new Date(filterDate);
                    const selYear = selDate.getFullYear();
                    const selMonth = selDate.getMonth();

                    const firstDay = new Date(selYear, selMonth, 1);
                    const lastDay = new Date(selYear, selMonth + 1, 0);

                    const start = course.start_date ? new Date(course.start_date) : null;
                    const end = course.end_date ? new Date(course.end_date) : null;

                    if (!start) return false;

                    start.setHours(0, 0, 0, 0);
                    if (end) end.setHours(0, 0, 0, 0);
                    firstDay.setHours(0, 0, 0, 0);
                    lastDay.setHours(0, 0, 0, 0);

                    const isOverlap = start <= lastDay && (!end || end >= firstDay);
                    if (!isOverlap) return false;
                }

                // 5. Only Pinned Filter
                if (onlyPinned) {
                    if (!pinnedCourseIds.includes(course.id)) return false;
                }

                return true;
            })
            .sort((a, b) => {
                // 1. Pinned courses always stay on top
                const aPinned = pinnedCourseIds.includes(a.id);
                const bPinned = pinnedCourseIds.includes(b.id);
                if (aPinned && !bPinned) return -1;
                if (!aPinned && bPinned) return 1;

                // 2. Sort by user selection
                if (sortBy === 'name-asc') {
                    return a.name.localeCompare(b.name, isRTL ? 'ar' : 'en');
                }
                if (sortBy === 'name-desc') {
                    return b.name.localeCompare(a.name, isRTL ? 'ar' : 'en');
                }
                if (sortBy === 'date-asc') {
                    const timeA = a.start_date ? new Date(a.start_date).getTime() : 0;
                    const timeB = b.start_date ? new Date(b.start_date).getTime() : 0;
                    return timeA - timeB;
                }
                if (sortBy === 'date-desc') {
                    const timeA = a.start_date ? new Date(a.start_date).getTime() : 0;
                    const timeB = b.start_date ? new Date(b.start_date).getTime() : 0;
                    return timeB - timeA;
                }
                if (sortBy === 'lectures-desc') {
                    const progA = getProgress(a);
                    const remA = Math.max(0, (Number(a.total_lectures) || 0) - progA.completed);
                    const progB = getProgress(b);
                    const remB = Math.max(0, (Number(b.total_lectures) || 0) - progB.completed);
                    return remB - remA;
                }
                if (sortBy === 'lectures-asc') {
                    const progA = getProgress(a);
                    const remA = Math.max(0, (Number(a.total_lectures) || 0) - progA.completed);
                    const progB = getProgress(b);
                    const remB = Math.max(0, (Number(b.total_lectures) || 0) - progB.completed);
                    return remA - remB;
                }
                return 0;
            });
    }, [courses, searchQuery, statusFilter, roomFilter, filterDate, onlyPinned, pinnedCourseIds, sortBy, isRTL, getRoomLabel]);

    // Reset pagination to first batch whenever filters or sorting changes
    useEffect(() => {
        setVisibleCount(MY_COURSES_PAGE_SIZE);
    }, [searchQuery, statusFilter, roomFilter, filterDate, onlyPinned, sortBy]);

    const visibleCourses = useMemo(() => {
        return filteredCourses.slice(0, visibleCount);
    }, [filteredCourses, visibleCount]);

    const hasMore = visibleCount < filteredCourses.length;

    // Infinite scroll observer
    useEffect(() => {
        if (!hasMore) return;
        const sentinel = sentinelRef.current;
        if (!sentinel) return;

        if (typeof IntersectionObserver === 'undefined') return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0]?.isIntersecting) {
                    setVisibleCount((prev) => Math.min(prev + MY_COURSES_PAGE_SIZE, filteredCourses.length));
                }
            },
            { rootMargin: '200px' }
        );

        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [hasMore, filteredCourses.length]);

    const hasActiveFilters = Boolean(
        searchQuery.trim() ||
        statusFilter !== 'all' ||
        roomFilter !== 'all' ||
        filterDate ||
        sortBy !== 'date-desc' ||
        onlyPinned
    );

    const resetFilters = () => {
        setSearchQuery('');
        setStatusFilter('all');
        setRoomFilter('all');
        setFilterDate('');
        setSortBy('date-desc');
        setOnlyPinned(false);
        setVisibleCount(MY_COURSES_PAGE_SIZE);
    };

    // Beneficiary CRUD
    const addBeneficiary = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!selectedCourse || addingBeneficiary) return;
        const validationError = validateCourseBeneficiary(
            newBeneficiary.name,
            newBeneficiary.phone,
            newBeneficiary.national_id,
            isRTL ? 'ar' : 'en',
        );
        if (validationError) {
            toast.error(validationError);
            return;
        }
        setAddingBeneficiary(true);
        try {
            const beneficiary = await addCourseBeneficiary(selectedCourse.id, user?.id, newBeneficiary);
            setBeneficiaries((previous) => [...previous, beneficiary as CourseBeneficiary]);
            setNewBeneficiary({ name: "", phone: "", national_id: "" });
            toast.success(isRTL ? "تم إضافة المستفيد" : "Beneficiary added");
            setTimeout(() => beneficiaryNameInputRef.current?.focus(), 0);
        } catch (error: unknown) {
            console.error("Error adding beneficiary:", error);
            toast.error(getErrorMessage(error, isRTL, isRTL ? "فشل إضافة المستفيد" : "Failed to add beneficiary"));
        } finally {
            setAddingBeneficiary(false);
        }
    };

    const updateBeneficiary = async () => {
        if (!editingBeneficiary) return;
        const validationError = validateCourseBeneficiary(
            editingBeneficiary.name,
            editingBeneficiary.phone,
            editingBeneficiary.national_id,
            isRTL ? 'ar' : 'en',
        );
        if (validationError) {
            toast.error(validationError);
            return;
        }
        try {
            await updateCourseBeneficiary(editingBeneficiary);
            setBeneficiaries((previous) => previous.map((beneficiary) => beneficiary.id === editingBeneficiary.id ? editingBeneficiary : beneficiary));
            setEditingBeneficiary(null);
            setIsEditStudentDialogOpen(false);
            toast.success(isRTL ? "تم تحديث البيانات" : "Beneficiary updated");
        } catch (error) {
            console.error("Error updating beneficiary:", error);
            toast.error(getErrorMessage(error, isRTL, isRTL ? "فشل التحديث" : "Failed to update"));
        }
    };

    const exportCourseToExcel = async (course: Course) => {
        try {
            await exportCourseReportToXlsx({
                course,
                isRTL,
                getRoomLabel: room => rooms[room]?.[language as 'en' | 'ar'] || room,
                getDayLabel: day => DAYS_LABELS[day]?.[language as 'en' | 'ar'],
            });
        } catch (error) {
            console.error('Export error:', error);
            toast.error(isRTL ? 'فشل التصدير' : 'Export failed');
        }
    };

    const confirmDeleteBeneficiary = (beneficiary: CourseBeneficiary) => {
        setBeneficiaryToDelete(beneficiary);
        setIsDeleteConfirmOpen(true);
    };

    const deleteBeneficiary = async () => {
        if (!beneficiaryToDelete) return;
        try {
            await deleteCourseBeneficiary(beneficiaryToDelete.id);
            setBeneficiaries((previous) => previous.filter((beneficiary) => beneficiary.id !== beneficiaryToDelete.id));
            toast.success(isRTL ? "تم حذف المستفيد" : "Beneficiary deleted");
        } catch (error) {
            console.error("Error deleting beneficiary:", error);
            toast.error(isRTL ? "فشل الحذف" : "Failed to delete");
        } finally {
            setBeneficiaryToDelete(null);
            setIsDeleteConfirmOpen(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    return (
        <div className="space-y-4 sm:space-y-6 w-full max-w-full min-w-0">
            {/* Header */}
            <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
                    <GraduationCap className="h-6 w-6 sm:h-7 sm:w-7 shrink-0 text-primary" />
                    <span className="truncate">{isRTL ? 'كورساتي' : 'My Courses'}</span>
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                    {isRTL ? 'كورسات الفرع — كل المتطوعين يقدروا يتابعوا وينظموا' : 'Branch courses — all volunteers can organise and follow up'}
                </p>
            </div>

            {/* Search, Filter & Pin Bar */}
            <div className="flex flex-col gap-3 bg-card p-3 sm:p-4 rounded-xl border shadow-sm w-full min-w-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-stretch lg:items-center gap-2.5 w-full min-w-0">
                    {/* Search Input */}
                    <div className="relative sm:col-span-2 lg:flex-1 lg:min-w-[220px] min-w-0">
                        <Search className="absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                        <Input
                            placeholder={isRTL ? 'بحث باسم الكورس أو المدرب أو القاعة...' : 'Search by course, trainer, or room...'}
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="ltr:pl-9 ltr:pr-9 rtl:pr-9 rtl:pl-9 h-10 bg-background w-full"
                        />
                        {searchQuery && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="absolute ltr:right-1 rtl:left-1 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground hover:text-foreground"
                                onClick={() => setSearchQuery('')}
                            >
                                <X className="w-3.5 h-3.5" />
                            </Button>
                        )}
                    </div>

                    {/* Month Filter Popover */}
                    <div className="relative w-full lg:w-44 min-w-0">
                        <Popover open={isMonthPickerOpen} onOpenChange={setIsMonthPickerOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    className={cn(
                                        "w-full justify-start text-start font-normal h-10 bg-background border border-input",
                                        filterDate ? (isRTL ? "pl-9" : "pr-9") : "",
                                        !filterDate && "text-muted-foreground"
                                    )}
                                >
                                    <Calendar className="ltr:mr-2 rtl:ml-2 h-4 w-4 shrink-0 text-muted-foreground" />
                                    <span className="truncate">
                                        {filterDate ? (
                                            format(new Date(filterDate), "LLLL yyyy", { locale: isRTL ? ar : undefined })
                                        ) : (
                                            isRTL ? 'تصفية بالشهر' : 'Filter by month'
                                        )}
                                    </span>
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                                <MonthPicker
                                    selected={filterDate ? new Date(filterDate) : undefined}
                                    onSelect={(date) => {
                                        setFilterDate(format(date, 'yyyy-MM-dd'));
                                        setIsMonthPickerOpen(false);
                                    }}
                                />
                            </PopoverContent>
                        </Popover>
                        {filterDate && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="absolute ltr:right-1.5 rtl:left-1.5 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-transparent"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setFilterDate('');
                                }}
                            >
                                <X className="w-3.5 h-3.5" />
                            </Button>
                        )}
                    </div>

                    {/* Sort Select */}
                    <div className="w-full lg:w-44 min-w-0">
                        <Select value={sortBy} onValueChange={(val: CourseSortOption) => setSortBy(val)}>
                            <SelectTrigger className="h-10 bg-background w-full gap-1.5">
                                <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                <SelectValue placeholder={isRTL ? 'ترتيب حسب' : 'Sort by'} />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="date-desc">{isRTL ? 'الأحدث تاريخاً' : 'Newest'}</SelectItem>
                                <SelectItem value="date-asc">{isRTL ? 'الأقدم تاريخاً' : 'Oldest'}</SelectItem>
                                <SelectItem value="name-asc">{isRTL ? 'الاسم (أ-ي)' : 'Name (A-Z)'}</SelectItem>
                                <SelectItem value="name-desc">{isRTL ? 'الاسم (ي-أ)' : 'Name (Z-A)'}</SelectItem>
                                <SelectItem value="lectures-desc">{isRTL ? 'الأكثر محاضرات متبقية' : 'Most lectures remaining'}</SelectItem>
                                <SelectItem value="lectures-asc">{isRTL ? 'الأقل محاضرات متبقية' : 'Least lectures remaining'}</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Status Filter */}
                    <div className="w-full lg:w-36 min-w-0">
                        <Select value={statusFilter} onValueChange={(val: 'all' | 'active' | 'upcoming' | 'completed') => setStatusFilter(val)}>
                            <SelectTrigger className="h-10 bg-background w-full">
                                <SelectValue placeholder={isRTL ? 'حالة الكورس' : 'Status'} />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">{isRTL ? 'كل الحالات' : 'All Statuses'}</SelectItem>
                                <SelectItem value="active">{isRTL ? 'قيد التنفيذ' : 'Active'}</SelectItem>
                                <SelectItem value="upcoming">{isRTL ? 'قادم' : 'Upcoming'}</SelectItem>
                                <SelectItem value="completed">{isRTL ? 'مكتمل' : 'Completed'}</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Room Filter */}
                    {availableRooms.length > 0 && (
                        <div className="w-full lg:w-36 min-w-0">
                            <Select value={roomFilter} onValueChange={setRoomFilter}>
                                <SelectTrigger className="h-10 bg-background w-full">
                                    <SelectValue placeholder={isRTL ? 'القاعة' : 'Room'} />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">{isRTL ? 'كل القاعات' : 'All Rooms'}</SelectItem>
                                    {availableRooms.map(r => (
                                        <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    {/* Pinned & Reset Actions */}
                    <div className="flex items-center gap-2 sm:col-span-2 lg:w-auto min-w-0">
                        <Button
                            type="button"
                            variant={onlyPinned ? "default" : "outline"}
                            onClick={() => setOnlyPinned(prev => !prev)}
                            className={cn(
                                "h-10 flex-1 sm:flex-initial gap-1.5 whitespace-nowrap transition-all",
                                onlyPinned ? "bg-primary text-primary-foreground font-medium shadow-sm" : "bg-background"
                            )}
                        >
                            <Pin className={cn("w-4 h-4 shrink-0", onlyPinned && "fill-current")} />
                            <span className="truncate">{isRTL ? 'المثبتة فقط' : 'Pinned only'}</span>
                            {pinnedCourseIds.length > 0 && (
                                <Badge
                                    variant={onlyPinned ? "secondary" : "default"}
                                    className={cn(
                                        "h-5 px-1.5 text-[10px] ltr:ml-1 rtl:mr-1 shrink-0",
                                        onlyPinned && "bg-background/20 text-primary-foreground"
                                    )}
                                >
                                    {pinnedCourseIds.length}
                                </Badge>
                            )}
                        </Button>

                        {hasActiveFilters && (
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={resetFilters}
                                className="h-10 px-3 text-muted-foreground hover:text-foreground gap-1 text-xs shrink-0"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>{isRTL ? 'إعادة ضبط' : 'Reset'}</span>
                            </Button>
                        )}
                    </div>
                </div>

                {/* Sub-bar: stats and active info */}
                <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 px-1 flex-wrap gap-2">
                    <div>
                        {isRTL ? (
                            <span>
                                عرض <strong className="text-foreground font-semibold">{visibleCourses.length}</strong>
                                {filteredCourses.length !== visibleCourses.length && (
                                    <> من أصل <strong className="text-foreground font-semibold">{filteredCourses.length}</strong></>
                                )}
                                {courses.length !== filteredCourses.length && (
                                    <> (إجمالي الكورسات: <strong className="text-foreground font-semibold">{courses.length}</strong>)</>
                                )}
                                {' '}كورس
                            </span>
                        ) : (
                            <span>
                                Showing <strong className="text-foreground font-semibold">{visibleCourses.length}</strong>
                                {filteredCourses.length !== visibleCourses.length && (
                                    <> of <strong className="text-foreground font-semibold">{filteredCourses.length}</strong></>
                                )}
                                {courses.length !== filteredCourses.length && (
                                    <> ({courses.length} total)</>
                                )}
                                {' '}courses
                            </span>
                        )}
                    </div>
                    {pinnedCourseIds.length > 0 && (
                        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                            <Pin className="w-3 h-3 text-primary fill-primary shrink-0" />
                            {isRTL ? `${pinnedCourseIds.length} كورس مثبت في المقدمة` : `${pinnedCourseIds.length} pinned to top`}
                        </span>
                    )}
                </div>
            </div>

            {/* Courses Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 w-full min-w-0">
                {visibleCourses.map(course => {
                    const progress = getProgress(course);
                    const totalLectures = Math.max(0, Number(course.total_lectures) || 0);
                    const remaining = Math.max(0, totalLectures - progress.completed);
                    const progressPercent = totalLectures > 0 ? Math.min(100, Math.round((progress.completed / totalLectures) * 100)) : 0;
                    const isPinned = pinnedCourseIds.includes(course.id);
                    const status = getCourseStatus(course);
                    const trainerDisplayName = getTrainerDisplayName(course, isRTL);
                    const roomLabel = getRoomLabel(course.room);

                    return (
                        <Card
                            key={course.id}
                            className={cn(
                                "min-w-0 w-full max-w-full overflow-hidden flex flex-col justify-between rounded-xl transition-all duration-200 hover:shadow-md",
                                isPinned && "border-primary/50 shadow-sm bg-primary/[0.015] dark:bg-primary/[0.03]"
                            )}
                        >
                            <CardHeader className="p-3.5 sm:p-5 pb-2.5 sm:pb-3 space-y-2">
                                <div className="flex justify-between items-center gap-2 min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                        {isPinned && (
                                            <Badge variant="secondary" className="gap-1 text-[10px] h-5 px-1.5 bg-primary/10 text-primary border border-primary/20">
                                                <Pin className="w-2.5 h-2.5 fill-primary shrink-0" />
                                                <span>{isRTL ? 'مثبت' : 'Pinned'}</span>
                                            </Badge>
                                        )}
                                        {status === 'active' && (
                                            <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20">
                                                {isRTL ? 'قيد التنفيذ' : 'Active'}
                                            </Badge>
                                        )}
                                        {status === 'upcoming' && (
                                            <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-blue-500/30 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20">
                                                {isRTL ? 'قادم' : 'Upcoming'}
                                            </Badge>
                                        )}
                                        {status === 'completed' && (
                                            <Badge variant="outline" className="text-[10px] h-5 px-1.5 border-muted-foreground/30 text-muted-foreground bg-muted/40">
                                                {isRTL ? 'مكتمل' : 'Completed'}
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={(e) => togglePinCourse(course.id, e)}
                                            title={isPinned ? (isRTL ? 'إلغاء التثبيت' : 'Unpin course') : (isRTL ? 'تثبيت في الأعلى' : 'Pin to top')}
                                            className={cn(
                                                "h-8 w-8 rounded-lg transition-colors",
                                                isPinned ? "text-primary bg-primary/10 hover:bg-primary/20" : "text-muted-foreground hover:text-foreground"
                                            )}
                                        >
                                            <Pin className={cn("w-4 h-4", isPinned && "fill-primary")} />
                                        </Button>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg">
                                                    <MoreHorizontal className="w-4 h-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem onClick={() => togglePinCourse(course.id)}>
                                                    <Pin className={cn("w-4 h-4 ltr:mr-2 rtl:ml-2", isPinned && "fill-current text-primary")} />
                                                    {isPinned ? (isRTL ? 'إلغاء التثبيت' : 'Unpin Course') : (isRTL ? 'تثبيت في الأعلى' : 'Pin to Top')}
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => openCourseDetails(course)}>
                                                    <BookOpen className="w-4 h-4 ltr:mr-2 rtl:ml-2" />
                                                    {isRTL ? 'التفاصيل والحضور' : 'Details & Attendance'}
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => exportCourseToExcel(course)}>
                                                    <Download className="w-4 h-4 ltr:mr-2 rtl:ml-2" />
                                                    {isRTL ? 'تصدير Excel' : 'Export Excel'}
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                </div>
                                <div className="min-w-0">
                                    <CardTitle className="text-base sm:text-lg font-bold leading-snug line-clamp-2 break-words" title={course.name}>
                                        {course.name}
                                    </CardTitle>
                                    {trainerDisplayName && (
                                        <CardDescription className="text-xs sm:text-sm line-clamp-1 break-words mt-1" title={trainerDisplayName}>
                                            {trainerDisplayName}
                                        </CardDescription>
                                    )}
                                </div>
                            </CardHeader>
                            <CardContent className="p-3.5 sm:p-5 pt-0 flex-1 flex flex-col justify-between gap-3 min-w-0">
                                <div className="space-y-2.5 text-xs sm:text-sm min-w-0">
                                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                                        <div className="inline-flex items-center gap-1.5 text-muted-foreground bg-muted/40 dark:bg-muted/20 rounded-lg px-2.5 py-1.5 max-w-full min-w-0">
                                            <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-primary/80" />
                                            <span className="truncate font-medium text-foreground/85" title={roomLabel}>
                                                {roomLabel}
                                            </span>
                                        </div>
                                        <div className="inline-flex items-center gap-1.5 text-muted-foreground bg-muted/40 dark:bg-muted/20 rounded-lg px-2.5 py-1.5 shrink-0">
                                            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-primary/80" />
                                            <span className="font-medium text-foreground/85 whitespace-nowrap" dir="ltr">
                                                {formatTime(course.schedule_time)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-2 text-muted-foreground min-w-0">
                                        <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 mt-0.5" />
                                        <div className="flex flex-wrap gap-1 min-w-0 flex-1">
                                            {course.schedule_days.map(d => (
                                                <span
                                                    key={d}
                                                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] sm:text-xs font-medium bg-secondary/70 text-secondary-foreground"
                                                >
                                                    {DAYS_LABELS[d]?.[language as 'en' | 'ar'] || d}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2.5 pt-2.5 border-t border-border/60 min-w-0">
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm text-muted-foreground flex-wrap">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                                <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                                                <span className="font-medium text-foreground/90">
                                                    {course.total_lectures} {isRTL ? 'محاضرة' : 'lectures'}
                                                </span>
                                            </div>
                                            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
                                                {isRTL ? 'متبقي: ' : 'Remaining: '}
                                                <strong className="text-foreground">{remaining}</strong>
                                            </span>
                                        </div>
                                        <div className="w-full bg-muted/70 h-1.5 rounded-full overflow-hidden">
                                            <div
                                                className={cn(
                                                    "h-full rounded-full transition-all duration-300",
                                                    status === 'completed' ? "bg-emerald-500" : "bg-primary"
                                                )}
                                                style={{ width: `${progressPercent}%` }}
                                            />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => openCourseDetails(course, 'beneficiaries')}
                                            className="w-full h-9 text-xs font-medium gap-1.5 bg-primary/10 hover:bg-primary/15 text-primary border border-primary/15"
                                        >
                                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                                            <span className="truncate">{isRTL ? 'التفاصيل والحضور' : 'Details & Attendance'}</span>
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => openCourseDetails(course, 'sheet')}
                                            className="w-full h-9 text-xs font-medium gap-1.5 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                                        >
                                            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                                            <span className="truncate">{isRTL ? 'تسجيل الحضور' : 'Take Attendance'}</span>
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    );
                })}
                {courses.length === 0 && !loading && (
                    <div className="col-span-full flex flex-col items-center justify-center p-8 border rounded-lg border-dashed text-muted-foreground">
                        <BookOpen className="w-12 h-12 mb-2 opacity-20" />
                        <p>{isRTL ? 'لا توجد كورسات في فرعك حالياً' : 'No courses found in your branch'}</p>
                    </div>
                )}
                {courses.length > 0 && filteredCourses.length === 0 && (
                    <div className="col-span-full flex flex-col items-center justify-center p-8 border rounded-xl border-dashed bg-muted/20 text-muted-foreground">
                        <Search className="w-10 h-10 mb-3 opacity-30 text-muted-foreground" />
                        <p className="font-medium text-foreground text-sm mb-1">{isRTL ? 'لم يتم العثور على أي كورسات تطابق معايير البحث والفلترة' : 'No courses match your search and filter criteria'}</p>
                        <p className="text-xs text-muted-foreground mb-4">{isRTL ? 'جرّب تغيير كلمات البحث أو إعادة ضبط الفلاتر' : 'Try adjusting your search terms or resetting filters'}</p>
                        <Button variant="outline" size="sm" onClick={resetFilters} className="gap-1.5 text-xs">
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{isRTL ? 'إعادة ضبط الفلاتر' : 'Reset Filters'}</span>
                        </Button>
                    </div>
                )}
            </div>

            {/* Lazy Loading Sentinel & Load More Action */}
            {hasMore && (
                <div className="flex flex-col items-center justify-center pt-3 pb-2 gap-2 w-full">
                    <div ref={sentinelRef} className="h-4 w-full pointer-events-none" aria-hidden="true" />
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setVisibleCount(prev => Math.min(prev + MY_COURSES_PAGE_SIZE, filteredCourses.length))}
                        className="h-9 px-5 gap-2 text-xs font-medium bg-background shadow-xs hover:bg-muted"
                    >
                        <span>{isRTL ? 'عرض المزيد من الكورسات' : 'Load more courses'}</span>
                        <span className="text-[11px] text-muted-foreground">
                            ({filteredCourses.length - visibleCourses.length} {isRTL ? 'متبقي' : 'remaining'})
                        </span>
                    </Button>
                </div>
            )}

            <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
                {(() => {
                    const indexedBeneficiaries = beneficiaries.map((b, index) => ({
                        beneficiary: b,
                        orderNumber: index + 1,
                    }));
                    const filteredTabBeneficiaries = indexedBeneficiaries.filter(({ beneficiary: b }) =>
                        b.name.toLowerCase().includes(beneficiaryTabSearch.toLowerCase()) ||
                        b.phone.includes(beneficiaryTabSearch) ||
                        (b.national_id && b.national_id.includes(beneficiaryTabSearch))
                    );
                    const filteredAttendanceBeneficiaries = indexedBeneficiaries.filter(({ beneficiary: b }) =>
                        !attendanceSearch.trim() ||
                        b.name.toLowerCase().includes(attendanceSearch.toLowerCase()) ||
                        b.phone.includes(attendanceSearch) ||
                        (b.national_id && b.national_id.includes(attendanceSearch))
                    );
                    const activeAttendanceLecture =
                        lectures.find((l) => l.id === selectedAttendanceLectureId) ||
                        lectures.find((l) => l.status !== 'cancelled') ||
                        lectures[0];
                    return (
                        <DialogContent className="w-full h-full sm:w-[calc(100%-1.5rem)] sm:max-w-4xl sm:max-h-[90vh] p-0 overflow-hidden flex flex-col rounded-none sm:rounded-2xl">
                            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full h-full flex flex-col">
                                <div className="flex flex-col h-full bg-background overflow-hidden">
                                    {/* Sticky Header */}
                                    <div className="border-b shrink-0 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
                                        <DialogHeader className="p-4 sm:p-6 pb-2 text-center sm:text-center flex flex-col items-center justify-center relative">
                                            <DialogTitle className="text-xl sm:text-2xl font-bold text-center w-full mt-2 sm:mt-0 px-8">
                                                {selectedCourse?.name}
                                            </DialogTitle>
                                            <DialogDescription className="text-center w-full mt-1">
                                                {selectedCourse?.trainer_name} {selectedCourse?.room && ` - ${rooms[selectedCourse.room]?.[language as 'en' | 'ar'] || selectedCourse.room}`}
                                            </DialogDescription>
                                        </DialogHeader>

                                        {/* Tabs Header Selection */}
                                        <div className="px-4 sm:px-6 pb-3">
                                            <div className="overflow-x-auto -mx-2 px-2 pb-0.5 scrollbar-none">
                                                <TabsList className="flex w-full h-auto p-1 bg-muted/50 rounded-xl gap-0.5 xs:gap-1">
                                                    {isOrganizer && (
                                                        <>
                                                            <TabsTrigger
                                                                value="beneficiaries"
                                                                className="flex-1 sm:flex-initial px-1.5 xs:px-2.5 sm:px-6 py-2 text-[10px] xs:text-xs sm:text-sm font-medium rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all duration-200 text-center whitespace-nowrap"
                                                            >
                                                                <span className="flex items-center gap-1.5 justify-center w-full">
                                                                    <Users className="w-3.5 h-3.5" />
                                                                    <span>{isRTL ? 'المستفيدين' : 'Beneficiaries'}</span>
                                                                </span>
                                                            </TabsTrigger>
                                                            <TabsTrigger
                                                                value="lectures"
                                                                className="flex-1 sm:flex-initial px-1.5 xs:px-2.5 sm:px-6 py-2 text-[10px] xs:text-xs sm:text-sm font-medium rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all duration-200 text-center whitespace-nowrap"
                                                            >
                                                                <span className="flex items-center gap-1.5 justify-center w-full">
                                                                    <BookOpen className="w-3.5 h-3.5" />
                                                                    <span>{isRTL ? 'المحاضرات' : 'Lectures'}</span>
                                                                </span>
                                                            </TabsTrigger>
                                                            <TabsTrigger
                                                                value="sheet"
                                                                className="flex-1 sm:flex-initial px-1.5 xs:px-2.5 sm:px-6 py-2 text-[10px] xs:text-xs sm:text-sm font-medium rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all duration-200 text-center whitespace-nowrap"
                                                            >
                                                                <span className="flex items-center gap-1.5 justify-center w-full">
                                                                    <TableIcon className="w-3.5 h-3.5" />
                                                                    <span>{isRTL ? 'شيت الحضور' : 'Attendance'}</span>
                                                                </span>
                                                            </TabsTrigger>
                                                        </>
                                                    )}
                                                    {isMarketer && (
                                                        <TabsTrigger
                                                            value="marketing"
                                                            className="flex-1 sm:flex-initial px-3 sm:px-6 py-2 text-xs sm:text-sm font-medium rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground transition-all duration-200 text-center whitespace-nowrap"
                                                        >
                                                            <span className="flex items-center gap-1.5 justify-center w-full">
                                                                <Megaphone className="w-3.5 h-3.5" />
                                                                <span>{isRTL ? 'التسويق' : 'Marketing'}</span>
                                                            </span>
                                                        </TabsTrigger>
                                                    )}
                                                </TabsList>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Scrollable Tabs Content Area */}
                                    <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-muted/5 dark:bg-muted/10">
                                        {/* Beneficiaries Tab - Only render if organizer */}
                                        {isOrganizer && (
                                            <TabsContent value="beneficiaries" className="space-y-4 py-0 outline-none">
                                                {/* Action Bar */}
                                                <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                                                    <div className="relative w-full sm:w-72">
                                                        <Search className="absolute ltr:left-3 rtl:right-3 top-2.5 h-4 w-4 text-muted-foreground" />
                                                        <Input
                                                            placeholder={isRTL ? 'بحث عن مستفيد...' : 'Search beneficiary...'}
                                                            value={beneficiaryTabSearch}
                                                            onChange={e => setBeneficiaryTabSearch(e.target.value)}
                                                            className="ltr:pl-9 rtl:pr-9 h-9 bg-background"
                                                        />
                                                    </div>
                                                    <Button
                                                        onClick={() => {
                                                            setEditingBeneficiary(null);
                                                            setNewBeneficiary({ name: '', phone: '', national_id: '' });
                                                            setShowAddForm(!showAddForm);
                                                        }}
                                                        variant={showAddForm ? 'outline' : 'default'}
                                                        className="w-full sm:w-auto h-9"
                                                    >
                                                        {showAddForm ? (
                                                            <>
                                                                <X className="w-4 h-4 ltr:mr-2 rtl:ml-2" />
                                                                {isRTL ? 'إلغاء' : 'Cancel'}
                                                            </>
                                                        ) : (
                                                            <>
                                                                <UserPlus className="w-4 h-4 ltr:mr-2 rtl:ml-2" />
                                                                {isRTL ? 'إضافة مستفيد' : 'Add Beneficiary'}
                                                            </>
                                                        )}
                                                    </Button>
                                                </div>

                                                {/* Add Beneficiary Form */}
                                                {showAddForm && (
                                                    <Card className="border-primary/20 bg-primary/5 dark:bg-primary/10 transition-all duration-300">
                                                        <CardHeader className="pb-3">
                                                            <CardTitle className="text-sm font-semibold flex items-center gap-2 text-primary">
                                                                <UserPlus className="h-4 w-4" />
                                                                {isRTL ? 'إضافة مستفيد جديد' : 'Add New Beneficiary'}
                                                            </CardTitle>
                                                        </CardHeader>
                                                        <CardContent>
                                                            <form onSubmit={addBeneficiary} className="flex flex-col gap-4">
                                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                                                    <div className="space-y-1">
                                                                        <label className="text-[11px] font-semibold text-muted-foreground">{isRTL ? 'الاسم *' : 'Name *'}</label>
                                                                        <Input
                                                                            ref={beneficiaryNameInputRef}
                                                                            placeholder={isRTL ? 'الاسم' : 'Name'}
                                                                            value={newBeneficiary.name}
                                                                            onChange={(e) => setNewBeneficiary({ ...newBeneficiary, name: e.target.value })}
                                                                            className="bg-background h-10"
                                                                            autoComplete="name"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <label className="text-[11px] font-semibold text-muted-foreground">{isRTL ? 'رقم الهاتف *' : 'Phone *'}</label>
                                                                        <Input
                                                                            type="tel"
                                                                            inputMode="tel"
                                                                            dir="ltr"
                                                                            placeholder={isRTL ? '01xxxxxxxxx' : 'Phone'}
                                                                            value={newBeneficiary.phone}
                                                                            onChange={(e) => {
                                                                                const val = e.target.value;
                                                                                if (/^[0-9+]*$/.test(val)) {
                                                                                    setNewBeneficiary({ ...newBeneficiary, phone: val });
                                                                                }
                                                                            }}
                                                                            className="bg-background h-10 font-mono"
                                                                            autoComplete="tel"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1">
                                                                        <label className="text-[11px] font-semibold text-muted-foreground">{isRTL ? 'الرقم القومي (اختياري)' : 'National ID (optional)'}</label>
                                                                        <Input
                                                                            inputMode="numeric"
                                                                            dir="ltr"
                                                                            placeholder={isRTL ? 'الرقم القومي' : 'National ID'}
                                                                            value={newBeneficiary.national_id}
                                                                            onChange={(e) => {
                                                                                const val = e.target.value;
                                                                                if (/^[0-9]*$/.test(val)) {
                                                                                    setNewBeneficiary({ ...newBeneficiary, national_id: val });
                                                                                }
                                                                            }}
                                                                            className="bg-background h-10 font-mono"
                                                                        />
                                                                    </div>
                                                                </div>
                                                                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                                                                    <Button
                                                                        type="button"
                                                                        onClick={() => setShowAddForm(false)}
                                                                        variant="ghost"
                                                                        className="h-10 sm:h-9 w-full sm:w-auto"
                                                                    >
                                                                        {isRTL ? 'إلغاء' : 'Cancel'}
                                                                    </Button>
                                                                    <Button
                                                                        type="submit"
                                                                        disabled={addingBeneficiary}
                                                                        className="h-10 sm:h-9 w-full sm:w-auto bg-primary hover:bg-primary/95 text-primary-foreground font-semibold"
                                                                    >
                                                                        {addingBeneficiary ? (
                                                                            <Loader2 className="w-4 h-4 animate-spin ltr:mr-1.5 rtl:ml-1.5" />
                                                                        ) : (
                                                                            <Plus className="w-4 h-4 ltr:mr-1.5 rtl:ml-1.5" />
                                                                        )}
                                                                        {isRTL ? 'حفظ وإضافة' : 'Save & Add'}
                                                                    </Button>
                                                                </div>
                                                            </form>
                                                        </CardContent>
                                                    </Card>
                                                )}

                                                {/* Mobile Cards View */}
                                                <div className="grid gap-3 sm:hidden">
                                                    {filteredTabBeneficiaries.length === 0 ? (
                                                        <div className="text-center py-8 text-muted-foreground bg-muted/20 rounded-xl border border-dashed text-xs">
                                                            {isRTL ? 'لا يوجد مستفيدين' : 'No beneficiaries found'}
                                                        </div>
                                                    ) : (
                                                        filteredTabBeneficiaries.map(({ beneficiary: b, orderNumber }) => {
                                                            const stats = getStudentStats(b.phone);
                                                            return (
                                                                <Card key={b.id} className="border hover:border-primary/20 transition-all bg-card shadow-sm">
                                                                    <CardContent className="p-3.5 flex flex-col gap-2.5">
                                                                        <div className="flex items-start justify-between gap-2">
                                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                                <span className="h-7 w-7 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                                                                                    {orderNumber}
                                                                                </span>
                                                                                <div className="min-w-0">
                                                                                    <div className="font-semibold text-sm text-foreground truncate">{b.name}</div>
                                                                                    <div className="text-xs text-muted-foreground mt-0.5 font-mono" dir="ltr">{b.phone}</div>
                                                                                    {b.national_id && <div className="text-[11px] text-muted-foreground font-mono" dir="ltr">{b.national_id}</div>}
                                                                                </div>
                                                                            </div>
                                                                            <div className="flex flex-col items-end gap-1 shrink-0">
                                                                                <div className="text-xs font-semibold">
                                                                                    <span className={stats.rate >= 80 ? 'text-green-600 dark:text-green-400' : stats.rate >= 50 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}>
                                                                                        {stats.rate}%
                                                                                    </span>
                                                                                </div>
                                                                            </div>
                                                                        </div>

                                                                        {/* Progress bar */}
                                                                        <div className="w-full bg-muted/60 h-1.5 rounded-full overflow-hidden">
                                                                            <div
                                                                                className={`h-full rounded-full transition-all ${stats.rate >= 80 ? 'bg-green-500' : stats.rate >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                                                                                style={{ width: `${stats.rate}%` }}
                                                                            />
                                                                        </div>

                                                                        <div className="flex items-center justify-between border-t pt-2">
                                                                            <div className="text-xs text-muted-foreground">
                                                                                {isRTL ? `حضور: ${stats.attended} • غياب: ${stats.missed}` : `Present: ${stats.attended} • Absent: ${stats.missed}`}
                                                                            </div>
                                                                            <div className="flex gap-1.5">
                                                                                <Button
                                                                                    size="sm"
                                                                                    variant="outline"
                                                                                    className="h-9 px-3 text-xs font-semibold"
                                                                                    onClick={() => {
                                                                                        setEditingBeneficiary(b);
                                                                                        setIsEditStudentDialogOpen(true);
                                                                                    }}
                                                                                >
                                                                                    <Pencil className="w-3.5 h-3.5 ltr:mr-1 rtl:ml-1" />
                                                                                    {isRTL ? 'تعديل' : 'Edit'}
                                                                                </Button>
                                                                                <Button
                                                                                    size="sm"
                                                                                    variant="ghost"
                                                                                    className="h-9 w-9 p-0 text-destructive hover:bg-destructive/10"
                                                                                    onClick={() => confirmDeleteBeneficiary(b)}
                                                                                >
                                                                                    <Trash2 className="w-4 h-4" />
                                                                                </Button>
                                                                            </div>
                                                                        </div>
                                                                    </CardContent>
                                                                </Card>
                                                            );
                                                        })
                                                    )}
                                                </div>

                                                {/* Desktop View Table */}
                                                <div className="hidden sm:block border rounded-xl overflow-hidden shadow-sm bg-card">
                                                    <Table>
                                                        <TableHeader className="bg-muted/40">
                                                            <TableRow>
                                                                <TableHead className="w-12 text-center">#</TableHead>
                                                                <TableHead>{isRTL ? 'الاسم' : 'Name'}</TableHead>
                                                                <TableHead>{isRTL ? 'رقم الهاتف' : 'Phone'}</TableHead>
                                                                <TableHead>{isRTL ? 'الرقم القومي' : 'National ID'}</TableHead>
                                                                <TableHead className="text-center">{isRTL ? 'إحصائيات الحضور' : 'Attendance Stats'}</TableHead>
                                                                <TableHead className="w-28 text-center">{isRTL ? 'إجراءات' : 'Actions'}</TableHead>
                                                            </TableRow>
                                                        </TableHeader>
                                                        <TableBody>
                                                            {filteredTabBeneficiaries.length === 0 ? (
                                                                <TableRow>
                                                                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                                                        {isRTL ? 'لا يوجد مستفيدين' : 'No beneficiaries found'}
                                                                    </TableCell>
                                                                </TableRow>
                                                            ) : (
                                                                filteredTabBeneficiaries.map(({ beneficiary: b, orderNumber }) => {
                                                                    const stats = getStudentStats(b.phone);
                                                                    return (
                                                                        <TableRow key={b.id} className="hover:bg-muted/20 transition-colors">
                                                                            <TableCell className="text-center text-xs font-mono text-muted-foreground">
                                                                                {orderNumber}
                                                                            </TableCell>
                                                                            <TableCell>
                                                                                <div className="flex items-center gap-3">
                                                                                    <Avatar className="h-8 w-8 border border-muted">
                                                                                        <AvatarFallback className="bg-primary/5 text-primary font-bold text-xs">
                                                                                            {b.name?.slice(0, 2)}
                                                                                        </AvatarFallback>
                                                                                    </Avatar>
                                                                                    <div className="font-semibold text-xs text-foreground">{b.name}</div>
                                                                                </div>
                                                                            </TableCell>
                                                                            <TableCell className="text-xs font-mono text-muted-foreground" dir="ltr">{b.phone}</TableCell>
                                                                            <TableCell className="text-xs text-muted-foreground">{b.national_id || '-'}</TableCell>
                                                                            <TableCell>
                                                                                <div className="flex flex-col items-center justify-center gap-1.5 max-w-[150px] mx-auto">
                                                                                    <div className="flex justify-between items-center w-full text-[10px]">
                                                                                        <span className="font-bold text-muted-foreground">
                                                                                            {isRTL 
                                                                                                ? `نسبة: ${stats.rate}%` 
                                                                                                : `Rate: ${stats.rate}%`}
                                                                                        </span>
                                                                                        <span className="text-[9px] text-muted-foreground">
                                                                                            {isRTL 
                                                                                                ? `حضور ${stats.attended}/${lectures.filter(l => l.status === 'completed').length}` 
                                                                                                : `${stats.attended}/${lectures.filter(l => l.status === 'completed').length} attended`}
                                                                                        </span>
                                                                                    </div>
                                                                                    <div className="w-full bg-muted/80 h-1 rounded-full overflow-hidden">
                                                                                        <div
                                                                                            className={`h-full rounded-full transition-all ${stats.rate >= 80 ? 'bg-green-500' : stats.rate >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                                                                                            style={{ width: `${stats.rate}%` }}
                                                                                        />
                                                                                    </div>
                                                                                </div>
                                                                            </TableCell>
                                                                            <TableCell>
                                                                                <div className="flex gap-1 justify-center">
                                                                                    <Button
                                                                                        size="sm"
                                                                                        variant="ghost"
                                                                                        className="h-8 w-8 p-0"
                                                                                        onClick={() => {
                                                                                            setEditingBeneficiary(b);
                                                                                            setIsEditStudentDialogOpen(true);
                                                                                        }}
                                                                                    >
                                                                                        <Pencil className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                                                                                    </Button>
                                                                                    <Button
                                                                                        size="sm"
                                                                                        variant="ghost"
                                                                                        className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10"
                                                                                        onClick={() => confirmDeleteBeneficiary(b)}
                                                                                    >
                                                                                        <Trash2 className="w-4 h-4" />
                                                                                    </Button>
                                                                                </div>
                                                                            </TableCell>
                                                                        </TableRow>
                                                                    );
                                                                })
                                                            )}
                                                        </TableBody>
                                                    </Table>
                                                </div>
                                                <div className="text-sm text-muted-foreground">
                                                    {isRTL ? `إجمالي المستفيدين: ${beneficiaries.length}` : `Total beneficiaries: ${beneficiaries.length}`}
                                                </div>
                                            </TabsContent>
                                        )}

                                        {/* Lectures Tab */}
                                        {isOrganizer && (
                                            <TabsContent value="lectures" className="space-y-4 py-0 outline-none">
                                                {lectures.map(lecture => (
                                                    <Card key={lecture.id}>
                                                        <CardHeader className="pb-2">
                                                            <div className="flex justify-between items-center">
                                                                <CardTitle className="text-base">
                                                                    {isRTL ? 'محاضرة' : 'Lecture'} {lecture.lecture_number}
                                                                </CardTitle>
                                                                <Badge variant={
                                                                    lecture.status === 'cancelled' ? 'destructive' :
                                                                        lecture.status === 'completed' ? 'default' : 'secondary'
                                                                }>
                                                                    {lecture.status === 'completed' ? (isRTL ? 'تمت' : 'Completed') :
                                                                        lecture.status === 'cancelled' ? (isRTL ? 'ملغية' : 'Cancelled') :
                                                                            (isRTL ? 'مجدولة' : 'Scheduled')}
                                                                </Badge>
                                                            </div>
                                                            <CardDescription>
                                                                {lecture.date}
                                                            </CardDescription>
                                                        </CardHeader>
                                                        <CardContent>
                                                            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 mb-3">
                                                                <div className="text-sm text-muted-foreground">
                                                                    {attendanceData[lecture.id]?.length || 0} / {beneficiaries.length} {isRTL ? 'حضور' : 'attendees'}
                                                                </div>
                                                                <div className="flex gap-2 flex-wrap">
                                                                    {lecture.status !== 'cancelled' && (lecture.status === 'completed' || isLectureOpen(lecture.date)) && (
                                                                        <Button
                                                                            size="sm"
                                                                            variant="default"
                                                                            onClick={() => {
                                                                                setSelectedAttendanceLectureId(lecture.id);
                                                                                setActiveTab('sheet');
                                                                            }}
                                                                            className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-700 text-white"
                                                                        >
                                                                            <ClipboardCheck className="w-4 h-4 ltr:mr-1 rtl:ml-1" />
                                                                            <span className="text-xs sm:text-sm">{isRTL ? 'تسجيل الحضور' : 'Attendance'}</span>
                                                                        </Button>
                                                                    )}
                                                                    <Button
                                                                        size="sm"
                                                                        variant={lecture.status === 'completed' ? 'outline' : 'secondary'}
                                                                        onClick={() => updateLectureStatus(lecture.id, 'completed')}
                                                                        disabled={!isLectureOpen(lecture.date) && lecture.status !== 'completed'}
                                                                        title={!isLectureOpen(lecture.date) ? (isRTL ? 'لا يمكن إتمام محاضرة تاريخها في المستقبل' : 'Cannot complete a future lecture') : undefined}
                                                                        className="flex-1 sm:flex-none"
                                                                    >
                                                                        <Check className="w-4 h-4 ltr:mr-1 rtl:ml-1 sm:ltr:mr-2 sm:rtl:ml-2" />
                                                                        <span className="text-xs sm:text-sm">{isRTL ? 'إتمام' : 'Complete'}</span>
                                                                    </Button>
                                                                    <Button
                                                                        size="sm"
                                                                        variant={lecture.status === 'cancelled' ? 'outline' : 'destructive'}
                                                                        onClick={() => updateLectureStatus(lecture.id, 'cancelled')}
                                                                        className="flex-1 sm:flex-none"
                                                                    >
                                                                        <X className="w-4 h-4 ltr:mr-1 rtl:ml-1 sm:ltr:mr-2 sm:rtl:ml-2" />
                                                                        <span className="text-xs sm:text-sm">{isRTL ? 'إلغاء' : 'Cancel'}</span>
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                        </CardContent>
                                                    </Card>
                                                ))}
                                            </TabsContent>
                                        )}

                                        {/* Attendance Tab */}
                                        {isOrganizer && (
                                            <TabsContent value="sheet" className="py-0 outline-none space-y-3">
                                                {/* Search bar for fast check-in (both mobile & desktop) */}
                                                {beneficiaries.length > 0 && (
                                                    <div className="relative">
                                                        <Search className="absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                                                        <Input
                                                            placeholder={isRTL ? 'بحث سريع عن مستفيد بالاسم أو الهاتف...' : 'Quick search beneficiary by name or phone...'}
                                                            value={attendanceSearch}
                                                            onChange={(e) => setAttendanceSearch(e.target.value)}
                                                            className="ltr:pl-9 rtl:pr-9 ltr:pr-9 rtl:pl-9 h-10 bg-background"
                                                        />
                                                        {attendanceSearch && (
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="icon"
                                                                className="absolute ltr:right-1 rtl:left-1 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground"
                                                                onClick={() => setAttendanceSearch('')}
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                            </Button>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Desktop View Table */}
                                                <div className="hidden sm:block border rounded-xl overflow-hidden shadow-sm bg-card">
                                                    <div className="overflow-x-auto w-full">
                                                        <Table>
                                                            <TableHeader className="bg-muted/40">
                                                                <TableRow>
                                                                    <TableHead className="w-10 text-center">#</TableHead>
                                                                    <TableHead className="whitespace-nowrap">{isRTL ? 'الاسم' : 'Name'}</TableHead>
                                                                    <TableHead className="whitespace-nowrap">{isRTL ? 'الرقم' : 'Phone'}</TableHead>
                                                                    {lectures.map(l => (
                                                                        <TableHead key={l.id} className="text-center w-12 whitespace-nowrap">
                                                                            L{l.lecture_number}
                                                                        </TableHead>
                                                                    ))}
                                                                    <TableHead className="text-center whitespace-nowrap">{isRTL ? 'حضر' : 'Attended'}</TableHead>
                                                                    <TableHead className="text-center whitespace-nowrap">{isRTL ? 'غاب' : 'Missed'}</TableHead>
                                                                </TableRow>
                                                            </TableHeader>
                                                            <TableBody>
                                                                {filteredAttendanceBeneficiaries.map(({ beneficiary, orderNumber }) => {
                                                                    const studentAttendance = lectures.map(l =>
                                                                        attendanceData[l.id]?.find(a => a.student_phone === beneficiary.phone)
                                                                    );
                                                                    const attendedCount = studentAttendance.filter(a => a && a.status === 'present').length;
                                                                    const completedLectures = lectures.filter(l => l.status === 'completed');
                                                                    const missedCount = completedLectures.filter(l =>
                                                                        !attendanceData[l.id]?.find(a => a.student_phone === beneficiary.phone)
                                                                    ).length;

                                                                    return (
                                                                        <TableRow key={beneficiary.id}>
                                                                            <TableCell className="text-center text-xs font-mono text-muted-foreground">
                                                                                {orderNumber}
                                                                            </TableCell>
                                                                            <TableCell className="font-medium whitespace-nowrap">{beneficiary.name}</TableCell>
                                                                            <TableCell className="whitespace-nowrap font-mono" dir="ltr">
                                                                                <div className="flex items-center gap-1">
                                                                                    <span>{beneficiary.phone}</span>
                                                                                    {beneficiary.phone && (
                                                                                        <a
                                                                                            href={`https://wa.me/${beneficiary.phone.replace(/\D/g, '')}`}
                                                                                            target="_blank"
                                                                                            rel="noopener noreferrer"
                                                                                            className="text-green-500 hover:text-green-600 transition-colors p-1"
                                                                                            title={isRTL ? 'مراسلة عبر واتساب' : 'Chat on WhatsApp'}
                                                                                        >
                                                                                            <MessageSquare className="w-4 h-4" />
                                                                                        </a>
                                                                                    )}
                                                                                </div>
                                                                            </TableCell>
                                                                            {lectures.map((lecture, idx) => {
                                                                                const isPresent = attendanceData[lecture.id]?.some(a => a.student_phone === beneficiary.phone && a.status === 'present');
                                                                                const isCancelled = lecture.status === 'cancelled';
                                                                                const isCompleted = lecture.status === 'completed';
                                                                                const isOpen = isLectureOpen(lecture.date);
                                                                                const canMarkAttendance = isCompleted || isOpen;
                                                                                return (
                                                                                    <TableCell key={idx} className="text-center">
                                                                                        {isCancelled ? (
                                                                                            <span className="text-muted-foreground text-xs">-</span>
                                                                                        ) : canMarkAttendance ? (
                                                                                            <Checkbox
                                                                                                checked={isPresent}
                                                                                                onCheckedChange={() => toggleBeneficiaryAttendance(lecture.id, beneficiary)}
                                                                                                className="mx-auto"
                                                                                            />
                                                                                        ) : (
                                                                                            <Checkbox
                                                                                                checked={false}
                                                                                                disabled
                                                                                                className="mx-auto opacity-50 cursor-not-allowed"
                                                                                            />
                                                                                        )}
                                                                                    </TableCell>
                                                                                );
                                                                            })}
                                                                            <TableCell className="text-center font-bold text-green-600 whitespace-nowrap">{attendedCount}</TableCell>
                                                                            <TableCell className="text-center font-bold text-red-600 whitespace-nowrap">{missedCount}</TableCell>
                                                                        </TableRow>
                                                                    );
                                                                })}
                                                                {filteredAttendanceBeneficiaries.length === 0 && (
                                                                    <TableRow>
                                                                        <TableCell colSpan={lectures.length + 5} className="text-center py-8 text-muted-foreground whitespace-nowrap">
                                                                            {beneficiaries.length === 0
                                                                                ? (isRTL ? 'لا يوجد مستفيدين - أضف مستفيدين من تبويب المستفيدين أولاً' : 'No beneficiaries - Add beneficiaries from the Beneficiaries tab first')
                                                                                : (isRTL ? 'لا توجد نتائج مطابقة للبحث' : 'No matching beneficiaries')}
                                                                        </TableCell>
                                                                    </TableRow>
                                                                )}
                                                            </TableBody>
                                                        </Table>
                                                    </div>
                                                </div>

                                                {/* Mobile View — 1-Tap Lecture Attendance Check-in */}
                                                <div className="sm:hidden space-y-3">
                                                    {lectures.length > 0 && (
                                                        <div className="space-y-2">
                                                            {/* Horizontal Lecture Pill Selector */}
                                                            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                                                                {lectures.map((lecture) => {
                                                                    const isSelected = activeAttendanceLecture?.id === lecture.id;
                                                                    const isCancelled = lecture.status === 'cancelled';
                                                                    const isOpen = lecture.status === 'completed' || isLectureOpen(lecture.date);
                                                                    const count = attendanceData[lecture.id]?.filter((a) => a.status === 'present').length || 0;
                                                                    return (
                                                                        <button
                                                                            key={lecture.id}
                                                                            type="button"
                                                                            onClick={() => setSelectedAttendanceLectureId(lecture.id)}
                                                                            className={cn(
                                                                                'shrink-0 px-3 py-2 rounded-xl border text-xs font-semibold transition-all flex flex-col items-center min-w-[68px]',
                                                                                isSelected
                                                                                    ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                                                                                    : isCancelled
                                                                                        ? 'bg-destructive/5 text-destructive/70 border-destructive/20'
                                                                                        : !isOpen
                                                                                            ? 'bg-muted/40 text-muted-foreground border-border/60'
                                                                                            : 'bg-card text-foreground border-border hover:border-primary/40'
                                                                            )}
                                                                        >
                                                                            <span>{isRTL ? `م ${lecture.lecture_number}` : `L${lecture.lecture_number}`}</span>
                                                                            <span className={cn('text-[10px] font-normal mt-0.5', isSelected ? 'text-primary-foreground/85' : 'text-muted-foreground')}>
                                                                                {isCancelled ? (isRTL ? 'ملغية' : 'Canc') : `${count}/${beneficiaries.length}`}
                                                                            </span>
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>

                                                            {/* Selected Lecture Status Bar */}
                                                            {activeAttendanceLecture && (() => {
                                                                const lecturePresentCount = attendanceData[activeAttendanceLecture.id]?.filter((a) => a.status === 'present').length || 0;
                                                                const isCancelled = activeAttendanceLecture.status === 'cancelled';
                                                                const canMark = !isCancelled && (activeAttendanceLecture.status === 'completed' || isLectureOpen(activeAttendanceLecture.date));
                                                                return (
                                                                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-card border text-xs">
                                                                        <div className="min-w-0">
                                                                            <div className="font-bold text-foreground">
                                                                                {isRTL ? `محاضرة ${activeAttendanceLecture.lecture_number}` : `Lecture ${activeAttendanceLecture.lecture_number}`}
                                                                                <span className="font-mono font-normal text-muted-foreground mx-1.5" dir="ltr">
                                                                                    ({activeAttendanceLecture.date})
                                                                                </span>
                                                                            </div>
                                                                            {!canMark && (
                                                                                <div className="text-[11px] text-amber-600 dark:text-amber-400">
                                                                                    {isCancelled
                                                                                        ? (isRTL ? 'هذه المحاضرة ملغية' : 'This lecture is cancelled')
                                                                                        : (isRTL ? 'المحاضرة تاريخها في المستقبل' : 'Future lecture — locked')}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 shrink-0">
                                                                            {isRTL ? `حاضر ${lecturePresentCount} / ${beneficiaries.length}` : `${lecturePresentCount} / ${beneficiaries.length}`}
                                                                        </Badge>
                                                                    </div>
                                                                );
                                                            })()}
                                                        </div>
                                                    )}

                                                    {filteredAttendanceBeneficiaries.length === 0 ? (
                                                        <div className="text-center py-8 text-muted-foreground bg-muted/20 rounded-xl border border-dashed text-xs">
                                                            {beneficiaries.length === 0
                                                                ? (isRTL ? 'لا يوجد مستفيدين - أضف مستفيدين من تبويب المستفيدين أولاً' : 'No beneficiaries - Add beneficiaries from the Beneficiaries tab first')
                                                                : (isRTL ? 'لا توجد نتائج مطابقة للبحث' : 'No matching beneficiaries')}
                                                        </div>
                                                    ) : (
                                                        filteredAttendanceBeneficiaries.map(({ beneficiary, orderNumber }) => {
                                                            const stats = getStudentStats(beneficiary.phone);
                                                            const activeLecId = activeAttendanceLecture?.id || '';
                                                            const isPresent = activeLecId
                                                                ? attendanceData[activeLecId]?.some((a) => a.student_phone === beneficiary.phone && a.status === 'present')
                                                                : false;
                                                            const isCancelled = activeAttendanceLecture?.status === 'cancelled';
                                                            const canMark = Boolean(
                                                                activeAttendanceLecture &&
                                                                !isCancelled &&
                                                                (activeAttendanceLecture.status === 'completed' || isLectureOpen(activeAttendanceLecture.date))
                                                            );
                                                            const isSaving = savingAttendanceKey === `${activeLecId}:${beneficiary.phone}`;

                                                            return (
                                                                <Card
                                                                    key={beneficiary.id}
                                                                    className={cn(
                                                                        'border transition-all shadow-sm',
                                                                        isPresent
                                                                            ? 'border-emerald-500/50 bg-emerald-500/[0.06] dark:bg-emerald-950/20'
                                                                            : 'bg-card'
                                                                    )}
                                                                >
                                                                    <CardContent className="p-3 flex items-center justify-between gap-2.5 min-h-[60px]">
                                                                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                                            <span
                                                                                className={cn(
                                                                                    'h-7 w-7 rounded-full font-bold text-xs flex items-center justify-center shrink-0',
                                                                                    isPresent
                                                                                        ? 'bg-emerald-600 text-white'
                                                                                        : 'bg-muted text-muted-foreground'
                                                                                )}
                                                                            >
                                                                                {orderNumber}
                                                                            </span>
                                                                            <div className="min-w-0 flex-1">
                                                                                <div className="font-semibold text-sm text-foreground truncate">
                                                                                    {beneficiary.name}
                                                                                </div>
                                                                                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                                                                                    <span className="font-mono" dir="ltr">{beneficiary.phone || '-'}</span>
                                                                                    {beneficiary.phone && (
                                                                                        <a
                                                                                            href={`https://wa.me/${beneficiary.phone.replace(/\D/g, '')}`}
                                                                                            target="_blank"
                                                                                            rel="noopener noreferrer"
                                                                                            className="text-green-500 hover:text-green-600 p-0.5"
                                                                                            title={isRTL ? 'مراسلة عبر واتساب' : 'Chat on WhatsApp'}
                                                                                            onClick={(e) => e.stopPropagation()}
                                                                                        >
                                                                                            <MessageSquare className="w-3.5 h-3.5" />
                                                                                        </a>
                                                                                    )}
                                                                                    <span>•</span>
                                                                                    <span>{stats.rate}%</span>
                                                                                </div>
                                                                            </div>
                                                                        </div>

                                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                                            <Button
                                                                                type="button"
                                                                                size="sm"
                                                                                variant={isPresent ? 'default' : 'outline'}
                                                                                disabled={!canMark || isSaving}
                                                                                onClick={() => activeLecId && toggleBeneficiaryAttendance(activeLecId, beneficiary)}
                                                                                className={cn(
                                                                                    'h-10 min-w-[84px] text-xs font-bold gap-1 rounded-xl',
                                                                                    isPresent && 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                                                                )}
                                                                            >
                                                                                {isSaving ? (
                                                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                                                ) : isPresent ? (
                                                                                    <>
                                                                                        <Check className="w-4 h-4" />
                                                                                        <span>{isRTL ? 'حاضر' : 'Present'}</span>
                                                                                    </>
                                                                                ) : (
                                                                                    <span>{isRTL ? 'تسجيل' : 'Mark'}</span>
                                                                                )}
                                                                            </Button>
                                                                            <Button
                                                                                type="button"
                                                                                size="icon"
                                                                                variant="ghost"
                                                                                className="h-10 w-9 text-muted-foreground"
                                                                                title={isRTL ? 'سجل كل المحاضرات' : 'Full attendance history'}
                                                                                onClick={() => {
                                                                                    setHistoryStudent(beneficiary);
                                                                                    setIsHistoryDialogOpen(true);
                                                                                }}
                                                                            >
                                                                                <History className="w-4 h-4" />
                                                                            </Button>
                                                                        </div>
                                                                    </CardContent>
                                                                </Card>
                                                            );
                                                        })
                                                    )}
                                                </div>
                                            </TabsContent>
                                        )}

                                        {/* Marketing Tab */}
                                        {isMarketer && (
                                            <TabsContent value="marketing" className="space-y-4 py-0 outline-none">
                                                <div className="flex justify-between items-center mb-4">
                                                    <h3 className="text-lg font-semibold">{isRTL ? 'إعلانات الكورس' : 'Course Ads'}</h3>
                                                </div>

                                                <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                                                    {courseAds.length === 0 ? (
                                                        <div className="col-span-full text-center py-8 text-muted-foreground border rounded-lg border-dashed">
                                                            {isRTL ? 'لا توجد إعلانات بعد' : 'No ads yet'}
                                                        </div>
                                                    ) : (
                                                        courseAds.map((ad) => (
                                                            <Card key={ad.id} className="overflow-hidden">
                                                                <CardHeader className="p-4 pb-2 bg-muted/20">
                                                                    <div className="flex justify-between items-center">
                                                                        <CardTitle className="text-base font-medium">#{ad.ad_number}</CardTitle>
                                                                        <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => handleDeleteAd(ad.id)}>
                                                                            <Trash2 className="w-3 h-3" />
                                                                        </Button>
                                                                    </div>
                                                                    <div className="flex items-center gap-2 mt-1">
                                                                        <Calendar className="w-3 h-3 text-muted-foreground" />
                                                                        <Input
                                                                            type="date"
                                                                            value={ad.ad_date}
                                                                            onChange={(e) => handleUpdateAd(ad.id, { ad_date: e.target.value })}
                                                                            className="h-7 w-auto text-xs p-1"
                                                                            disabled
                                                                        />
                                                                    </div>
                                                                    {ad.updated_at && (
                                                                        <div className="text-[10px] text-muted-foreground mt-1">
                                                                            {isRTL ? 'آخر تحديث: ' : 'Updated: '}
                                                                            {format(new Date(ad.updated_at), 'MMM d, h:mm a')}
                                                                            {ad.updater && ` (${isRTL && ad.updater.full_name_ar ? ad.updater.full_name_ar : ad.updater.full_name})`}
                                                                        </div>
                                                                    )}
                                                                </CardHeader>
                                                                <CardContent className="p-4 flex flex-col gap-4">
                                                                    <div className="flex items-center justify-between p-3 rounded-lg border bg-card">
                                                                        <div className="flex items-center gap-3">
                                                                            <div className={`p-2 rounded-full ${ad.poster_done ? 'bg-green-100 text-green-600' : 'bg-muted text-muted-foreground'}`}>
                                                                                <Image className="w-4 h-4" />
                                                                            </div>
                                                                            <div className="flex flex-col">
                                                                                <span className="text-sm font-medium">{isRTL ? 'البوستر' : 'Poster'}</span>
                                                                                <span className="text-xs text-muted-foreground">{ad.poster_done ? (isRTL ? 'جاهز' : 'Done') : (isRTL ? 'غير جاهز' : 'Pending')}</span>
                                                                            </div>
                                                                        </div>
                                                                        <Checkbox
                                                                            checked={ad.poster_done}
                                                                            onCheckedChange={(c) => handleUpdateAd(ad.id, { poster_done: !!c })}
                                                                        />
                                                                    </div>

                                                                    <div className="flex items-center justify-between p-3 rounded-lg border bg-card">
                                                                        <div className="flex items-center gap-3">
                                                                            <div className={`p-2 rounded-full ${ad.content_done ? 'bg-green-100 text-green-600' : 'bg-muted text-muted-foreground'}`}>
                                                                                <FileText className="w-4 h-4" />
                                                                            </div>
                                                                            <div className="flex flex-col">
                                                                                <span className="text-sm font-medium">{isRTL ? 'المحتوى' : 'Content'}</span>
                                                                                <span className="text-xs text-muted-foreground">{ad.content_done ? (isRTL ? 'جاهز' : 'Done') : (isRTL ? 'غير جاهز' : 'Pending')}</span>
                                                                            </div>
                                                                        </div>
                                                                        <Checkbox
                                                                            checked={ad.content_done}
                                                                            onCheckedChange={(c) => handleUpdateAd(ad.id, { content_done: !!c })}
                                                                        />
                                                                    </div>
                                                                </CardContent>
                                                            </Card>
                                                        ))
                                                    )}
                                                </div>
                                            </TabsContent>
                                        )}
                                    </div>
                                </div>
                            </Tabs>
                        </DialogContent>
                    );
                })()}
            </Dialog>

            {/* Edit Student Dialog */}
            <Dialog open={isEditStudentDialogOpen} onOpenChange={setIsEditStudentDialogOpen}>
                <DialogContent className="max-w-md w-[calc(100%-2rem)] rounded-xl p-6">
                    <DialogHeader className="text-center sm:text-center flex flex-col items-center justify-center">
                        <DialogTitle className="text-lg font-bold text-center w-full px-8">
                            {isRTL ? 'تعديل بيانات المستفيد' : 'Edit Beneficiary Details'}
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground text-center w-full px-8">
                            {isRTL ? 'تعديل الاسم ورقم الهاتف والرقم القومي للمستفيد' : 'Edit name, phone, and national ID for the beneficiary'}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label className="text-xs font-semibold">{isRTL ? 'الاسم' : 'Name'}</Label>
                            <Input
                                value={editingBeneficiary?.name || ''}
                                onChange={(e) => setEditingBeneficiary(prev => prev ? { ...prev, name: e.target.value } : null)}
                                className="h-10"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs font-semibold">{isRTL ? 'رقم الهاتف' : 'Phone'}</Label>
                            <Input
                                type="tel"
                                inputMode="tel"
                                value={editingBeneficiary?.phone || ''}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    if (/^[0-9+]*$/.test(val)) {
                                        setEditingBeneficiary(prev => prev ? { ...prev, phone: val } : null);
                                    }
                                }}
                                className="h-10 font-mono"
                                dir="ltr"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs font-semibold">{isRTL ? 'الرقم القومي' : 'National ID'}</Label>
                            <Input
                                inputMode="numeric"
                                dir="ltr"
                                value={editingBeneficiary?.national_id || ''}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    if (/^[0-9]*$/.test(val)) {
                                        setEditingBeneficiary(prev => prev ? { ...prev, national_id: val } : null);
                                    }
                                }}
                                className="h-10 font-mono"
                            />
                        </div>
                    </div>
                    <DialogFooter className="flex flex-row gap-2 justify-end mt-4">
                        <Button variant="outline" onClick={() => setIsEditStudentDialogOpen(false)} className="h-10 px-4">
                            {isRTL ? 'إلغاء' : 'Cancel'}
                        </Button>
                        <Button
                            onClick={async () => {
                                if (!editingBeneficiary) return;
                                await updateBeneficiary();
                                setIsEditStudentDialogOpen(false);
                            }}
                            className="h-10 px-4"
                        >
                            {isRTL ? 'حفظ التعديلات' : 'Save Changes'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Student Attendance History Dialog */}
            <Dialog open={isHistoryDialogOpen} onOpenChange={setIsHistoryDialogOpen}>
                <DialogContent className="w-full h-full sm:w-[calc(100%-1.5rem)] sm:max-w-md sm:max-h-[85vh] p-0 flex flex-col rounded-none sm:rounded-2xl overflow-hidden">
                    <DialogHeader className="p-4 sm:p-6 pb-2 border-b shrink-0">
                        <DialogTitle className="text-lg font-bold flex items-center gap-2">
                            <Avatar className="h-8 w-8 border border-muted shrink-0">
                                <AvatarFallback className="bg-primary/5 text-primary font-bold text-xs">
                                    {historyStudent?.name?.slice(0, 2)}
                                </AvatarFallback>
                            </Avatar>
                            <span className="truncate max-w-[200px]">{historyStudent?.name}</span>
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground font-medium">
                            {isRTL ? 'سجل حضور المحاضرات وتعديله' : 'Lecture attendance history and management'}
                        </DialogDescription>
                    </DialogHeader>

                    {/* Scrollable checklist of lectures */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/5 dark:bg-muted/10">
                        {lectures.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground bg-muted/20 rounded-xl border border-dashed text-xs">
                                {isRTL ? 'لا توجد محاضرات في هذا الكورس بعد' : 'No lectures in this course yet'}
                            </div>
                        ) : (
                            lectures.map((l) => {
                                const isPresent = attendanceData[l.id]?.some(a => a.student_phone === historyStudent?.phone && a.status === 'present');
                                const isCancelled = l.status === 'cancelled';
                                const isCompleted = l.status === 'completed';
                                const isOpen = isLectureOpen(l.date);
                                const disabled = isCancelled || !(isCompleted || isOpen);

                                return (
                                    <div
                                        key={l.id}
                                        className={`flex items-center justify-between p-3 rounded-xl border transition-all ${
                                            isPresent
                                                ? 'border-green-200 bg-green-50/20 dark:border-green-950 dark:bg-green-950/5'
                                                : isCancelled
                                                ? 'border-destructive/20 bg-destructive/5 opacity-70'
                                                : 'bg-background hover:bg-muted/30'
                                        }`}
                                    >
                                        <div className="flex flex-col gap-0.5">
                                            <span className="font-mono text-[10px] text-muted-foreground font-semibold">
                                                {isRTL ? `محاضرة ${l.lecture_number}` : `Lecture ${l.lecture_number}`}
                                            </span>
                                            <span className="font-medium text-xs">
                                                {l.date}
                                            </span>
                                            {isCancelled && (
                                                <span className="text-[9px] text-destructive font-semibold">
                                                    {isRTL ? 'ملغية' : 'Cancelled'}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-3">
                                            <label className="text-xs cursor-pointer select-none font-medium" htmlFor={`hist-att-${l.id}`}>
                                                {isPresent ? (
                                                    <span className="text-green-600 dark:text-green-400 font-bold">{isRTL ? 'حاضر' : 'Present'}</span>
                                                ) : (
                                                    <span className="text-muted-foreground">{isRTL ? 'غائب' : 'Absent'}</span>
                                                )}
                                            </label>

                                            <Checkbox
                                                id={`hist-att-${l.id}`}
                                                checked={isPresent}
                                                disabled={disabled}
                                                onCheckedChange={() => toggleBeneficiaryAttendance(l.id, historyStudent!)}
                                                className="h-5 w-5 data-[state=checked]:bg-green-600 data-[state=checked]:border-green-600"
                                            />
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    <div className="p-4 border-t shrink-0 flex justify-end bg-background">
                        <Button className="w-full sm:w-auto" onClick={() => setIsHistoryDialogOpen(false)}>
                            {isRTL ? 'إغلاق' : 'Close'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Delete Beneficiary Confirmation */}
            <AlertDialog open={isDeleteConfirmOpen} onOpenChange={setIsDeleteConfirmOpen}>
                <AlertDialogContent className="max-w-sm w-[calc(100%-2rem)] rounded-xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2 text-destructive">
                            <Trash2 className="w-5 h-5" />
                            {isRTL ? 'تأكيد الحذف' : 'Confirm Delete'}
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-sm">
                            {isRTL
                                ? `هل أنت متأكد من حذف المستفيد "${beneficiaryToDelete?.name}"؟ لا يمكن التراجع عن هذا الإجراء.`
                                : `Are you sure you want to delete "${beneficiaryToDelete?.name}"? This action cannot be undone.`
                            }
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel className="flex-1 sm:flex-none">
                            {isRTL ? 'إلغاء' : 'Cancel'}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={deleteBeneficiary}
                            className="flex-1 sm:flex-none bg-destructive hover:bg-destructive/90 text-destructive-foreground"
                        >
                            <Trash2 className="w-4 h-4 ltr:mr-1 rtl:ml-1" />
                            {isRTL ? 'حذف' : 'Delete'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
