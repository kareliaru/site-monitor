import { useContext } from "react";
import { ThemeContext } from "./contexts/ThemeContext";

function Footer() {
    const {theme} = useContext(ThemeContext);
    return (
        <footer className= {`${theme === 'dark' ? 'text-bg-dark' : 'bg-secondary text-black'}`}>
            <div className="container py-4 d-flex justify-content-between align-items-center">
                <span>2026, TOP Frontend 511.</span>
                <span>&copy; All rights reserved.</span> 
            </div>
        </footer>
    );
}
 
export default Footer;