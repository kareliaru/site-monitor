import { useSelector, useDispatch } from "react-redux";
import { Link } from "react-router-dom";
import { toggleBlockUser } from "../../../features/users/usersSlice";
import { useParams } from "react-router-dom";




function User({ user }) {
    const dispatch = useDispatch();
    
    
    return (
        <tr>
            <th className="fw-normal text-center">
                {user.role}
            </th>
            <td className="text-center">
                 {user.role === "admin" ? ( <>{user.email}</> ) : 
                    ( <Link className="text-decoration-none text-reset" to={`/profile/${user.id}`}>
                        {user.email}
                    </Link>
                    )}
            </td>
            <td className="text-center">
                {user.isBlocked
                    ? "заблокирован"
                    : "активный"}
            </td>
            <td className="text-center">
                {user.createdAt.split(" ")[0]}
            </td>
            <td className="button text-center" onClick={() => dispatch(toggleBlockUser(user.id))}>
                {user.isBlocked
                    ? "разблокировать"
                    : "заблокировать"}
            </td>
        </tr>
    );
}

export default User;