// Перевод единиц интервала в минуты.
export const scheduleUnits = {
  minutes: 1,
  hours: 60,
  days: 1440,
  weeks: 10080,
};

// Проверяет форму и подготавливает данные для backend.
export function getSchedulePayload(schedule) {
  if (!schedule.enabled) {
    return {
      scheduleEnabled: false,
      intervalMinutes: null,
    };
  }

  const value = Number(schedule.value);
  const multiplier = scheduleUnits[schedule.unit];
  const intervalMinutes = value * multiplier;

  if (
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    !Number.isSafeInteger(intervalMinutes) ||
    intervalMinutes <= 0 ||
    !Number.isFinite(
      new Date(Date.now() + intervalMinutes * 60000).getTime(),
    )
  ) {
    throw new Error("Укажите допустимый положительный целый интервал.");
  }

  return {
    scheduleEnabled: true,
    intervalMinutes,
  };
}