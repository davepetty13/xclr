"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveSettings } from "@/app/(app)/profile/actions";
import { DAY_END_HOURS, hourLabel, type DayEndMode } from "@/lib/time";
import { Chip, ChipGroup, FieldTitle, ProfileSection, SaveRow, inputClass } from "@/components/app/profile-ui";

const TIMEZONES: { value: string; label: string }[] = [
  { value: "Asia/Manila", label: "Manila (GMT+8)" },
  { value: "Asia/Singapore", label: "Singapore (GMT+8)" },
  { value: "Asia/Hong_Kong", label: "Hong Kong (GMT+8)" },
  { value: "Asia/Tokyo", label: "Tokyo (GMT+9)" },
  { value: "Asia/Seoul", label: "Seoul (GMT+9)" },
  { value: "Asia/Bangkok", label: "Bangkok (GMT+7)" },
  { value: "Asia/Jakarta", label: "Jakarta (GMT+7)" },
  { value: "Asia/Dubai", label: "Dubai (GMT+4)" },
  { value: "Australia/Sydney", label: "Sydney" },
  { value: "Pacific/Auckland", label: "Auckland" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Berlin", label: "Berlin / Central Europe" },
  { value: "America/New_York", label: "New York (US Eastern)" },
  { value: "America/Chicago", label: "Chicago (US Central)" },
  { value: "America/Denver", label: "Denver (US Mountain)" },
  { value: "America/Los_Angeles", label: "Los Angeles (US Pacific)" },
  { value: "Pacific/Honolulu", label: "Honolulu" },
  { value: "UTC", label: "UTC" },
];

// Two pages share this form (You → Units, You → My day ends); each shows its
// own part and saves the rest unchanged.
export function ProfileSettingsForm({
  part,
  initial,
}: {
  part: "units" | "day";
  initial: { weight_unit: "kg" | "lbs"; timezone: string; day_end_mode: DayEndMode; day_end_hour: number };
}) {
  const router = useRouter();
  const [unit, setUnit] = useState(initial.weight_unit);
  const [tz, setTz] = useState(initial.timezone || "Asia/Manila");
  const [dayMode, setDayMode] = useState<DayEndMode>(initial.day_end_mode);
  const [dayHour, setDayHour] = useState<number>(initial.day_end_hour >= 1 ? initial.day_end_hour : 4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const options = TIMEZONES.some((t) => t.value === tz) ? TIMEZONES : [{ value: tz, label: tz }, ...TIMEZONES];

  async function save() {
    if (busy) return;
    setError(null);
    setSaved(false);
    setBusy(true);
    const r = await saveSettings({
      weight_unit: unit,
      timezone: tz,
      day_end_mode: dayMode,
      day_end_hour: dayMode === "midnight" ? 0 : dayHour,
    });
    setBusy(false);
    if (!r.ok) setError(r.error);
    else {
      setSaved(true);
      router.refresh();
    }
  }

  return (
    <ProfileSection title={part === "units" ? "Units" : "My day ends"} id="profile-settings">
      {part === "units" ? (
        <>
      <ChipGroup label="Weight unit">
        {(["kg", "lbs"] as const).map((u) => (
          <Chip key={u} role="radio" on={unit === u} onClick={() => setUnit(u)}>
            {u}
          </Chip>
        ))}
      </ChipGroup>
      <p className="-mt-3 text-xs font-medium text-muted">Display only. Xclr always stores kilograms.</p>

      <label className="block">
        <FieldTitle>Timezone</FieldTitle>
        <select className={inputClass} value={tz} onChange={(e) => setTz(e.target.value)}>
          {options.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs font-medium text-muted">
          Sets when your day starts for food, sleep and training.
        </span>
      </label>
        </>
      ) : (
        <>
      <ChipGroup label="My day ends">
        {(
          [
            ["midnight", "At midnight"],
            ["time", "At a time I pick"],
            ["tap", "When I tap End my day"],
          ] as const
        ).map(([m, label]) => (
          <Chip
            key={m}
            role="radio"
            on={dayMode === m}
            onClick={() => {
              setDayMode(m);
              if (m === "time" && initial.day_end_mode !== "time" && dayHour === 4) setDayHour(3);
            }}
          >
            {label}
          </Chip>
        ))}
      </ChipGroup>
      {dayMode !== "midnight" ? (
        <label className="-mt-1 block">
          <FieldTitle>{dayMode === "time" ? "Ends at" : "Latest it can end"}</FieldTitle>
          <select className={inputClass} value={dayHour} onChange={(e) => setDayHour(Number(e.target.value))}>
            {DAY_END_HOURS.map((h) => (
              <option key={h} value={h}>
                {hourLabel(h)} (the morning after)
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <p className="-mt-3 text-xs font-medium text-muted">
        {dayMode === "midnight"
          ? "Food you log after 12 AM counts toward the new day."
          : dayMode === "time"
            ? `Up late? Food you log before ${hourLabel(dayHour)} still counts toward the day before.`
            : `Tap End my day on Today (from 6 PM). Forget, and it ends at ${hourLabel(dayHour)}.`}
      </p>
        </>
      )}

      <SaveRow busy={busy} error={error} saved={saved} onSave={() => void save()} />
    </ProfileSection>
  );
}
