import { useContext, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";

import { ThemeContext } from "../../components/contexts/ThemeContext";
import { registerUser, clearAuthError } from "../../features/auth/authSlice";

function Register() {
    const { theme } = useContext(ThemeContext);

    const dispatch = useDispatch();
    const navigate = useNavigate();

    // Получаем состояние авторизации из Redux
    const { error, isLoading } = useSelector((state) => state.auth);

    // Данные формы
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    // Ошибки формы с фронта
    const [emailError, setEmailError] = useState(false);
    const [passwordError, setPasswordError] = useState(false);
    const [confirmPasswordError, setConfirmPasswordError] = useState(false);


    function clearRegisterForm() {
        setEmail("");
        setPassword("");
        setConfirmPassword("");
    }


    async function handleRegister(e) {
        e.preventDefault();

        // Проверяем email
        if (
            email.length === 0 ||
            !email.includes("@") ||
            !email.includes(".")
        ) {
            setEmailError(true);
            return;
        }

        // Пароль должен быть не меньше 8 символов
        if (password.length < 8) {
            setPasswordError(true);
            return;
        }

        // Проверяем подтверждение пароля
        if (!confirmPassword || password !== confirmPassword) {
            setConfirmPasswordError(true);
            return;
        }

        // Отправляем регистрацию
        const result = await dispatch(
            registerUser({
                email,
                password,
            }),
        );

        // Если регистрация успешна
        if (registerUser.fulfilled.match(result)) {
            // зачищаем форму
            clearRegisterForm();
            //переходим на страницу логина
            navigate("/login");
        }
    }


    return (
        <>
            <div className="d-flex-column w-50">

                <span className="d-flex justify-content-center">
                    <h1 className="mb-5">Регистрация</h1>
                </span>

                <form onSubmit={handleRegister}>

                    <div className="form-group my-2">
                        <input
                            type="text"
                            id="email"
                            className="form-control"
                            placeholder="Введите адрес электронной почты"
                            value={email}
                            onChange={(e) => {
                                setEmail(e.target.value);
                                setEmailError(false);

                                // Убираем серверную ошибку
                                dispatch(clearAuthError());
                            }}
                        />

                        <p
                            className={`red-text ${
                                emailError ? "" : "invisible"
                            }`}
                        >
                            Введите валидный email
                        </p>
                    </div>


                    <div className="form-group my-2">
                        <input
                            type="password"
                            id="password"
                            className="form-control"
                            placeholder="Пароль не менее 8 символов"
                            value={password}
                            onChange={(e) => {
                                setPassword(e.target.value);
                                setPasswordError(false);
                                dispatch(clearAuthError());
                            }}
                        />

                        <p
                            className={`red-text ${
                                passwordError ||
                                (password.length > 0 &&
                                    password.length < 8)
                                    ? ""
                                    : "invisible"
                            }`}
                        >
                            Длина пароля менее 8 символов
                        </p>
                    </div>


                    <div className="form-group my-2">
                        <input
                            type="password"
                            id="confirmPassword"
                            className="form-control"
                            placeholder="Повторите пароль"
                            value={confirmPassword}
                            onChange={(e) => {
                                setConfirmPassword(e.target.value);
                                setConfirmPasswordError(false);
                                dispatch(clearAuthError());
                            }}
                        />

                        <p
                            className={`red-text ${
                                confirmPasswordError ||
                                (confirmPassword.length > 0 &&
                                    password !== confirmPassword)
                                    ? ""
                                    : "invisible"
                            }`}
                        >
                            Пароли не совпадают
                        </p>
                    </div>


                    {/* Ошибка, которую вернул backend */}
                    {error && (
                        <p className="red-text">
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
                        {isLoading
                            ? "Регистрация..."
                            : "Зарегистрироваться"}
                    </button>

                </form>
            </div>
        </>
    );
}

export default Register;

