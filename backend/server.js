//инициализация пакетов
require("dotenv").config();
const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const {
  encryptApiHeaders,
  maskApiHeaders,
  updateApiHeaders,
} = require("./src/utils/apiHeadersHelper");
const {
  prepareFullscreenConfig,
  maskFullscreenConfig,
} = require("./src/utils/fullscreenAuthHelper");

const { createCheckExecutionService } = require("./src/services/checkExecutionService");
const { createCheckScheduler } = require("./src/services/checkScheduler");
const { exportCheckResults } = require("./src/services/checkExportService");

const fs = require("fs");
const path = require("path");

const error500Message = `Произошла ошибка при выполнении запроса к БД:`;
const error403Message = "Нет доступа";

//ключ для создания токена
const SECRET_KEY = process.env.ENCRYPTION_KEY;

//создание express-приложение
const app = express();

//middleware-компоненты
app.use(cors());
app.use(express.json()); //json-парсер
//инициализация БД
const db = new sqlite3.Database("./site-checker.db", (err) => {
  if (err) {
    console.error(`Ошибка подключения к БД: ${err.message}`);
  } else {
    console.log("Подключение к БД успешно установлено");
    initializeDatabase();
  }
});

function initializeDatabase() {
  db.serialize(() => {
    db.run("PRAGMA foreign_keys = ON");
    //пользователи
    db.run(
      `create table if not exists users(
                id integer primary key autoincrement, 
                email text not null unique, 
                password text not null, 
                role text not null default 'user',
                is_blocked integer not null default 0,
                created_at text default current_timestamp
            )`,
    );

    db.run(
      `create table if not exists saved_checks (
            id integer primary key autoincrement,
            user_id integer not null,
            type text not null,
            name text not null,
            base_url text not null,
            paths_json text not null,
            config_json text,
            previous_result_file_path text,
            baseline_dir_path text,
            schedule_enabled integer default 0,
            interval_minutes integer,
            last_run_at text,
            next_run_at text,
            is_active integer default 1,
            created_at text default current_timestamp,
            updated_at text default current_timestamp,
            foreign key (user_id) references users(id) on delete cascade
          )`,
    );

    db.run(
      `create table if not exists check_results (
          id integer primary key autoincrement,
          user_id integer not null,
          check_id integer not null,
          type text not null,
          base_url text not null,
          paths_json text not null,
          status text not null,
          summary text,
          result_file_path text,
          report_file_path text,
          screenshot_dir_path text,
          diff_screenshot_dir_path text,
          started_at text default current_timestamp,
          finished_at text,
          duration_ms integer,
          created_at text default current_timestamp,
          foreign key (user_id) references users(id) on delete cascade,
          foreign key (check_id) references saved_checks(id) on delete cascade
        )`,
      (error) => {
        if (error) {
          console.error("Ошибка создания таблицы результатов:", error.message);
          return;
        }

        checkScheduler.start();
      },
    );
  });
}

const checkExecutionService = createCheckExecutionService(db);
const checkScheduler = createCheckScheduler(db, checkExecutionService);
//эндпоинты

`1. 1.  POST   /api/checks
    создание/сохранение новой проверки +

2.  GET    /api/checks?type=api
    получение сохранённых проверок по типу +

3.  GET    /api/checks/:id
    получение одной сохранённой проверки +

4.  PATCH  /api/checks/:id
    изменение сохранённой проверки +

5.  DELETE /api/checks/:id
    удаление сохранённой проверки +

6.  POST   /api/checks/:id/run
    запуск сохранённой проверки +

7.  GET    /api/checks/:check_id/results
    получение истории запусков одной проверки +

8.  GET    /api/results/:result_id
    получение информации об одном результате запуска +

9.  GET    /api/results/:result_id/file?type=report
    получение содержимого файла для отображения в интерфейсе +

10. GET    /api/results/:result_id/download?type=report
    скачивание файла результата   +

11. PATCH  /api/checks/:check_id/schedule
    изменение расписания запуска проверки  +

12. GET /api/checks/:check_id/export
    экспорт данных результата
`;

