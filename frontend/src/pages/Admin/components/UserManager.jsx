import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";

import User from "./User";
import { getAllUsers } from "../../../features/users/usersSlice";

function UserManager() {
    const dispatch = useDispatch();

    const { users } = useSelector((state) => state.users);

    useEffect(() => {
        dispatch(getAllUsers())
    }, [dispatch]);

    return (
        <>
            {users.map((user) => (
                <User
                    key={user.id}
                    user={user}
                />
            ))}
        </>
    );
}

export default UserManager;