import { Building2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useBranch } from '@/contexts/BranchContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { cn } from '@/lib/utils';

interface BranchFilterSelectProps {
  className?: string;
}

/**
 * Branch filter dropdown for global admins / technical directors (`canViewAllBranches`).
 * Synced directly with `BranchContext.activeBranch` so switching here updates all queries and the sidebar.
 */
export function BranchFilterSelect({ className }: BranchFilterSelectProps) {
  const { activeBranch, branches, setActiveBranch, canViewAllBranches } = useBranch();
  const { language, isRTL } = useLanguage();

  if (!canViewAllBranches || branches.length === 0) return null;

  const value = activeBranch?.id ?? 'all';

  return (
    <Select
      value={value}
      onValueChange={(nextId) => {
        if (nextId === 'all') {
          setActiveBranch(null);
          return;
        }
        const found = branches.find((b) => b.id === nextId) ?? null;
        setActiveBranch(found);
      }}
    >
      <SelectTrigger className={cn('w-full sm:w-[180px]', className)}>
        <div className="flex items-center gap-2 truncate">
          <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <SelectValue placeholder={isRTL ? 'كل الفروع' : 'All Branches'} />
        </div>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">
          {language === 'ar' ? 'كل الفروع' : 'All Branches'}
        </SelectItem>
        {branches.map((branch) => (
          <SelectItem key={branch.id} value={branch.id}>
            {language === 'ar' ? branch.name_ar : branch.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