app.post("/register", (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      error: "Email и пароль обязательны",
    });
  }

  const hashedPassword = bcrypt.hashSync(password, 10);

  db.get("select count(*) as count from users", function (err, row) {
    if (err) {
      return res.status(500).json({
        error: `${error500Message} ${err.message}`,
      });
    }

    const isFirstUser = row.count === 0;
    const role = isFirstUser ? "admin" : "user";

    db.run(
      "insert into users(email, password, role) values(?, ?, ?)",
      [email, hashedPassword, role],
      function (err) {
        if (err) {
          if (err.message.includes("UNIQUE constraint failed")) {
            return res.status(409).json({
              error: "Пользователь с таким email уже существует",
            });
          }

          return res.status(500).json({
            error: `${error500Message} ${err.message}`,
          });
        }

        return res.status(201).json({
          message: "Новый пользователь зарегистрирован",
          user: {
            id: this.lastID,
            email,
            role,
          },
        });
      },
    );
  });
});

app.post("/login", (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      error: "Email и пароль обязательны",
    });
  }

  db.get("select * from users where email = ?", [email], function (err, user) {
    if (err) {
      return res.status(500).json({
        error: `${error500Message} ${err.message}`,
      });
    }

    if (!user) {
      return res.status(404).json({
        error: "Пользователь не найден",
      });
    }

    if (user.is_blocked) {
      return res.status(403).json({
        error: "Пользователь заблокирован",
      });
    }

    const passwordIsValid = bcrypt.compareSync(password, user.password);

    if (!passwordIsValid) {
      return res.status(401).json({
        error: "Неверный пароль",
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      SECRET_KEY,
      {
        expiresIn: "24h",
      },
    );

    return res.json({
      message: "OK",
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        isBlocked: Boolean(user.is_blocked),
        createdAt: user.created_at,
      },
      token,
    });
  });
});

//кастомный middleware-компонент
function authenticateToken(req, res, next) {
  //получаем значение токена из заголовка запроса под ключом Authorization
  const authHeader = req.headers.authorization;
  //отсекаем ключевое слово Bearer и получаем токен
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return res.status(401).json({ error: "Отсутствует токен" });
  //верификация токена
  jwt.verify(token, SECRET_KEY, (err, user) => {
    if (err) {
      return res
        .status(403)
        .json({ error: "Невалидный токен. Необходим повторный вход" });
    }
    //записываем данные пользователя в запрос
    req.user = user;
    //передача управления следующему в цепочке методу
    next();
  });
}

//защищенные эндпоинты
//получение списка пользователей

app.get("/users", authenticateToken, (req, res) => {
  const userRole = req.user.role;
  if (userRole !== "admin") {
    return res.status(403).json({
      error: error403Message,
    });
  }
  db.all(
    `select users.id, users.email, users.role, users.is_blocked, users.created_at
    from users`,

    function (err, row) {
      if (err) {
        return res.status(500).json({
          error: `${error500Message} ${err.message}`,
        });
      }
      const users = row.map((user) => ({
        id: user.id,
        email: user.email,
        role: user.role,
        isBlocked: user.is_blocked,
        collectionsCount: user.collections_count,
        createdAt: user.created_at,
      }));
      return res.status(200).json({
        users,
      });
    },
  );
});

