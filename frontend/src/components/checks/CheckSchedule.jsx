import { useContext } from "react";
import { ThemeContext } from "../contexts/ThemeContext";
import { scheduleUnits } from "../../utils/checkSchedule";

// Восстанавливает поля формы из сохранённого расписания.
export function scheduleFromCheck(check) {
  const minutes = Number(check?.interval);
  const enabled = Boolean(Number(check?.scheduled));

  if (!enabled || !Number.isSafeInteger(minutes) || minutes <= 0) {
    return {
      enabled,
      value: "",
      unit: "minutes",
    };
  }

  for (const unit of ["weeks", "days", "hours", "minutes"]) {
    if (minutes % scheduleUnits[unit] === 0) {
      return {
        enabled,
        value: String(minutes / scheduleUnits[unit]),
        unit,
      };
    }
  }
}

// Показывает настройки. Значения хранит родительская страница.
function CheckSchedule({ value, onChange, disabled = false }) {
  const { theme } = useContext(ThemeContext);

  const inputClass = `${
    theme === "dark"
      ? "border-light text-white dark-input-bg dark-input"
      : "border-dark"
  }`;

  function updateField(field, fieldValue) {
    onChange({
      ...value,
      [field]: fieldValue,
    });
  }

  return (
    <fieldset className="mb-4" disabled={disabled}>
      <div className="form-check mb-3">
        <label className="form-check-label">
          <input
            className="form-check-input"
            type="checkbox"
            checked={value.enabled}
            onChange={(event) => {
              const enabled = event.target.checked;

              onChange({
                enabled,
                value: "",
                unit: "minutes",
              });
            }}
          />
          Запускать по расписанию
        </label>
      </div>

      {value.enabled && (
        <>
          <div className="row g-2 align-items-end">
            <div className="col-sm-4">
              <label className="form-label d-block">
                Интервал
                <input
                  className={`form-control mt-1 ${inputClass}`}
                  type="number"
                  min={1}
                  step={1}
                  value={value.value}
                  onChange={(event) => {
                    updateField("value", event.target.value);
                  }}
                />
              </label>
            </div>

            <div className="col-sm-4">
              <label className="form-label d-block">
                Единица
                <select
                  className={`form-select mt-1 ${inputClass}`}
                  value={value.unit}
                  onChange={(event) => {
                    updateField("unit", event.target.value);
                  }}
                >
                  <option className="options-text" value="minutes">Минуты</option>
                  <option className="options-text" value="hours">Часы</option>
                  <option className="options-text" value="days">Дни</option>
                  <option className="options-text" value="weeks">Недели</option>
                </select>
              </label>
            </div>
          </div>

          <p className="small mt-2 mb-0">
            Первый запуск — через указанный интервал после сохранения
            расписания. Последующие — после завершения предыдущей автоматической
            проверки. Backend должен быть запущен.
          </p>
        </>
      )}
    </fieldset>
  );
}

export default CheckSchedule;
