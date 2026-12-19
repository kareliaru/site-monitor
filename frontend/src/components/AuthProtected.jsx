import { Navigate } from "react-router";
import { useSelector } from "react-redux";

function AuthProtected({ children }) {
    const { isAuth } = useSelector((state) => state.auth);
    
    return <>{isAuth ? children : <Navigate to="/Login"/>}</>;
}
export default AuthProtected;