// блокировка пользователя
app.patch("/users/:user_id/block", authenticateToken, (req, res) => {
  const targetUserId = Number(req.params.user_id);
  const userRole = req.user.role;

  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({
      error: `Некорректный id пользователя ${targetUserId}`,
    });
  }
  if (userRole !== "admin") {
    return res.status(403).json({
      error: error403Message,
    });
  }
  db.get(
    "select * from users where id = ?",
    [targetUserId],
    function (err, userRow) {
      if (err) {
        return res.status(500).json({
          error: `${error500Message} ${err.message}`,
        });
      }
      if (!userRow) {
        return res.status(404).json({
          error: "Пользователь не найден",
        });
      }
      if (userRow.role !== "user") {
        return res.status(403).json({
          error: "Запрещено",
        });
      }
      if (userRow.is_blocked === 0) {
        db.run(
          "update users set is_blocked = 1 where id = ?",
          [targetUserId],
          function (err) {
            if (err) {
              return res.status(500).json({
                error: `${error500Message} ${err.message}`,
              });
            }
            return res.status(200).json({
              message: "Пользователь заблокирован",
              user: {
                id: userRow.id,
                email: userRow.email,
                role: userRow.role,
                isBlocked: true,
              },
            });
          },
        );
      } else {
        db.run(
          "update users set is_blocked = 0 where id = ?",
          [targetUserId],
          function (err) {
            if (err) {
              return res.status(500).json({
                error: `${error500Message} ${err.message}`,
              });
            }
            return res.status(200).json({
              message: "Пользователь разблокирован",
              user: {
                id: userRow.id,
                email: userRow.email,
                role: userRow.role,
                isBlocked: false,
              },
            });
          },
        );
      }
    },
  );
});

// единый endpoint для сохранения конфигурации теста

app.post("/api/checks", authenticateToken, (req, res) => {
  // Достаём данные, которые пришли с frontend
  const { type, name, baseUrl, paths, config } = req.body;
  const userId = req.user.id;

  // Разрешённые типы проверок
  const allowedTypes = ["api", "seo", "pagespeed", "fullscreen"];

  // Проверяем, что type передан
  // и что он входит в список разрешённых типов
  if (!type || !allowedTypes.includes(type)) {
    return res.status(400).json({
      message: "Некорректный тип проверки",
    });
  }

  // Проверяем обязательные поля
  if (!name || !baseUrl) {
    return res.status(400).json({
      message: "Название и baseUrl обязательны",
    });
  }
  // paths  должен быть массивом
  if (!Array.isArray(paths)) {
    return res.status(400).json({
      message: "paths должен быть массивом",
    });
  }

  // Для API и PageSpeed разрешён пустой paths
  if (type == "seo" && paths.length === 0) {
    return res.status(400).json({
      message: "Укажите хотя бы одну страницу",
    });
  }

  // paths (массив пойнтов для проверок) сохраняем как JSON-строку

  const pathsJson = JSON.stringify(paths);

  // config  сохраняем как JSON-строку
  // Если config не передали — сохраняем пустой объект
  let configToSave = {
    ...(config || {}),
  };
  // config API сохраняем как зашифрованную JSON-строку
  if (type === "api") {
    configToSave.headers = encryptApiHeaders(config?.headers || []);
  }
  // шифруем пароль для фикстуры авторизации
  if (type === "fullscreen") {
    try {
      configToSave = prepareFullscreenConfig(configToSave);
    } catch (error) {
      return res.status(error.status || 500).json({
        error:
          error.status === 400
            ? error.message
            : "Не удалось защитить пароль авторизации",
      });
    }
  }

  const configJson = JSON.stringify(configToSave);

  // Сохраняем основную информацию о проверке в таблицу saved_checks
  db.run(
    `insert into saved_checks (user_id, type, name, base_url, paths_json, config_json
    ) values (?, ?, ?, ?, ?, ?)`,
    [userId, type, name, baseUrl, pathsJson, configJson],

    function (err) {
      if (err) {
        console.error("Ошибка сохранения проверки:", err.message);

        return res.status(500).json({
          message: "Ошибка сохранения проверки",
        });
      }

      // id только что созданной проверки
      const checkId = this.lastID;

      // path.posix.join используем, чтобы путь в БД был с обычными слэшами /
      const relativeCheckDir = path.posix.join(
        "reports",
        `user-${userId}`,
        type,
        `check-${checkId}`,
      );

      //абсолютный путь. к относительному добавляем путь до текущей рабочей папки (process.cwd())
      const absoluteCheckDir = path.join(process.cwd(), relativeCheckDir);

      // Создаём папку проверки
      //
      try {
        // recursive: true создает промежуточные папки, если их нет
        fs.mkdirSync(absoluteCheckDir, { recursive: true });
      } catch (err) {
        console.error("Ошибка создания папки проверки", err.message);
        return res.status(500).json({
          message: "Ошибка создания папки проверки",
        });
      }

      let previousResultFilePath = null;
      let baselineDirPath = null;

      // previous.json служебный файл для PageSpeed
      if (type === "pagespeed") {
        previousResultFilePath = path.posix.join(
          relativeCheckDir,
          "previous.json",
        );
      }

      // baseline — папка с эталонными скриншотами для Fullscreen
      //
      if (type === "fullscreen") {
        baselineDirPath = path.posix.join(relativeCheckDir, "baseline");

        // Создаём baseline-папку
        try {
          fs.mkdirSync(path.join(process.cwd(), baselineDirPath), {
            recursive: true,
          });
        } catch (err) {
          console.error("Ошибка создания baseline-папки:", err.message);

          return res.status(500).json({
            message: "Ошибка создания baseline-папки",
          });
        }
      }

      // обновляем созданную запись в saved_checks
      db.run(
        `update saved_checks
         set previous_result_file_path = ?,
             baseline_dir_path = ?,
             updated_at = current_timestamp
         where id = ? and user_id = ?`,
        [previousResultFilePath, baselineDirPath, checkId, userId],
        function (err) {
          if (err) {
            console.error("Ошибка обновления записи:", err.message);

            return res.status(500).json({
              message: "Ошибка обновления",
            });
          }

          // успешно:
          return res.status(201).json({
            message: "Проверка сохранена",
            check: {
              id: checkId,
              userId,
              type,
              name,
              baseUrl,
              paths,
              config:
                type === "fullscreen"
                  ? maskFullscreenConfig(configToSave)
                  : {
                      ...configToSave,
                      headers:
                        type === "api"
                          ? maskApiHeaders(configToSave.headers)
                          : configToSave.headers,
                    },
              previousResultFilePath,
              baselineDirPath,
            },
          });
        },
      );
    },
  );
});

