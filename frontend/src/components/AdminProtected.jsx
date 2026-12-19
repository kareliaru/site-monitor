import { Navigate } from "react-router";
import { useSelector, useDispatch } from "react-redux";

function AdminProtected({ children }) {
    const { currentUser } = useSelector((state) => state.auth);
    
    return <>{currentUser.role === "admin" ? children : <Navigate to="/"/>}</>;
}
export default AdminProtected;