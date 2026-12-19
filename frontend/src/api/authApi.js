const SERVER_URL = "http://localhost:8888";

// Регистрация пользователя
export async function register(userData) {
    const response = await fetch(`${SERVER_URL}/register`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
        },
        body: JSON.stringify(userData),
    });

    // Если backend вернул ошибку
    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
    }

    return response.json();
}

// Авторизация пользователя
export async function login(userData) {
    const response = await fetch(`${SERVER_URL}/login`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
        },
        body: JSON.stringify(userData),
    });

    // Если backend вернул ошибку
    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
    }

    return response.json();
}