//GET    /api/checks?type=api получение сохранённых проверок по типу

app.get("/api/checks", authenticateToken, (req, res) => {
  const { type } = req.query;
  const userId = req.user.id;
  // Разрешённые типы проверок
  const allowedTypes = ["api", "seo", "pagespeed", "fullscreen"];

  // Проверяем, что type передан
  // и что он входит в список разрешённых типов
  if (!type || !allowedTypes.includes(type)) {
    return res.status(400).json({
      message: "Некорректный тип проверки",
    });
  }
  //выбираем сохраненные конфиги по типу проверки и по id юзера
  db.all(
    "select * from saved_checks where type = ? and user_id = ?",
    [type, userId],
    function (err, rows) {
      if (err) {
        return res.status(500).json({
          error: `${error500Message} ${err.message}`,
        });
      }
      const checks = rows.map((check) => {
        let config = JSON.parse(check.config_json || "{}");

        if (check.type === "api") {
          config.headers = maskApiHeaders(config.headers || []);
        }

        if (check.type === "fullscreen") {
          config = maskFullscreenConfig(config);
        }

        return {
          id: check.id,
          userId: check.user_id,
          baseUrl: check.base_url,
          config,
          createdAt: check.created_at,
          interval: check.interval_minutes,
          isActive: check.is_active,
          lastRunAt: check.last_run_at,
          nextRunAt: check.next_run_at,
          name: check.name,
          paths: JSON.parse(check.paths_json),
          previousResultFilePath: check.previous_result_file_path,
          scheduled: check.schedule_enabled,
          type: check.type,
          updatedAt: check.updated_at,
        };
      });
      return res.status(200).json({
        checks,
      });
    },
  );
});

