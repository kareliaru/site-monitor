// Планировщик запусков по расписанию
function createCheckScheduler(db, checkExecutionService) {
  let started = false;
  let timer = null;

  // Получает одну запись из SQLite.
  function getRow(sql, params) {
    return new Promise((resolve, reject) => {
      db.get(sql, params, (error, row) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(row);
      });
    });
  }

  // Выполняет изменение в SQLite и возвращает число изменённых записей.
  function runSql(sql, params) {
    return new Promise((resolve, reject) => {
      db.run(sql, params, function (error) {
        if (error) {
          reject(error);
          return;
        }

        resolve(this.changes);
      });
    });
  }

  // Проверяет расписание и выполняет ближайшую просроченную проверку.
  async function tick() {
    try {
      if (!started || checkExecutionService.isBusy()) {
        return;
      }

      const check = await getRow(
        `select checks.id,
                checks.user_id,
                checks.interval_minutes,
                checks.next_run_at
         from saved_checks as checks
         join users on users.id = checks.user_id
         where checks.schedule_enabled = 1
           and checks.is_active = 1
           and users.is_blocked = 0
           and checks.interval_minutes > 0
           and julianday(checks.next_run_at) <= julianday(?)
         order by julianday(checks.next_run_at), checks.id
         limit 1`,
        [new Date().toISOString()],
      );

      if (!check || !started) {
        return;
      }

      const intervalMs = check.interval_minutes * 60 * 1000;
      const reservedDate = new Date(Date.now() + intervalMs);

      if (!Number.isFinite(reservedDate.getTime())) {
        throw new Error(
          `Некорректный интервал конфига №${check.id}`,
        );
      }

      const reservedNextRunAt = reservedDate.toISOString();

      // Резервирует запуск, только если расписание не изменили после чтения.
      const claimed = await runSql(
        `update saved_checks
         set next_run_at = ?
         where id = ?
           and user_id = ?
           and schedule_enabled = 1
           and is_active = 1
           and next_run_at = ?
           and interval_minutes = ?
           and exists (
             select 1 from users
             where users.id = saved_checks.user_id
               and users.is_blocked = 0
           )`,
        [
          reservedNextRunAt,
          check.id,
          check.user_id,
          check.next_run_at,
          check.interval_minutes,
        ],
      );

      if (claimed === 0) {
        return;
      }

      let postponed = false;

      try {
        const result =
          await checkExecutionService.executeSavedCheck({
            checkId: check.id,
            userId: check.user_id,
          });

        console.log(
          `[Расписание] Конфиг №${check.id}: ${result.status}, ` +
          `результат №${result.resultId}`,
        );
      } catch (error) {
        if (error.status === 409) {
          // Ручной запуск успел занять сервис: возвращаем прежнее время.
          postponed = true;

          await runSql(
            `update saved_checks
             set next_run_at = ?
             where id = ?
               and next_run_at = ?
               and interval_minutes = ?`,
            [
              check.next_run_at,
              check.id,
              reservedNextRunAt,
              check.interval_minutes,
            ],
          );
        } else {
          console.error(
            `[Расписание] Ошибка конфига №${check.id}:`,
            error.message,
          );
        }
      } finally {
        if (!postponed) {
          // Назначает следующий запуск после завершения текущего.
          // Изменённое пользователем расписание не перезаписывает.
          const nextRunAt = new Date(
            Date.now() + intervalMs,
          ).toISOString();

          await runSql(
            `update saved_checks
             set next_run_at = ?
             where id = ?
               and schedule_enabled = 1
               and next_run_at = ?
               and interval_minutes = ?`,
            [
              nextRunAt,
              check.id,
              reservedNextRunAt,
              check.interval_minutes,
            ],
          );
        }
      }
    } catch (error) {
      console.error("[Расписание] Ошибка планировщика:", error.message);
    } finally {
      // Следующий опрос начинается после завершения предыдущего.
      if (started) {
        timer = setTimeout(tick, 10000);
      }
    }
  }

  // Включает планировщик. Повторный вызов не создаёт второй таймер.
  function start() {
    if (started) {
      return;
    }

    started = true;
    console.log("[Расписание] Планировщик запущен");
    void tick();
  }

  // Останавливает будущие опросы. Текущая проверка завершится штатно.
  function stop() {
    started = false;
    clearTimeout(timer);
    timer = null;
  }

  return { start, stop };
}

module.exports = {
  createCheckScheduler,
};