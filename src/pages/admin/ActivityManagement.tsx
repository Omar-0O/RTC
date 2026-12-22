import { useCallback, useEffect, useState } from 'react';
import { Plus, MoreHorizontal, Pencil, Trash2, Search, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';
import { useBranch } from '@/contexts/BranchContext';
import { BranchFilterSelect } from '@/components/common/BranchFilterSelect';

import { MultiSelect } from '@/components/ui/multi-select';

type ActivityType = {
  id: string;
  name: string;
  name_ar: string;
  description: string | null;
  description_ar: string | null;
  points: number;
  points_with_vest: number | null;
  points_without_vest: number | null;
  mode: 'individual' | 'group';
  committee_id: string | null; // Deprecated but kept for backward compatibility if needed
  activity_type_committees?: { committee_id: string }[];
};

type Committee = {
  id: string;
  name: string;
  name_ar: string;
};

export default function ActivityManagement() {
  const { t, isRTL } = useLanguage();
  const { activeBranch } = useBranch();
  const [searchQuery, setSearchQuery] = useState('');
  const [committeeFilter, setCommitteeFilter] = useState<string>('all');
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<ActivityType | null>(null);
  const [activities, setActivities] = useState<ActivityType[]>([]);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    name_ar: '',
    description: '',
    description_ar: '',
    points: 10,
    points_with_vest: 0,
    points_without_vest: 0,
    mode: 'individual' as 'individual' | 'group',
    committee_id: '', // Deprecated
    committee_ids: [] as string[],
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      let activitiesQuery = supabase
        .from('activity_types')
        .select('*, activity_type_committees(committee_id)')
        .order('created_at', { ascending: false });
      let committeesQuery = supabase
        .from('committees')
        .select('id, name, name_ar')
        .order('name');

      if (activeBranch?.id) {
        activitiesQuery = activitiesQuery.eq('branch_id', activeBranch.id);
        committeesQuery = committeesQuery.eq('branch_id', activeBranch.id);
      }

      const [activitiesRes, committeesRes] = await Promise.all([
        activitiesQuery,
        committeesQuery,
      ]);

      if (activitiesRes.error) throw activitiesRes.error;
      if (committeesRes.error) throw committeesRes.error;

      setActivities(activitiesRes.data as unknown as ActivityType[] || []);
      const rawCommittees = committeesRes.data || [];
      if (activeBranch?.id) {
        setCommittees(rawCommittees);
      } else {
        const seen = new Set<string>();
        setCommittees(rawCommittees.filter((c) => {
          const key = (c.name || c.name_ar || '').trim().toLowerCase();
          if (!key || seen.has(key)) return !key;
          seen.add(key);
          return true;
        }));
      }
    } catch (error: unknown) {
      toast.error(isRTL ? 'فشل في تحميل البيانات' : 'Failed to fetch data');
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [activeBranch?.id, isRTL]);

  useEffect(() => {
    fetchData();
  }, [activeBranch?.id, fetchData]);

  const getCommitteeName = (activity: ActivityType) => {
    const ids = activity.activity_type_committees?.map(c => c.committee_id) || [];
    if (ids.length === 0 && activity.committee_id) ids.push(activity.committee_id);

    if (ids.length === 0) return isRTL ? 'عام (بدون لجنة)' : 'General';

    const names = ids.map(id => {
      const c = committees.find(comm => comm.id === id);
      return c ? (isRTL ? c.name_ar : c.name) : '';
    }).filter(Boolean);

    return names.join(', ');
  };

  const filteredActivities = activities.filter(activity => {
    const name = isRTL ? activity.name_ar : activity.name;
    const description = isRTL ? activity.description_ar : activity.description;
    const matchesSearch =
      name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (description || '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCommittee = committeeFilter === 'all' ||
      activity.activity_type_committees?.some(c => c.committee_id === committeeFilter) ||
      activity.committee_id === committeeFilter;

    return matchesSearch && matchesCommittee;
  });

  const resetForm = () => {
    setFormData({
      name: '',
      name_ar: '',
      description: '',
      description_ar: '',
      points: 10,
      points_with_vest: 10,
      points_without_vest: 5,
      mode: 'individual',
      committee_id: '',
      committee_ids: [],
    });
  };

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      // 1. Insert activity type
      const { data, error } = await supabase.from('activity_types').insert({
        name: formData.name,
        name_ar: formData.name_ar,
        description: formData.description || null,
        description_ar: formData.description_ar || null,
        points: formData.points,
        points_with_vest: formData.points_with_vest,
        points_without_vest: formData.points_without_vest,
        mode: formData.mode,
        committee_id: null, // Deprecated, using relation table
      }).select().single();

      if (error) throw error;

      // 2. Insert committee relations
      if (formData.committee_ids.length > 0) {
        const relations = formData.committee_ids.map(cid => ({
          activity_type_id: data.id,
          committee_id: cid
        }));

        const { error: relError } = await supabase
          .from('activity_type_committees')
          .insert(relations);

        if (relError) throw relError;
      }

      toast.success(isRTL ? 'تم إنشاء نوع المهمة بنجاح' : 'Task type created successfully');
      setIsAddDialogOpen(false);
      resetForm();
      fetchData();
    } catch (error: unknown) {
      toast.error(isRTL ? 'فشل في إنشاء نوع المهمة' : 'Failed to create task type');
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedActivity) return;
    setSubmitting(true);
    try {
      // 1. Update activity type
      const { error } = await supabase.from('activity_types').update({
        name: formData.name,
        name_ar: formData.name_ar,
        description: formData.description || null,
        description_ar: formData.description_ar || null,
        points: formData.points,
        points_with_vest: formData.points_with_vest,
        points_without_vest: formData.points_without_vest,
        mode: formData.mode,
        committee_id: null,
      }).eq('id', selectedActivity.id);

      if (error) throw error;

      // 2. Update committee relations
      // First delete existing
      const { error: deleteError } = await supabase
        .from('activity_type_committees')
        .delete()
        .eq('activity_type_id', selectedActivity.id);

      if (deleteError) throw deleteError;

      // Then insert new
      if (formData.committee_ids.length > 0) {
        const relations = formData.committee_ids.map(cid => ({
          activity_type_id: selectedActivity.id,
          committee_id: cid
        }));

        const { error: insertError } = await supabase
          .from('activity_type_committees')
          .insert(relations);

        if (insertError) throw insertError;
      }

      toast.success(isRTL ? 'تم تحديث نوع المهمة بنجاح' : 'Task type updated successfully');
      setIsEditDialogOpen(false);
      setSelectedActivity(null);
      resetForm();
      fetchData();
    } catch (error: unknown) {
      toast.error(isRTL ? 'فشل في تحديث نوع المهمة' : 'Failed to update task type');
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteActivity = async () => {
    if (!selectedActivity) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.from('activity_types').delete().eq('id', selectedActivity.id);

      if (error) {
        console.error('Delete error:', error);
        throw error;
      }

      toast.success(isRTL ? 'تم حذف نوع المهمة بنجاح' : 'Task type deleted successfully');
      setIsDeleteDialogOpen(false);
      setSelectedActivity(null);
      fetchData();
    } catch (error: unknown) {
      console.error('Failed to delete activity:', error);
      toast.error(isRTL ? 'فشل في حذف نوع المهمة. قد يكون هناك مشاركات مرتبطة به.' : 'Failed to delete task type. There might be submissions linked to it.');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditDialog = (activity: ActivityType) => {
    setSelectedActivity(activity);

    // Extract committee IDs from relation or fallback to legacy ID
    let linkedCommittees = activity.activity_type_committees?.map(c => c.committee_id) || [];
    if (linkedCommittees.length === 0 && activity.committee_id) {
      linkedCommittees = [activity.committee_id];
    }

    setFormData({
      name: activity.name,
      name_ar: activity.name_ar,
      description: activity.description || '',
      description_ar: activity.description_ar || '',
      points: activity.points,
      points_with_vest: activity.points_with_vest ?? activity.points,
      points_without_vest: activity.points_without_vest ?? activity.points,
      mode: activity.mode,
      committee_id: '',
      committee_ids: linkedCommittees,
    });
    setIsEditDialogOpen(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{isRTL ? 'أنواع المهام' : 'Task Types'}</h1>
          <p className="text-muted-foreground">{isRTL ? 'إدارة أنواع المهام التطوعية والأثر' : 'Manage volunteer task types and impact values'}</p>
        </div>
        <Dialog open={isAddDialogOpen} onOpenChange={(open) => { setIsAddDialogOpen(open); if (!open) resetForm(); }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              {isRTL ? 'إضافة نوع مهمة' : 'Add Task Type'}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{isRTL ? 'إنشاء نوع مهمة' : 'Create Task Type'}</DialogTitle>
              <DialogDescription>
                {isRTL ? 'تعريف نوع جديد من المهام التطوعية' : 'Define a new type of volunteer task.'}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddActivity}>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="name">Task Type Name (EN)</Label>
                    <Input
                      id="name"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Enter name"
                      required
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="name_ar">نوع المهمة (عربي)</Label>
                    <Input
                      id="name_ar"
                      value={formData.name_ar}
                      onChange={(e) => setFormData({ ...formData, name_ar: e.target.value })}
                      placeholder="أدخل الاسم"
                      required
                      dir="rtl"
                    />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label>{isRTL ? 'اللجان' : 'Committees'}</Label>
                  <MultiSelect
                    options={committees.map(c => ({ value: c.id, label: isRTL ? c.name_ar : c.name }))}
                    selected={formData.committee_ids}
                    onChange={(selected) => setFormData({ ...formData, committee_ids: selected })}
                    placeholder={isRTL ? 'اختر اللجان...' : 'Select committees...'}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2 p-3 border rounded-md bg-muted/20 space-y-3">
                    <p className="text-sm font-medium">{isRTL ? 'إعدادات الأثر' : 'Impact Settings'}</p>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="grid gap-2">
                        <Label htmlFor="points" className="text-xs">{isRTL ? 'الأساسي' : 'Base'}</Label>
                        <Input
                          id="points"
                          type="number"
                          min="1"
                          value={formData.points}
                          onChange={(e) => setFormData({ ...formData, points: parseInt(e.target.value) || 0 })}
                          required
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="points_vest" className="text-xs">{isRTL ? 'مع Vest' : 'With Vest'}</Label>
                        <Input
                          id="points_vest"
                          type="number"
                          min="1"
                          value={formData.points_with_vest}
                          onChange={(e) => setFormData({ ...formData, points_with_vest: parseInt(e.target.value) || 0 })}
                          required
                          className="border-green-200 focus-visible:ring-green-500"
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor="points_no_vest" className="text-xs">{isRTL ? 'بدون Vest' : 'No Vest'}</Label>
                        <Input
                          id="points_no_vest"
                          type="number"
                          min="1"
                          value={formData.points_without_vest}
                          onChange={(e) => setFormData({ ...formData, points_without_vest: parseInt(e.target.value) || 0 })}
                          required
                          className="border-orange-200 focus-visible:ring-orange-500"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="mode">{isRTL ? 'النوع' : 'Mode'}</Label>
                    <Select
                      value={formData.mode}
                      onValueChange={(value: 'individual' | 'group') => setFormData({ ...formData, mode: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="individual">{isRTL ? 'فردي' : 'Individual'}</SelectItem>
                        <SelectItem value="group">{isRTL ? 'جماعي' : 'Group'}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">Description (EN)</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Describe this activity"
                    rows={2}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description_ar">الوصف (عربي)</Label>
                  <Textarea
                    id="description_ar"
                    value={formData.description_ar}
                    onChange={(e) => setFormData({ ...formData, description_ar: e.target.value })}
                    placeholder="وصف المهمة"
                    rows={2}
                    dir="rtl"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                  {isRTL ? 'إلغاء' : 'Cancel'}
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {isRTL ? 'إنشاء' : 'Create'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>{isRTL ? 'الفلاتر' : 'Filters'}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={isRTL ? 'البحث في الأنشطة...' : 'Search activities...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <BranchFilterSelect className="w-full sm:w-[190px]" />
            <Select value={committeeFilter} onValueChange={setCommitteeFilter}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder={isRTL ? 'فلترة حسب اللجنة' : 'Filter by committee'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{isRTL ? 'جميع اللجان' : 'All Committees'}</SelectItem>

                {committees.map(committee => (
                  <SelectItem key={committee.id} value={committee.id}>
                    {isRTL ? committee.name_ar : committee.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Activities Table */}
      <Card>
        <CardHeader>
          <CardTitle>{isRTL ? 'أنواع المهام' : 'Task Types'} ({filteredActivities.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <>
            {/* Mobile View (Cards) */}
            <div className="grid gap-4 md:hidden">
              {filteredActivities.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  {isRTL ? 'لا توجد مهام' : 'No tasks found'}
                </p>
              ) : (
                filteredActivities.map((activity) => (
                  <Card key={activity.id} className="overflow-hidden">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-semibold">{isRTL ? activity.name_ar : activity.name}</p>
                          <span className="text-sm text-muted-foreground block mt-1">
                            {isRTL ? activity.description_ar : activity.description}
                          </span>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="-mr-2">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEditDialog(activity)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              {isRTL ? 'تعديل' : 'Edit'}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => {
                                setSelectedActivity(activity);
                                setIsDeleteDialogOpen(true);
                              }}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              {isRTL ? 'حذف' : 'Delete'}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      <div className="mt-4 grid gap-2 text-sm">
                        <div className="flex justify-between items-center py-1 border-b">
                          <span className="text-muted-foreground">{isRTL ? 'اللجنة' : 'Committee'}</span>
                          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                            {getCommitteeName(activity)}
                          </span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-b">
                          <span className="text-muted-foreground">{isRTL ? 'الأثر' : 'Impact'}</span>
                          <div className="flex flex-col items-end">
                            <span className="font-bold text-primary">{activity.points}</span>
                            {(activity.points_with_vest || activity.points_without_vest) && (
                              <span className="text-xs text-muted-foreground">
                                V: {activity.points_with_vest} | NV: {activity.points_without_vest}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex justify-between items-center py-1">
                          <span className="text-muted-foreground">{isRTL ? 'النوع' : 'Mode'}</span>
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${activity.mode === 'group' ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'
                            }`}>
                            {activity.mode === 'group' ? (isRTL ? 'جماعي' : 'Group') : (isRTL ? 'فردي' : 'Individual')}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>

            {/* Desktop View (Table) */}
            <div className="hidden md:block">
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-start whitespace-nowrap">{isRTL ? 'نوع المهمة' : 'Task Type Name'}</TableHead>
                      <TableHead className="text-start whitespace-nowrap">{isRTL ? 'اللجنة' : 'Committee'}</TableHead>
                      <TableHead className="text-start whitespace-nowrap">{isRTL ? 'الأثر' : 'Impact'}</TableHead>
                      <TableHead className="text-start whitespace-nowrap">{isRTL ? 'النوع' : 'Mode'}</TableHead>
                      <TableHead className="max-w-[200px] text-start whitespace-nowrap">{isRTL ? 'الوصف' : 'Description'}</TableHead>
                      <TableHead className="w-[50px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredActivities.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                          {isRTL ? 'لا توجد مهام' : 'No tasks found'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredActivities.map((activity) => (
                        <TableRow key={activity.id}>
                          <TableCell className="font-medium">
                            {isRTL ? activity.name_ar : activity.name}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                              {getCommitteeName(activity)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-bold text-primary">{activity.points} {isRTL ? 'أثر' : 'pts'}</span>
                              {(activity.points_with_vest != null && activity.points_without_vest != null) && (
                                <span className="text-[10px] text-muted-foreground">
                                  With Vest: {activity.points_with_vest} | No Vest: {activity.points_without_vest}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${activity.mode === 'group' ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'
                              }`}>
                              {activity.mode === 'group' ? (isRTL ? 'جماعي' : 'Group') : (isRTL ? 'فردي' : 'Individual')}
                            </span>
                          </TableCell>
                          <TableCell className="max-w-[200px]">
                            <span className="text-sm text-muted-foreground truncate block">
                              {isRTL ? activity.description_ar : activity.description}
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
                                <DropdownMenuItem onClick={() => openEditDialog(activity)}>
                                  <Pencil className="mr-2 h-4 w-4" />
                                  {isRTL ? 'تعديل' : 'Edit'}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => {
                                    setSelectedActivity(activity);
                                    setIsDeleteDialogOpen(true);
                                  }}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  {isRTL ? 'حذف' : 'Delete'}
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
          </>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={(open) => { setIsEditDialogOpen(open); if (!open) { setSelectedActivity(null); resetForm(); } }}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isRTL ? 'تعديل نوع المهمة' : 'Edit Task Type'}</DialogTitle>
            <DialogDescription>
              {isRTL ? 'تحديث تفاصيل نوع المهمة' : 'Update task type details.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditActivity}>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="edit-name">Task Type Name (EN)</Label>
                  <Input
                    id="edit-name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="edit-name_ar">نوع المهمة (عربي)</Label>
                  <Input
                    id="edit-name_ar"
                    value={formData.name_ar}
                    onChange={(e) => setFormData({ ...formData, name_ar: e.target.value })}
                    required
                    dir="rtl"
                  />
                </div>
              </div>
              <div className="grid gap-2">
                <Label>{isRTL ? 'اللجان' : 'Committees'}</Label>
                <MultiSelect
                  options={committees.map(c => ({ value: c.id, label: isRTL ? c.name_ar : c.name }))}
                  selected={formData.committee_ids}
                  onChange={(selected) => setFormData({ ...formData, committee_ids: selected })}
                  placeholder={isRTL ? 'اختر اللجان...' : 'Select committees...'}
                />
              </div>
              <div className="col-span-2 p-3 border rounded-md bg-muted/20 space-y-3">
                <p className="text-sm font-medium">{isRTL ? 'إعدادات الأثر' : 'Impact Settings'}</p>
                <div className="grid grid-cols-3 gap-3">
                  <div className="grid gap-2">
                    <Label htmlFor="edit-points" className="text-xs">{isRTL ? 'الأساسي' : 'Base'}</Label>
                    <Input
                      id="edit-points"
                      type="number"
                      min="1"
                      value={formData.points}
                      onChange={(e) => setFormData({ ...formData, points: parseInt(e.target.value) || 0 })}
                      required
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="edit-points_vest" className="text-xs">{isRTL ? 'مع Vest' : 'With Vest'}</Label>
                    <Input
                      id="edit-points_vest"
                      type="number"
                      min="1"
                      value={formData.points_with_vest}
                      onChange={(e) => setFormData({ ...formData, points_with_vest: parseInt(e.target.value) || 0 })}
                      required
                      className="border-green-200 focus-visible:ring-green-500"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="edit-points_no_vest" className="text-xs">{isRTL ? 'بدون Vest' : 'No Vest'}</Label>
                    <Input
                      id="edit-points_no_vest"
                      type="number"
                      min="1"
                      value={formData.points_without_vest}
                      onChange={(e) => setFormData({ ...formData, points_without_vest: parseInt(e.target.value) || 0 })}
                      required
                      className="border-orange-200 focus-visible:ring-orange-500"
                    />
                  </div>
                </div>
              </div>
              <div className="grid gap-2">
                <Label>{isRTL ? 'النوع' : 'Mode'}</Label>
                <Select
                  value={formData.mode}
                  onValueChange={(value: 'individual' | 'group') => setFormData({ ...formData, mode: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="individual">{isRTL ? 'فردي' : 'Individual'}</SelectItem>
                    <SelectItem value="group">{isRTL ? 'جماعي' : 'Group'}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Description (EN)</Label>
                <Textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                />
              </div>
              <div className="grid gap-2">
                <Label>الوصف (عربي)</Label>
                <Textarea
                  value={formData.description_ar}
                  onChange={(e) => setFormData({ ...formData, description_ar: e.target.value })}
                  rows={2}
                  dir="rtl"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                {isRTL ? 'إلغاء' : 'Cancel'}
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isRTL ? 'حفظ التغييرات' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{isRTL ? 'حذف نوع المهمة؟' : 'Delete Task Type?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {isRTL
                ? `هل أنت متأكد من حذف "${selectedActivity?.name_ar}"؟ لا يمكن التراجع عن هذا الإجراء.`
                : `Are you sure you want to delete "${selectedActivity?.name}"? This action cannot be undone.`
              }
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{isRTL ? 'إلغاء' : 'Cancel'}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteActivity}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={submitting}
            >
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isRTL ? 'حذف' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
