import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import {
  saveConfig,
  updateConfig,
  getConfigById,
  getConfigsByType,
  deleteConfigById,
  saveCheckSchedule,
} from "../../api/checksApi";
import { getSchedulePayload } from "../../utils/checkSchedule";
// Сохраняет расписание после сохранения основного конфига.
async function attachSchedule(data, payload, previousCheck = {}) {
  const check = {
    ...data.check,
    scheduled: previousCheck.scheduled ?? 0,
    interval: previousCheck.interval ?? null,
    nextRunAt: previousCheck.nextRunAt ?? null,
  };

  if (!payload) {
    return { ...data, check };
  }

  try {
    const saved = await saveCheckSchedule(check.id, payload);

    return {
      ...data,
      check: {
        ...check,
        scheduled: saved.scheduleEnabled ? 1 : 0,
        interval: saved.scheduleEnabled
          ? saved.intervalMinutes
          : null,
        nextRunAt: saved.nextRunAt,
      },
      scheduleError: "",
    };
  } catch (error) {
    return {
      ...data,
      check,
      scheduleError:
        "Конфиг сохранён, но сохранение расписания не подтверждено: " +
        error.message,
    };
  }
}

// Создаёт конфиг, затем сохраняет его расписание.
export const saveCheck = createAsyncThunk(
  "checks/save",
  async (
    { type, name, baseUrl, paths, config, schedule },
    { rejectWithValue },
  ) => {
    try {
      // Проверяем расписание до создания конфига.
      const payload = schedule
        ? getSchedulePayload(schedule)
        : null;

      const data = await saveConfig({
        type,
        name,
        baseUrl,
        paths,
        config,
      });

      return await attachSchedule(data, payload);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  },
);

// Обновляет конфиг и его расписание.
export const updateCheck = createAsyncThunk(
  "checks/update",
  async (check, { rejectWithValue, getState }) => {
    try {
      const { schedule, ...checkData } = check;

      const payload = schedule
        ? getSchedulePayload(schedule)
        : null;

      const previousCheck = getState().checks.checks.find(
        (item) => item.id === check.id,
      );

      const data = await updateConfig(checkData);

      return await attachSchedule(data, payload, previousCheck);
    } catch (error) {
      return rejectWithValue(error.message);
    }
  },
);

// асинхрон получения одной проверки
export const getCheckById = createAsyncThunk(
  "checks/getById",

  async (id, { rejectWithValue }) => {
    try {
      const data = await getConfigById(id);

      return data;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  },
);

// асинхрон получения проверок по типу
export const getChecksByType = createAsyncThunk(
  "checks/getByType",

  async (type, { rejectWithValue }) => {
    try {
      const data = await getConfigsByType(type);

      return data;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  },
);

// асинхрон удаления
export const deleteCheck = createAsyncThunk(
  "checks/delete",

  async (id, { rejectWithValue }) => {
    try {
      await deleteConfigById(id);

      return id;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  },
);

const checkSlice = createSlice({
  name: "check",
  reducers: {},

  initialState: {
    checks: [],
    currentCheck: null,
    isLoading: false,
    error: "",
  },
  extraReducers: (builder) => {
    builder

        // ================= save =================

        .addCase(saveCheck.pending, (state) => {
            state.isLoading = true;
            state.error = "";
        })

        .addCase(saveCheck.fulfilled, (state, action) => {
            state.isLoading = false;
            state.checks.push(action.payload.check);
        })

        .addCase(saveCheck.rejected, (state, action) => {
            state.isLoading = false;
            state.error = action.payload;
        })


        // ================= upd =================

        .addCase(updateCheck.pending, (state) => {
            state.isLoading = true;
            state.error = "";
        })

        .addCase(updateCheck.fulfilled, (state, action) => {
            state.isLoading = false;

            const updatedCheck = action.payload.check;

            const index = state.checks.findIndex(
                (check) => check.id === updatedCheck.id
            );

            if (index !== -1) {
                state.checks[index] = updatedCheck;
            }

            state.currentCheck = updatedCheck;
        })

        .addCase(updateCheck.rejected, (state, action) => {
            state.isLoading = false;
            state.error = action.payload;
        })


        // ================= getById =================

        .addCase(getCheckById.pending, (state) => {
            state.isLoading = true;
            state.error = "";
        })

        .addCase(getCheckById.fulfilled, (state, action) => {
            state.isLoading = false;
            state.currentCheck = action.payload.check;
        })

        .addCase(getCheckById.rejected, (state, action) => {
            state.isLoading = false;
            state.error = action.payload;
        })


        // ================= getByType =================

        .addCase(getChecksByType.pending, (state) => {
            state.isLoading = true;
            state.error = "";
        })

        .addCase(getChecksByType.fulfilled, (state, action) => {
            state.isLoading = false;
            state.checks = action.payload.checks;
        })

        .addCase(getChecksByType.rejected, (state, action) => {
            state.isLoading = false;
            state.error = action.payload;
        })


        // ================= delete =================

        .addCase(deleteCheck.pending, (state) => {
            state.isLoading = true;
            state.error = "";
        })

        .addCase(deleteCheck.fulfilled, (state, action) => {
          state.isLoading = false;

          state.checks = state.checks.filter(
              (check) => check.id !== action.payload
          );
          if (state.currentCheck?.id === action.payload) {
              state.currentCheck = null;
          }
        })

        .addCase(deleteCheck.rejected, (state, action) => {
            state.isLoading = false;
            state.error = action.payload;
        });
},

});



export default checkSlice.reducer;
