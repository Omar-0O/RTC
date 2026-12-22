import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Loader2, Search, UserPlus, MoreHorizontal, User, Mail, Shield, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { AddUserForm } from "../admin/AddUserForm";
import { useLanguage } from "@/contexts/LanguageContext";
import { useBranch } from "@/contexts/BranchContext";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LevelBadge } from "@/components/ui/level-badge";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { VolunteerProfilePreview } from '@/components/volunteer/VolunteerProfilePreview';
import { EditAshbalDialog } from "./EditAshbalDialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { waPhoneLink } from '@/utils/phoneUtils';
import type { Database } from "@/integrations/supabase/types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type AshbalUser = Pick<
    ProfileRow,
    "id" | "full_name" | "email" | "phone" | "avatar_url" | "level" | "is_ashbal" | "join_date" | "created_at" | "ashbal_status"
>;
type RpcErrorResponse = { error?: string } | null;

const canManageAshbal = (role: string | null | undefined) => role === "admin" || role === "executive" || role === "head_ashbal";

const getErrorMessage = (error: unknown, fallback: string): string => {
    if (error instanceof Error) return error.message;
    if (typeof error === "object" && error !== null && "message" in error) {
        const message = (error as { message?: unknown }).message;
        if (typeof message === "string" && message.trim()) return message;
    }
    return fallback;
};

