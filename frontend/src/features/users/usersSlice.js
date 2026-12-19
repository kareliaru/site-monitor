import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { getUsers, toggleBlockUsers } from "../../api/usersApi";

//асинхронное действие  получения списка пользователей
export const getAllUsers = createAsyncThunk(
  "users/all",
  async (_, { rejectWithValue }) => {
    try {
      const usersData = await getUsers();

      return usersData;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  },
);

export const toggleBlockUser = createAsyncThunk(
  "users/toggleBlock",
  async (id, { rejectWithValue }) => {
    try {
      const userData = await toggleBlockUsers(id);

      return userData;
    } catch (error) {
      return rejectWithValue(error.message);
    }
  },
);


const usersSlice = createSlice({
    name: "users",

    initialState: {
        users: [],
        isLoading: false,
        error: "",
    },

    reducers: {},

    extraReducers: (builder) => {
        builder

            // ===== получаем пользаков для админки =====

            .addCase(getAllUsers.pending, (state) => {
                state.isLoading = true;
                state.error = "";
            })

            .addCase(getAllUsers.fulfilled, (state, action) => {
                state.isLoading = false;
                state.users = action.payload.users;
            })

            .addCase(getAllUsers.rejected, (state, action) => {
                state.isLoading = false;
                state.error = action.payload;
            })


            // ===== блок/ разблок юзера =====

            .addCase(toggleBlockUser.pending, (state) => {
                state.isLoading = true;
                state.error = "";
            })

            .addCase(toggleBlockUser.fulfilled, (state, action) => {
                state.isLoading = false;

                const updatedUser = action.payload.user;
        // чтобы не выполнять новый GET для обновления пользаков, ищем пользака по id и меняем ему свойство isBlocked
                const user = state.users.find(
                    (user) => user.id === updatedUser.id
                );

                if (user) {
                    user.isBlocked = updatedUser.isBlocked;
                }
            })

            .addCase(toggleBlockUser.rejected, (state, action) => {
                state.isLoading = false;
                state.error = action.payload;
            });
    },
});

export default usersSlice.reducer;
