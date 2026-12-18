import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { api } from '../../lib/api';
import { toPersianDigits } from '../../lib/jalali';
import { Member } from '../../types/member';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Alert } from '../ui/Alert';

interface ProfileCompletionFormProps {
  member: Member;
  onComplete: (updated: Member) => void;
}

const JALALI_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
];

const JALALI_YEARS = Array.from({ length: 1395 - 1315 + 1 }, (_, i) => 1395 - i);
const JALALI_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function parseInitialDob(dob?: string | null) {
  if (!dob) return { year: '', month: '', day: '' };
  const parts = dob.split('/');
  if (parts.length !== 3) return { year: '', month: '', day: '' };
  return {
    year: parts[0],
    month: String(Number(parts[1]) || ''),
    day: String(Number(parts[2]) || ''),
  };
}

export const ProfileCompletionForm: React.FC<ProfileCompletionFormProps> = ({
  member,
  onComplete,
}) => {
  const isPlaceholder = member.first_name === 'کاربر' && member.last_name === 'پروشات';
  const initialDob = parseInitialDob(member.date_of_birth);

  const [firstName, setFirstName] = useState(isPlaceholder ? '' : member.first_name || '');
  const [lastName, setLastName] = useState(isPlaceholder ? '' : member.last_name || '');
  const [year, setYear] = useState(initialDob.year);
  const [month, setMonth] = useState(initialDob.month);
  const [day, setDay] = useState(initialDob.day);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectClass =
    'w-full min-h-[46px] appearance-none bg-[#141418] border border-[#EDE8DF]/15 hover:border-[#EDE8DF]/30 focus:border-[#C9A96A] focus:ring-2 focus:ring-[#C9A96A]/35 text-[#EDE8DF] rounded-[2px] text-sm px-3 pl-8 outline-none transition-all duration-200 cursor-pointer';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const fn = firstName.trim();
    const ln = lastName.trim();
    if (fn.length < 2 || ln.length < 2) {
      setError('لطفاً نام و نام خانوادگی خود را کامل وارد کنید.');
      return;
    }

    const m = Number(month);
    const d = Number(day);
    const y = Number(year);
    if (!y || !m || !d) {
      setError('لطفاً روز، ماه و سال تولد خود را انتخاب کنید.');
      return;
    }
    if (m >= 7 && d > 30) {
      setError('ماه انتخاب‌شده حداکثر ۳۰ روز دارد.');
      return;
    }

    const dateOfBirth = `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;
    setLoading(true);
    try {
      const res = await api.post('/me/profile', {
        first_name: fn,
        last_name: ln,
        date_of_birth: dateOfBirth,
      });
      if (res?.member) {
        onComplete(res.member);
      }
    } catch (err: any) {
      setError(err?.message || 'ثبت اطلاعات با خطا مواجه شد. لطفاً دوباره تلاش کنید.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error && <Alert type="error">{error}</Alert>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="نام"
          name="first_name"
          placeholder="مثال: علی"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          disabled={loading}
          autoFocus
        />
        <Input
          label="نام خانوادگی"
          name="last_name"
          placeholder="مثال: رضایی"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          disabled={loading}
        />
      </div>

      <div className="space-y-1.5 text-right">
        <label className="block text-[11px] font-bold text-[#8A857B]">
          تاریخ تولد (شمسی)
        </label>
        <div className="grid grid-cols-3 gap-2.5">
          <div className="relative">
            <select
              aria-label="روز تولد"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              disabled={loading}
              className={selectClass}
            >
              <option value="">روز</option>
              {JALALI_DAYS.map((d) => (
                <option key={d} value={String(d)}>
                  {toPersianDigits(d)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[#C9A96A] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="relative">
            <select
              aria-label="ماه تولد"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              disabled={loading}
              className={selectClass}
            >
              <option value="">ماه</option>
              {JALALI_MONTHS.map((label, idx) => (
                <option key={label} value={String(idx + 1)}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[#C9A96A] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="relative">
            <select
              aria-label="سال تولد"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              disabled={loading}
              className={selectClass}
            >
              <option value="">سال</option>
              {JALALI_YEARS.map((y) => (
                <option key={y} value={String(y)}>
                  {toPersianDigits(y)}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[#C9A96A] pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>
      </div>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="w-full mt-2"
        loading={loading}
      >
        ثبت اطلاعات و ورود به پنل
      </Button>
    </form>
  );
};