const getInitials = (name: string | null): string => {
    if (!name) return "U";
    const initials = name
        .split(" ")
        .filter(Boolean)
        .map(part => part[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
    return initials || "U";
};

export default function AshbalManagement() {
    const { isRTL, t } = useLanguage();
    const { user, primaryRole } = useAuth();
    const { activeBranch, canViewAllBranches } = useBranch();
    const branchFilter = canViewAllBranches ? (activeBranch?.id ?? null) : null;
    const [loading, setLoading] = useState(true);
    const [users, setUsers] = useState<AshbalUser[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [isAddUserOpen, setIsAddUserOpen] = useState(false);
    const [activeAshbalsCount, setActiveAshbalsCount] = useState(0);
    const [viewProfileUser, setViewProfileUser] = useState<AshbalUser | null>(null);
    const [editUser, setEditUser] = useState<AshbalUser | null>(null);
    const [deleteUser, setDeleteUser] = useState<AshbalUser | null>(null);
    const [isRenewDialogOpen, setIsRenewDialogOpen] = useState(false);
    const [isRenewing, setIsRenewing] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const fetchAshbalUsers = useCallback(async () => {
        try {
            setLoading(true);
            let query = supabase
                .from('profiles')
                .select('id, full_name, email, phone, avatar_url, level, is_ashbal, join_date, created_at, ashbal_status')
                .eq('is_ashbal', true)
                .order('created_at', { ascending: false });

            if (branchFilter) {
                query = query.eq('branch_id', branchFilter);
            }

            const { data, error } = await query;

            if (error) throw error;
            const ashbalUsers = (data || []) as AshbalUser[];
            setUsers(ashbalUsers);

            // Count active ashbals
            const activeCount = ashbalUsers.filter(u => u.ashbal_status === 'active' || !u.ashbal_status).length;
            setActiveAshbalsCount(activeCount);

        } catch (error) {
            console.error('Error fetching ashbal users:', error);
            toast.error(isRTL ? "حدث خطأ أثناء تحميل البيانات" : "Error loading data");
        } finally {
            setLoading(false);
        }
    }, [branchFilter, isRTL]);

    useEffect(() => {
        fetchAshbalUsers();
    }, [fetchAshbalUsers]);

    const filteredUsers = users.filter(u =>
        u.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.phone?.includes(searchQuery)
    );

    // Active users are those with status 'active' OR null/undefined OR 'current'
    const currentTrimesterUsers = filteredUsers.filter(u => u.ashbal_status === 'active' || !u.ashbal_status || u.ashbal_status === 'current');

    // Previous users are those with status 'previous'
    const previousUsers = filteredUsers.filter(u => u.ashbal_status === 'previous');

    const handleRenewTarget = async () => {
        try {
            setIsRenewing(true);
            const { error } = await supabase.rpc('renew_ashbal_target');

            if (error) throw error;

            toast.success(isRTL ? "تم تجديد التارجت بنجاح" : "Target renewed successfully");
            setIsRenewDialogOpen(false);
            fetchAshbalUsers();
        } catch (error) {
            console.error('Error renewing target:', error);
            toast.error(isRTL ? "حدث خطأ أثناء تجديد التارجت" : "Error renewing target");
        } finally {
            setIsRenewing(false);
        }
    };

    const handleDeleteUser = async () => {
        if (!deleteUser) return;

        try {
            setIsDeleting(true);
            const { data, error } = await supabase.rpc('delete_user_account', {
                target_user_id: deleteUser.id
            });

            if (error) throw error;

            const rpcResult = data as RpcErrorResponse;
            if (rpcResult?.error) {
                throw new Error(rpcResult.error);
            }

            toast.success(isRTL ? "تم حذف المستخدم بنجاح" : "User deleted successfully");
            setDeleteUser(null);
            fetchAshbalUsers();
        } catch (error: unknown) {
            console.error('Error deleting user:', error);
            toast.error(getErrorMessage(error, isRTL ? "حدث خطأ أثناء حذف المستخدم" : "Error deleting user"));
        } finally {
            setIsDeleting(false);
        }
    };

    const handleToggleStatus = async (targetUser: AshbalUser, newStatus: 'active' | 'previous') => {
        try {
            const { error } = await supabase
                .from('profiles')
                .update({ ashbal_status: newStatus })
                .eq('id', targetUser.id);

            if (error) throw error;

            toast.success(
                newStatus === 'active'
                    ? (isRTL ? "تم إضافة الشبل للتارجت الحالي" : "Moved to current target")
                    : (isRTL ? "تم نقل الشبل للأشبال السابقين" : "Moved to previous ashbals")
            );
            fetchAshbalUsers();
        } catch (error) {
            console.error('Error toggling ashbal status:', error);
            toast.error(isRTL ? "حدث خطأ أثناء تغيير الحالة" : "Error changing status");
        }
    };

    const UserList = ({ users }: { users: AshbalUser[] }) => (
        <div className="rounded-md border bg-card">
            {/* Desktop View */}
            <div className="hidden lg:block">
                <div className="rounded-md border overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="text-start whitespace-nowrap">{isRTL ? "الاسم" : "Name"}</TableHead>
                                <TableHead className="text-start whitespace-nowrap">{isRTL ? "الهاتف" : "Phone"}</TableHead>
                                <TableHead className="text-start whitespace-nowrap">{isRTL ? "المستوى" : "Level"}</TableHead>
                                <TableHead className="text-start whitespace-nowrap">{isRTL ? "تاريخ الانضمام" : "Join Date"}</TableHead>
                                <TableHead className="w-[50px] whitespace-nowrap"></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">
                                        <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                                    </TableCell>
                                </TableRow>
                            ) : users.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                                        {isRTL ? "لا يوجد أشبال" : "No Ashbal found"}
                                    </TableCell>
                                </TableRow>
                            ) : (
                                users.map((user) => (
                                    <TableRow key={user.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <Avatar className="h-8 w-8">
                                                    <AvatarImage src={user.avatar_url || undefined} alt={user.full_name || ''} />
                                                    <AvatarFallback className="text-xs">
                                                        {getInitials(user.full_name)}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div>
                                                    <p className="font-medium">{user.full_name || 'No name'}</p>
                                                    <p className="text-sm text-muted-foreground">{user.email}</p>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>{user.phone}</TableCell>
                                        <TableCell>
                                            <LevelBadge level={user.level} size="sm" />
                                        </TableCell>
                                        <TableCell>
                                            <span className="text-sm text-muted-foreground">
                                                {new Date(user.join_date || user.created_at).toLocaleDateString(isRTL ? 'ar-EG' : 'en-GB')}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuLabel>{t('common.actions')}</DropdownMenuLabel>
                                                    <DropdownMenuSeparator />
                                                    {canManageAshbal(primaryRole) && (
                                                        <>
                                                            <DropdownMenuItem onClick={() => setEditUser(user)}>
                                                                <Pencil className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                                {t('common.edit')}
                                                            </DropdownMenuItem>
                                                            {user.ashbal_status === 'previous' ? (
                                                                <DropdownMenuItem onClick={() => handleToggleStatus(user, 'active')}>
                                                                    <RefreshCw className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                                    {isRTL ? "نقل للتارجت الحالي" : "Move to Current Target"}
                                                                </DropdownMenuItem>
                                                            ) : (
                                                                <DropdownMenuItem onClick={() => handleToggleStatus(user, 'previous')}>
                                                                    <RefreshCw className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                                    {isRTL ? "نقل للأشبال السابقين" : "Move to Previous Ashbals"}
                                                                </DropdownMenuItem>
                                                            )}
                                                            <DropdownMenuItem onClick={() => setDeleteUser(user)} className="text-red-600 focus:text-red-600">
                                                                <Trash2 className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                                {isRTL ? "حذف" : "Delete"}
                                                            </DropdownMenuItem>
                                                        </>
                                                    )}
                                                    <DropdownMenuItem onClick={() => setViewProfileUser(user)}>
                                                        <User className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                        {t('users.viewProfile')}
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onClick={() => {
                                                            const url = waPhoneLink(user.phone);
                                                            if (url) window.open(url, '_blank', 'noopener,noreferrer');
                                                            else toast.error(isRTL ? 'لا يوجد رقم هاتف لهذا المستخدم' : 'No phone number for this user');
                                                        }}
                                                    >
                                                        <Mail className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                        {t('users.sendWhatsapp')}
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            {/* Mobile View */}
            <div className="grid gap-4 lg:hidden p-4">
                {loading ? (
                        <div className="text-center py-8">
                            <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                        </div>
                    ) : users.length === 0 ? (
                        <div className="text-center text-muted-foreground py-8">
                            {isRTL ? "لا يوجد أشبال" : "No Ashbal found"}
                        </div>
                    ) : (
                        users.map((user) => (
                            <Card key={user.id}>
                                <CardContent className="p-4">
                                    {/* Header with avatar and actions */}
                                    <div className="flex items-start justify-between mb-3">
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <Avatar className="h-12 w-12 shrink-0">
                                                <AvatarImage src={user.avatar_url || undefined} alt={user.full_name || ''} />
                                                <AvatarFallback className="text-sm">
                                                    {getInitials(user.full_name)}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div className="min-w-0 flex-1">
                                                <p className="font-semibold truncate">{user.full_name || 'No name'}</p>
                                                <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                                            </div>
                                        </div>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="shrink-0 h-8 w-8 -mr-2 rtl:-ml-2">
                                                    <MoreHorizontal className="h-5 w-5" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>{t('common.actions')}</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                {canManageAshbal(primaryRole) && (
                                                    <>
                                                        <DropdownMenuItem onClick={() => setEditUser(user)}>
                                                            <Pencil className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                            {t('common.edit')}
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => setDeleteUser(user)} className="text-red-600 focus:text-red-600">
                                                            <Trash2 className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                            {isRTL ? "حذف" : "Delete"}
                                                        </DropdownMenuItem>
                                                    </>
                                                )}
                                                <DropdownMenuItem onClick={() => setViewProfileUser(user)}>
                                                    <User className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                    {t('users.viewProfile')}
                                                </DropdownMenuItem>
                                                <DropdownMenuItem
                                                    onClick={() => {
                                                        const url = waPhoneLink(user.phone);
                                                        if (url) {
                                                            window.open(url, '_blank', 'noopener,noreferrer');
                                                        } else {
                                                            toast.error(isRTL ? 'لا يوجد رقم هاتف لهذا المستخدم' : 'No phone number for this user');
                                                        }
                                                    }}
                                                >
                                                    <Mail className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                                                    {t('users.sendWhatsapp')}
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 mb-3">
                                        <LevelBadge level={user.level} size="sm" />
                                    </div>

                                    <div className="grid grid-cols-1 xs:grid-cols-2 gap-3 pt-3 border-t text-sm">
                                        <div>
                                            <p className="text-xs text-muted-foreground mb-0.5">{t('users.joined')}</p>
                                            <p>{new Date(user.join_date || user.created_at).toLocaleDateString(isRTL ? 'ar-EG' : 'en-GB')}</p>
                                        </div>
                                        {user.phone && (
                                            <div>
                                                <p className="text-xs text-muted-foreground mb-0.5">{t('users.phoneNumber')}</p>
                                                <p dir="ltr" className={isRTL ? "text-right" : "text-left"}>{user.phone}</p>
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        ))
                    )}
                </div>
        </div>
    );

    return (
        <div className="space-y-6 animate-slide-up p-6">
            <div className="flex flex-col md:flex-row justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">
                        {isRTL ? "إدارة الأشبال" : "Ashbal Management"}
                    </h1>
                </div>

                <Dialog open={isAddUserOpen} onOpenChange={setIsAddUserOpen}>
                    <DialogTrigger asChild>
                        <Button className="gap-2">
                            <UserPlus className="h-4 w-4" />
                            {isRTL ? "إضافة شبل" : "Add Ashbal"}
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-2xl lg:max-w-3xl max-h-[90vh] overflow-hidden flex flex-col p-0 rounded-2xl sm:rounded-3xl border border-border/40 shadow-2xl">
                        <AddUserForm
                            onSuccess={() => {
                                setIsAddUserOpen(false);
                                fetchAshbalUsers();
                            }}
                            defaultIsAshbal={true}
                        />
                    </DialogContent>
                </Dialog>
            </div>

            {/* Target Section */}
            <Card>
                <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="text-lg font-medium">
                        {isRTL ? "التارجت الحالي" : "Current Target"}
                    </CardTitle>
                    {canManageAshbal(primaryRole) && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={() => setIsRenewDialogOpen(true)}
                        >
                            <RefreshCw className="h-4 w-4" />
                            {isRTL ? "تجديد التارجت" : "Renew Target"}
                        </Button>
                    )}
                </CardHeader>
                <CardContent>
                    <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                            <span>{activeAshbalsCount} / 10</span>
                            <span className="text-muted-foreground">
                                {Math.min(100, (activeAshbalsCount / 10) * 100).toFixed(0)}%
                            </span>
                        </div>
                        <Progress value={(activeAshbalsCount / 10) * 100} className="h-2" />
                    </div>
                </CardContent>
            </Card>

            <div className="flex items-center gap-2">
                <div className="relative flex-1 max-w-sm">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder={isRTL ? "بحث بالاسم أو الهاتف..." : "Search by name or phone..."}
                        className="pl-8"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            <Tabs defaultValue="all" className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="all">
                        {isRTL ? "الكل" : "All"}
                        <span className="ltr:ml-1.5 rtl:mr-1.5 inline-flex items-center justify-center rounded-full bg-primary/15 px-1.5 py-0.5 text-xs font-semibold text-primary">
                            {filteredUsers.length}
                        </span>
                    </TabsTrigger>
                    <TabsTrigger value="current">
                        {isRTL ? "التارجت الحالي" : "Current Target"}
                        <span className="ltr:ml-1.5 rtl:mr-1.5 inline-flex items-center justify-center rounded-full bg-primary/15 px-1.5 py-0.5 text-xs font-semibold text-primary">
                            {currentTrimesterUsers.length}
                        </span>
                    </TabsTrigger>
                    <TabsTrigger value="previous">
                        {isRTL ? "السابقين" : "Previous"}
                        <span className="ltr:ml-1.5 rtl:mr-1.5 inline-flex items-center justify-center rounded-full bg-muted-foreground/20 px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">
                            {previousUsers.length}
                        </span>
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="all">
                    <UserList users={filteredUsers} />
                </TabsContent>
                <TabsContent value="current">
                    <UserList users={currentTrimesterUsers} />
                </TabsContent>
                <TabsContent value="previous">
                    <UserList users={previousUsers} />
                </TabsContent>
            </Tabs>

            {/* View Profile Dialog */}
            <Dialog open={!!viewProfileUser} onOpenChange={(open) => !open && setViewProfileUser(null)}>
                <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-4xl max-h-[90vh] overflow-y-auto p-0 rounded-2xl sm:rounded-3xl gap-0">
                    <DialogTitle className="sr-only">
                        {isRTL ? 'الملف الشخصي للمتطوع' : "Volunteer Profile"}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        {isRTL ? 'عرض تفاصيل الملف الشخصي' : "View profile details"}
                    </DialogDescription>
                    {viewProfileUser && <VolunteerProfilePreview userId={viewProfileUser.id} />}
                </DialogContent>
            </Dialog>

            <EditAshbalDialog
                open={!!editUser}
                user={editUser}
                onOpenChange={(open) => !open && setEditUser(null)}
                onSuccess={() => {
                    fetchAshbalUsers();
                    setEditUser(null);
                }}
            />

            {/* Renew Target Confirmation Dialog */}
            <AlertDialog open={isRenewDialogOpen} onOpenChange={setIsRenewDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{isRTL ? "تجديد التارجت" : "Renew Target"}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {isRTL
                                ? "هل أنت متأكد من تجديد التارجت؟ سيتم نقل جميع الأشبال الحاليين إلى قائمة السابقين، وسيبدأ تارجت جديد."
                                : "Are you sure you want to renew the target? All current active Ashbals will be moved to the previous list, and a new target will start."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{isRTL ? "إلغاء" : "Cancel"}</AlertDialogCancel>
                        <AlertDialogAction onClick={handleRenewTarget} disabled={isRenewing}>
                            {isRenewing ? (
                                <Loader2 className="h-4 w-4 animate-spin ltr:mr-2 rtl:ml-2" />
                            ) : null}
                            {isRTL ? "تأكيد التجديد" : "Confirm Renewal"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Delete User Confirmation Dialog */}
            <AlertDialog open={!!deleteUser} onOpenChange={(open) => !open && setDeleteUser(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{isRTL ? "حذف المستخدم" : "Delete User"}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {isRTL
                                ? `هل أنت متأكد من حذف ${deleteUser?.full_name}؟ لا يمكن التراجع عن هذا الإجراء.`
                                : `Are you sure you want to delete ${deleteUser?.full_name}? This action cannot be undone.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>{isRTL ? "إلغاء" : "Cancel"}</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDeleteUser}
                            disabled={isDeleting}
                            className="bg-red-600 hover:bg-red-700"
                        >
                            {isDeleting ? (
                                <Loader2 className="h-4 w-4 animate-spin ltr:mr-2 rtl:ml-2" />
                            ) : null}
                            {isRTL ? "مسح" : "Delete"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
