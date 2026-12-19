import { useContext } from "react";
import { ThemeContext } from "./contexts/ThemeContext";

function Main({children}) {
  const  {theme } = useContext(ThemeContext);
 
  
  return (
    <main className={`flex-grow-1 ${theme === 'dark' ? 'dark-bg text-white' : 'light-bg'}`}>
      <div className="container my-4 d-flex flex-wrap gap-3 justify-content-center">
          {children} 
      </div>
    </main>
  );
}

export default Main;