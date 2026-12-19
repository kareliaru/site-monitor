import { useContext, useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";

import { ThemeContext } from "../../components/contexts/ThemeContext";
import { loginUser, clearAuthError,} from "../../features/auth/authSlice";

function Login() {
    const { theme } = useContext(ThemeContext);

    const dispatch = useDispatch();
    const navigate = useNavigate();

    // Получаем данные авторизации из Redux
    const {
        currentUser,
        error,
        isLoading,
    } = useSelector((state) => state.auth);

    // Данные формы
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");


    function clearLoginForm() {
        setEmail("");
        setPassword("");
    }


    async function handleLogin(e) {
        e.preventDefault();

        // Отправляем данные авторизации через Redux
        const result = await dispatch(
            loginUser({
                email,
                password,
            }),
        );

        // Если авторизация успешна
        if (loginUser.fulfilled.match(result)) {
            // зачищаем форму
            clearLoginForm();
        }
    }


    // После успешной авторизации Redux изменит currentUser
    useEffect(() => {
        if (!currentUser) return;
        // переходим на станицу
        if (currentUser.role === "admin") {
            // если админ
            navigate("/admin");
        } else {
            // если юзер
            navigate("/");
        }

    }, [currentUser, navigate]);


    return (
        <>
            <div className="d-flex flex-column w-50">

                <span className="d-flex justify-content-center">
                    <h1 className="mb-5">Вход</h1>
                </span>


                <form onSubmit={handleLogin}>

                    <div className="form-group my-2">

                        <input
                            type="text"
                            id="email"
                            className="form-control"
                            placeholder="Введите email"
                            value={email}
                            onChange={(e) => {
                                setEmail(e.target.value);

                                // Убираем ошибку, если была
                                dispatch(clearAuthError());
                            }}
                        />

                    </div>


                    <div className="form-group my-2">

                        <input
                            type="password"
                            id="password"
                            className="form-control"
                            placeholder="Введите пароль"
                            value={password}
                            onChange={(e) => {
                                setPassword(e.target.value);

                                // Убираем ошибку авторизации, если была
                                dispatch(clearAuthError());
                            }}
                        />

                    </div>


                    {/* Ошибка авторизации от backend- пойнтов */}
                    {error && (
                        <p className="red-text mb-0">
                            {error}
                        </p>
                    )}


                    <button
                        type="submit"
                        disabled={isLoading}
                        className={`btn w-100 mt-3 border-1 ${
                            theme === "dark"
                                ? "border-light text-white"
                                : "border-dark text-black"
                        }`}
                    >
                        {isLoading ? "Вход..." : "Войти"}
                    </button>

                </form>
            </div>
        </>
    );
}

export default Login;