//GET    /api/checks/:id получение одной сохранённой проверки
app.get("/api/checks/:check_id", authenticateToken, (req, res) => {
  const userId = req.user.id;
  const checkId = Number(req.params.check_id);
  if (!Number.isInteger(checkId) || checkId <= 0) {
    return res.status(400).json({
      error: "Некорректный id проверки",
    });
  }
  db.get(
    "select * from saved_checks where id = ? and user_id = ?",
    [checkId, userId],
    function (err, row) {
      if (err) {
        return res.status(500).json({
          error: `${error500Message} ${err.message}`,
        });
      }
      if (!row) {
        return res.status(404).json({
          error: "Конфиг не найден",
        });
      }
      try {
        const check = { ...row };
        const config = JSON.parse(row.config_json || "{}");

        if (row.type === "fullscreen") {
          check.config_json = JSON.stringify(maskFullscreenConfig(config));
        }

        if (row.type === "api") {
          check.config_json = JSON.stringify({
            ...config,
            headers: maskApiHeaders(config.headers || []),
          });
        }

        return res.status(200).json({ check });
      } catch {
        return res.status(500).json({
          error: "Ошибка чтения сохранённого конфига",
        });
      }
    },
  );
});

//PUT  /api/checks/:id  изменение сохранённой проверки

app.put("/api/checks/:check_id", authenticateToken, (req, res) => {
  const { type, name, baseUrl, paths, config } = req.body;
  const checkId = Number(req.params.check_id);
  const userId = req.user.id;

  if (!Number.isInteger(checkId) || checkId <= 0) {
    return res.status(400).json({
      error: "Некорректный id проверки",
    });
  }

  if (!name || !baseUrl) {
    return res.status(400).json({
      message: "Название и baseUrl обязательны",
    });
  }

  if (!Array.isArray(paths)) {
    return res.status(400).json({
      message: "paths должен быть массивом",
    });
  }

  if (type === "seo" && paths.length === 0) {
    return res.status(400).json({
      message: "Укажите хотя бы одну страницу",
    });
  }

  // Сначала получаем старый конфиг
  db.get(
    `select config_json, type from saved_checks where id = ? and user_id = ?`,
    [checkId, userId],
    function (err, oldCheck) {
      if (err) {
        return res.status(500).json({
          error: `${error500Message} ${err.message}`,
        });
      }

      if (!oldCheck) {
        return res.status(404).json({
          error: "Конфиг не найден",
        });
      }

      if (type !== oldCheck.type) {
        return res.status(400).json({
          error: "Тип сохранённой проверки нельзя изменить",
        });
      }

      let oldConfig;

      try {
        oldConfig = JSON.parse(oldCheck.config_json || "{}");
      } catch (err) {
        return res.status(500).json({
          error: "Ошибка чтения сохранённого конфига",
        });
      }

      let configToSave = {
        ...(config || {}),
      };

      //  для API обрабатываем headers
      if (type === "api") {
        configToSave.headers = updateApiHeaders(
          config?.headers || [],
          oldConfig.headers || [],
        );
      }
      // для fullscreen обрабатываем пароль авторизации
      if (oldCheck.type === "fullscreen") {
        try {
          configToSave = prepareFullscreenConfig(configToSave, oldConfig);
        } catch (error) {
          return res.status(error.status || 500).json({
            error:
              error.status === 400
                ? error.message
                : "Не удалось защитить пароль авторизации",
          });
        }
      }

      const pathsJson = JSON.stringify(paths);
      const configJson = JSON.stringify(configToSave);

      db.run(
        `update saved_checks
         set name = ?,
             base_url = ?,
             paths_json = ?,
             config_json = ?,
             updated_at = current_timestamp
         where id = ? and user_id = ?`,
        [name, baseUrl, pathsJson, configJson, checkId, userId],
        function (err) {
          if (err) {
            return res.status(500).json({
              error: `${error500Message} ${err.message}`,
            });
          }

          if (this.changes === 0) {
            return res.status(404).json({
              error: "Конфиг не найден",
            });
          }

          // В ответ отдаём зашифрованный
          let configForFrontend = {
            ...configToSave,
          };

          if (type === "api") {
            configForFrontend.headers = maskApiHeaders(configToSave.headers);
          }
          if (oldCheck.type === "fullscreen") {
            configForFrontend = maskFullscreenConfig(configToSave);
          }

          return res.status(200).json({
            message: "конфиг обновлен",
            check: {
              id: checkId,
              userId,
              type,
              name,
              baseUrl,
              paths,
              config: configForFrontend,
            },
          });
        },
      );
    },
  );
});

