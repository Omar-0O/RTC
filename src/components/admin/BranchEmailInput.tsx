import { Input } from '@/components/ui/input';
import { tryBuildBranchEmail } from '@/utils/branchEmail';

interface BranchEmailInputProps {
  id?: string;
  value: string;
  emailTag: string | null | undefined;
  isRTL: boolean;
  disabled?: boolean;
  required?: boolean;
  onChange: (localPart: string) => void;
}

/**
 * Email input locked to a branch's email tag: the user only types the part before "@",
 * and "@<emailTag>" is displayed as a fixed suffix.
 */
export function BranchEmailInput({
  id,
  value,
  emailTag,
  isRTL,
  disabled,
  required,
  onChange,
}: BranchEmailInputProps) {
  const cleanTag = emailTag?.trim().toLowerCase() || '';
  const localOnly = value.includes('@') ? value.slice(0, value.indexOf('@')) : value;
  const preview = tryBuildBranchEmail(localOnly, cleanTag);

  const handleChange = (raw: string) => {
    const stripped = raw.includes('@') ? raw.slice(0, raw.indexOf('@')) : raw;
    onChange(stripped.replace(/\s+/g, ''));
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-stretch rounded-md border border-input bg-background ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 overflow-hidden" dir="ltr">
        <Input
          id={id}
          type="text"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={localOnly}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="username"
          disabled={disabled || !cleanTag}
          required={required}
          className="border-0 rounded-none focus-visible:ring-0 focus-visible:ring-offset-0 flex-1 min-w-0"
        />
        <span
          className="inline-flex items-center px-2.5 text-xs sm:text-sm font-mono text-muted-foreground bg-muted/60 border-l border-input shrink-0 select-all"
          title={cleanTag ? `@${cleanTag}` : undefined}
        >
          {cleanTag ? `@${cleanTag}` : '@...'}
        </span>
      </div>
      {cleanTag ? (
        <p className="text-xs text-muted-foreground">
          {preview ? (
            <>
              {isRTL ? 'الإيميل الكامل: ' : 'Full email: '}
              <span className="font-mono font-medium text-foreground" dir="ltr">{preview}</span>
            </>
          ) : (
            isRTL
              ? `اكتب الجزء قبل الـ @ فقط — الوسم @${cleanTag} بيتضاف تلقائياً`
              : `Type only the username — @${cleanTag} is added automatically`
          )}
        </p>
      ) : (
        <p className="text-xs text-destructive">
          {isRTL ? 'يرجى اختيار فرع له وسم بريد إلكتروني' : 'Please select a branch with an email tag'}
        </p>
      )}
    </div>
  );
}
