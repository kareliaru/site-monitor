import { configureStore } from "@reduxjs/toolkit";
import checkReducer from "../features/check/checkSlice";
import authReducer from "../features/auth/authSlice"
import usersReducer from "../features/users/usersSlice"


export const store = configureStore({
  reducer: {
    auth: authReducer,
    users: usersReducer,
    checks: checkReducer,

  },
});