//DELETE /api/checks/:id  удаление сохранённой проверки

app.delete("/api/checks/:check_id", authenticateToken, function (req, res) {
  const checkId = Number(req.params.check_id);
  const userId = req.user.id;

  if (!Number.isInteger(checkId) || checkId <= 0) {
    return res.status(400).json({
      error: "Некорректный id проверки",
    });
  }
  // находим конфиг в бд
  db.get(
    "select * from saved_checks where id = ? and user_id = ?",
    [checkId, userId],
    function (err, row) {
      if (err) {
        return res.status(500).json({
          error: `${error500Message} ${err.message}`,
        });
      }
      if (!row) {
        return res.status(404).json({
          error: "Конфиг не найден",
        });
      }
      // определяем тип конфига
      const checkType = row.type;
      // строим path для удаления папки
      const checkFolder = path.join(
        process.cwd(),
        "reports",
        `user-${userId}`,
        checkType,
        `check-${checkId}`,
      );
      // удаляем запись из БД
      db.run(
        "delete from saved_checks where id = ? and user_id = ?",
        [checkId, userId],
        function (err) {
          if (err) {
            return res.status(500).json({
              error: `${error500Message} ${err.message}`,
            });
          }
          if (this.changes === 0) {
            return res.status(404).json({
              error: "Конфиг не найден",
            });
          }
          // удаляем папку с результатами проверок
          try {
            fs.rmSync(checkFolder, {
              recursive: true,
              force: true,
            });
          } catch (err) {
            console.error("Ошибка удаления папки отчётов:", err.message);
          }

          res.status(200).json({
            message: "Конфиг удален",
          });
        },
      );
    },
  );
});

// POST /api/checks/:check_id/run   запуск сохранённой проверки

app.post("/api/checks/:check_id/run", authenticateToken, async (req, res) => {
  try {
    const result = await checkExecutionService.executeSavedCheck({
      checkId: Number(req.params.check_id),
      userId: req.user.id,
      options: req.body || {},
    });

    return res.status(200).json(result);
  } catch (error) {
    return res.status(error.status || 500).json(
      error.responseBody || {
        error: error.message,
        ...(error.details || {}),
      },
    );
  }
});

// GET     получение истории запусков одной проверки

app.get("/api/checks/:check_id/results", authenticateToken, (req, res) => {
  const userId = req.user.id;
  const checkId = Number(req.params.check_id);
  if (!Number.isInteger(checkId) || checkId <= 0) {
    return res.status(400).json({
      error: "Некорректный id проверки",
    });
  }
  db.all(
    `select id,
      status,
      summary,
      started_at as started,
      finished_at as finished,
      duration_ms as duration
      from check_results
      where check_id = ? and user_id = ?
      order by started_at desc`,
    [checkId, userId],
    function (err, results) {
      if (err) {
        return res.status(500).json({
          error: `${error500Message} ${err.message}`,
        });
      }
      if (!results || results.length === 0) {
        return res.status(200).json({
          error: "Нет истории запуска",
        });
      }
      return res.status(200).json({
        results,
      });
    },
  );
});

