import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import { register, login } from "../../api/authApi";


// Асинхронное действие регистрации
export const registerUser = createAsyncThunk(
    "auth/register",

    async ({ email, password }, { rejectWithValue }) => {
        try {
            // Отправляем данные в authApi
            const data = await register({
                email,
                password,
            });

            // Ответ backend попадёт в registerUser.fulfilled
            return data;

        } catch (error) {
            // Ошибка попадёт в registerUser.rejected
            return rejectWithValue(error.message);
        }
    },
);


// Асинхронное действие авторизации
export const loginUser = createAsyncThunk(
    "auth/login",

    async ({ email, password }, { rejectWithValue }) => {
        try {
            // Отправляем email и пароль в authApi
            const data = await login({
                email,
                password,
            });

            // Ответ backend попадёт в loginUser.fulfilled
            return data;

        } catch (error) {
            // Ошибка backend попадёт в loginUser.rejected
            return rejectWithValue(error.message);
        }
    },
);




const authSlice = createSlice({
    name: "auth",

    initialState: {
        
        currentUser:
            JSON.parse(localStorage.getItem("currentUser")) || null,

        isAuth:
            JSON.parse(localStorage.getItem("isAuth")) || false,

        message: "",
        error: "",
        isLoading: false,
    },

    reducers: {

        // Выход пользователя
        logout: (state) => {
            state.currentUser = null;
            state.isAuth = false;
            state.message = "";
            state.error = "";

            // Удаляем данные из ЛС
            localStorage.removeItem("currentUser");
            localStorage.removeItem("isAuth");
            localStorage.removeItem("accessToken");
        },

        // удаляем ошибку из компонента
        clearAuthError: (state) => {
            state.error = "";
        },
    },

    extraReducers: (builder) => {
        builder

            // ================= регистрация =================

            // Запрос регистрации еще не выполнен
            .addCase(registerUser.pending, (state) => {
                state.isLoading = true;
                state.error = "";
                state.message = "";
            })

            // Регистрация успешна
            .addCase(registerUser.fulfilled, (state, action) => {
                state.isLoading = false;
                state.message = action.payload.message;
            })

            // Ошибка регистрации
            .addCase(registerUser.rejected, (state, action) => {
                state.isLoading = false;
                state.error = action.payload;
            })


            // ================= авторизация =================

            // Запрос авторизации 
            .addCase(loginUser.pending, (state) => {
                state.isLoading = true;
                state.error = "";
                state.message = "";
            })

            // Авторизация успешна
            .addCase(loginUser.fulfilled, (state, action) => {
                state.isLoading = false;

                // Сохраняем пользователя в Redux
                state.currentUser = action.payload.user;
                state.isAuth = true;

                // Сохраняем данные после перезагрузки страницы
                localStorage.setItem(
                    "currentUser",
                    JSON.stringify(action.payload.user),
                );

                localStorage.setItem(
                    "isAuth",
                    JSON.stringify(true),
                );

                // Сохраняем токен для защищённых запросов
                localStorage.setItem(
                    "accessToken",
                    JSON.stringify(action.payload.token),
                );
            })

            // Ошибка авторизации
            .addCase(loginUser.rejected, (state, action) => {
                state.isLoading = false;
                state.error = action.payload;
            });
    },
});


// Обычные actions
export const {
    logout,
    clearAuthError,
} = authSlice.actions;



export default authSlice.reducer;