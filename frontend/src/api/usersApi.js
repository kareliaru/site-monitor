const SERVER_URL = "http://localhost:8888";

export async function getUsers() {
    //получаем токен
    const token = JSON.parse(localStorage.getItem("accessToken"));
    const response = await fetch(`${SERVER_URL}/users`, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
        },
    });
    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
    }
    return response.json();
}

export async function toggleBlockUsers(id) {

    //получаем токен
    const token = JSON.parse(localStorage.getItem("accessToken"));
    const response = await fetch(`${SERVER_URL}/users/${id}/block`, {
        method: "PATCH",
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
        },
    });
    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
    }
    return response.json();
}