//GET    /api/results/:result_id получение информации об одном результате запуска
app.get("/api/results/:result_id", authenticateToken, (req, res) => {
  const resultId = Number(req.params.result_id);
  const userId = req.user.id;

  if (!Number.isInteger(resultId) || resultId <= 0) {
    return res.status(400).json({
      error: "Некорректный id ",
    });
  }
  db.get(
    "select * from check_results where id = ? and user_id = ?",
    [resultId, userId],
    function (err, result) {
      if (err) {
        return res.status(500).json({
          error: `${error500Message} ${err.message}`,
        });
      }
      if (!result) {
        return res.status(404).json({
          error: "Результат проверки не найден",
        });
      }
      let paths;
      try {
        paths = JSON.parse(result.paths_json);
      } catch (err) {
        return res.status(500).json({
          error: "Ошибка чтения paths_json результата проверки",
        });
      }

      const { paths_json, ...updateResult } = result;
      return res.status(200).json({
        result: {
          ...updateResult,
          paths,
        },
      });
    },
  );
});

//GET    /api/results/:result_id/file?type=report получение содержимого файла для отображения в интерфейсе

app.get("/api/results/:result_id/file", authenticateToken, (req, res) => {
  const resultId = Number(req.params.result_id);
  const userId = req.user.id;
  const type = req.query.type;

  if (!Number.isInteger(resultId) || resultId <= 0) {
    return res.status(400).json({
      error: "Некорректный id ",
    });
  }
  if (!type || !["report", "result"].includes(type)) {
    return res.status(400).json({
      error: "Некорректный type файла",
    });
  }
  db.get(
    `select  result_file_path,
       report_file_path from check_results 
       where id = ? and user_id = ?`,
    [resultId, userId],
    async function (err, result) {
      if (err) {
        return res.status(500).json({
          error: `${error500Message} ${err.message}`,
        });
      }
      if (!result) {
        return res.status(404).json({
          error: "Результат проверки не найден",
        });
      }
      let filePath;
      //получаем относительный путь к файлу из бд
      if (type === "result") {
        filePath = result.result_file_path;
      }

      if (type === "report") {
        filePath = result.report_file_path;
      }

      if (!filePath) {
        return res.status(404).json({
          error: "Файл результата не найден",
        });
      }
      // собираем абсолютный путь к файлу
      const absoluteFilePath = path.join(process.cwd(), filePath);

      //читаем содержимое файла асинхронным методом (promises.readFile()),  чтобы не блокировать работу сервера
      try {
        const fileContent = await fs.promises.readFile(
          absoluteFilePath,
          "utf8",
        );
        // возвращаем содержимое файла
        return res.status(200).json({
          resultId,
          type,
          content: fileContent,
        });
      } catch (err) {
        return res.status(404).json({
          error: `Файл не найден или не может быть прочитан: ${err.message}`,
        });
      }
    },
  );
});

//GET    /api/results/:id/download?type=report скачивание файла результата
app.get(
  "/api/results/:result_id/download",
  authenticateToken,
  function (req, res) {
    const resultId = Number(req.params.result_id);
    const userId = req.user.id;
    const type = req.query.type;

    if (!Number.isInteger(resultId) || resultId <= 0) {
      return res.status(400).json({
        error: "Некорректный id ",
      });
    }
    if (!type || !["report", "result"].includes(type)) {
      return res.status(400).json({
        error: "Некорректный type файла",
      });
    }
    db.get(
      `select  result_file_path,
       report_file_path from check_results 
       where id = ? and user_id = ?`,
      [resultId, userId],
      function (err, result) {
        if (err) {
          return res.status(500).json({
            error: `${error500Message} ${err.message}`,
          });
        }
        if (!result) {
          return res.status(404).json({
            error: "Результат проверки не найден",
          });
        }
        let filePath;
        //получаем относительный путь к файлу из бд
        if (type === "result") {
          filePath = result.result_file_path;
        }

        if (type === "report") {
          filePath = result.report_file_path;
        }

        if (!filePath) {
          return res.status(404).json({
            error: "Файл результата не найден",
          });
        }
        // собираем абсолютный путь к файлу
        const absoluteFilePath = path.join(process.cwd(), filePath);

        // возвращаем имя файла из path
        const fileName = path.basename(absoluteFilePath);

        // передаем файл на скачивание
        return res.download(absoluteFilePath, fileName);
      },
    );
  },
);

