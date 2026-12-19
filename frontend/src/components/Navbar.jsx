import { useContext } from "react";
import { NavLink } from "react-router-dom";
import { ThemeContext } from "./contexts/ThemeContext";
import { useDispatch, useSelector } from "react-redux";
import { logout } from "../features/auth/authSlice";
import { useNavigate } from "react-router";


function Navbar() {
  const { theme, toggleTheme } = useContext(ThemeContext);
  const { currentUser, isAuth } = useSelector((state) => state.auth);
  const navigate = useNavigate()
  const dispatch = useDispatch();
  
  function handleLogout (){
    dispatch(logout())
    navigate("/")
  }

 
  return (
    <nav
      className={`navbar navbar-expand-lg navbar-custom  ${theme === "dark" ? "text-bg-dark" : "text-bg-secondary"}`}
    >
      <div className="container-fluid d-flex gap-3 h-100">
        <NavLink 
        className="text-decoration-none" 
        to="/">
          <span className="navbar-brand mb-0 ms-3 h1 d-flex justify-content-center">
          <h1 className={`${theme === "dark" && "text-white"}`}>
            SiteMonitor
          </h1>
        </span>
        </NavLink>
        
        {isAuth ? (
          <>
        <div className="collapse navbar-collapse d-flex gap-3 h-100" >
          <NavLink
            className={`nav-link navlink-whidth navlink-height h-100 ${theme === "dark" ? "text-white" : "text-black"}`}
            aria-current="page"
            to="Seo"
          >
            Seo-scan
          </NavLink>
          <NavLink
            className={`nav-link navlink-whidth navlink-height h-100 ${theme === "dark" ? "text-white" : "text-black"}`}
            to="/PageSpeed"
          >
            PageSpeed-scan
          </NavLink>
          <NavLink
            className={`nav-link navlink-whidth navlink-height h-100 ${theme === "dark" ? "text-white" : "text-black"}`}
            to={`/API`}
          >
            API
          </NavLink>
          <NavLink
            className={`nav-link navlink-whidth navlink-height h-100 ${theme === "dark" ? "text-white" : "text-black"}`}
            to={`/FullScreen`}
          >
            Fullscreen
          </NavLink>
          {currentUser.role === "admin" && (
             <NavLink
            className={`nav-link navlink-whidth navlink-height h-100 ${theme === "dark" ? "text-white" : "text-black"}`}
            to="/Admin"
          >
            Admin
          </NavLink>
          )}
         
        </div>
        <div className="button-container container-fluid d-flex gap-3">
          <li className="nav-item dropdown list-unstyled ">
            <button
              className={`btn border-1 dropdown-toggle   ${theme === "dark" ? "border-light text-white" : "border-dark text-black"}`}
              data-bs-toggle="dropdown"
              aria-expanded="false"
            >
              {currentUser?.email}
            </button>
            <ul
              className={`dropdown-menu ${theme === "dark" ? "bg-dark text-white" : "bg-light text-black"}`}
            >
              <li>
                <NavLink
                  className={`dropdown-item ${theme === "dark" ? "bg-dark text-white" : "bg-light text-black"}`}
                  type="button"
                  title="profile"
                  id="profile-btn"
                  to={`/profile/${currentUser.id}`}
                >
                  Profile
                </NavLink>
              </li>
              <li>
                <button
                  onClick={handleLogout}
                  style={{ bottom: "80px" }}
                  className={`btn dropdown-item border-none ${theme === "dark" ? "bg-dark text-white" : "bg-light text-black"}`}
                >
                  Logout
                </button>
              </li>
            </ul>
          </li>
        </div>
        </>
        ) : (
          <>
        <div className="auth-actions d-flex gap-3">
          <NavLink
            to="/login"
            className={`btn btn-widht border-1 ${theme === "dark" ? "border-light text-white" : "border-dark text-black"}`}
          >
            Login
          </NavLink>
          <NavLink
            to="/register"
            className={`btn btn-widht border-1 ${theme === "dark" ? "border-light text-white" : "border-dark text-black"}`}
          >
            Register
          </NavLink>
        </div>
        </>
        )}
        <div
          onClick={toggleTheme}
          className={`theme-switch ${theme === "dark" ? "swich-image-dark" : "swich-image-light"}`}
        ></div>
        
        
         
        
      </div>
    </nav>
  );
}
export default Navbar;
