import { createContext, useEffect, useState } from "react";

export const ThemeContext = createContext();

function ThemeProvider ({ children }) {
    
  // изменение/ сохранение темы
  const [theme, setTheme] = useState(() => {
    //читаем и устанавливаем сохраненное в локалсторадж
  return localStorage.getItem("theme") || "light";
});

  // сохраняем при изменении
   useEffect(() => {
      localStorage.setItem("theme", theme);
    }, [theme]);

    // изменяем
  const toggleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light');
   
  }
    return (
        <ThemeContext.Provider value={{ 
        theme, toggleTheme
        }}>{ children }</ThemeContext.Provider>
    )
}
export default ThemeProvider