// Экспортирует один результат или всю историю выбранного конфига.
app.get(
  "/api/checks/:check_id/export",
  authenticateToken,
  async (req, res) => {
    const checkId = Number(req.params.check_id);

    const resultId = req.query.resultId === undefined
      ? null
      : Number(req.query.resultId);

    if (
      !Number.isSafeInteger(checkId) ||
      checkId <= 0 ||
      (
        resultId !== null &&
        (!Number.isSafeInteger(resultId) || resultId <= 0)
      )
    ) {
      return res.status(400).json({
        error: "Некорректный ID конфига или результата",
      });
    }

    try {
      await exportCheckResults({
        db,
        userId: req.user.id,
        checkId,
        resultId,
        res,
      });
    } catch (error) {
      if (res.destroyed) {
        return;
      }

      if (res.headersSent) {
        res.destroy(error);
        return;
      }

      res.removeHeader("Content-Disposition");

      return res.status(error.status || 500).json({
        error: error.message,
      });
    }
  },
);

//PATCH  /api/checks/:check_id/schedule  изменение расписания запуска проверки

app.patch(
  "/api/checks/:check_id/schedule",
  authenticateToken,
  function (req, res) {
    const checkId = Number(req.params.check_id);
    const userId = req.user.id;
    const { scheduleEnabled, intervalMinutes } = req.body;
    if (!Number.isInteger(checkId) || checkId <= 0) {
      return res.status(400).json({
        error: "Некорректный id ",
      });
    }
    if (typeof scheduleEnabled !== "boolean") {
      return res.status(400).json({
        error: "scheduleEnabled должен быть true или false",
      });
    }

    let nextRunAt = null;
    let interval = null;
    let scheduleEnabledValue = null;
    if (scheduleEnabled === true) {
      if (!Number.isSafeInteger(intervalMinutes) || intervalMinutes <= 0) {
        return res.status(400).json({
          error: "Укажите положительный целый интервал в минутах",
        });
      }

      const nextDate = new Date(Date.now() + intervalMinutes * 60000);

      if (!Number.isFinite(nextDate.getTime())) {
        return res.status(400).json({
          error: "Слишком большой интервал",
        });
      }

      interval = intervalMinutes;
      nextRunAt = nextDate.toISOString();
    }
    scheduleEnabledValue = scheduleEnabled ? 1 : 0;
    db.run(
      "update saved_checks set schedule_enabled = ?, interval_minutes = ?, next_run_at = ?, updated_at = current_timestamp where id = ? and user_id = ?",
      [scheduleEnabledValue, interval, nextRunAt, checkId, userId],
      function (err) {
        if (err) {
          return res.status(500).json({
            error: `${error500Message} ${err.message}`,
          });
        }
        // если изменений в таблице нет
        if (this.changes === 0) {
          return res.status(404).json({
            error: "Проверка не найдена",
          });
        }
        return res.status(200).json({
          schedule: {
            id: checkId,
            scheduleEnabled,
            intervalMinutes,
            userId,
            nextRunAt,
          },
        });
      },
    );
  },
);


//запуск сервера
app.listen(8888, () => {
  console.log("Сервер запущен по адресу: http://localhost:8888");
});
// const server = app.listen(8888);

// server.on("listening", () => {
//   console.log("Сервер запущен: http://localhost:8888");
// });

// server.on("error", (error) => {
//   console.error("Ошибка запуска сервера:", error);
// });
