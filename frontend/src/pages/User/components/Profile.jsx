import { useSelector } from "react-redux";
import { useContext } from "react";

import { ThemeContext } from "../../../components/contexts/ThemeContext";

function Profile() {
  const { theme } = useContext(ThemeContext);
  const { currentUser, isAuth } = useSelector((state) => state.auth);
  return (
    <>
    {isAuth && (
        <table className={`table ${theme === 'dark' ? 'dark-table' : 'light-table'}`}>
        <thead>
          <tr>
            <th scope="col" className="text-center">email</th>
            <th scope="col" className="text-center">Роль</th>
            <th scope="col" className="text-center">Статус</th>
            <th scope="col" className="text-center">Дата регистрации</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th className="text-center">{currentUser.email}</th>
            <td className="text-center">{currentUser.role}</td>
            <td className="text-center">{currentUser.isBlocked ? "заблокирован" : "активен"}</td>
            <td className="text-center">{currentUser.createdAt.split(" ")[0]}</td>
          </tr>     
        </tbody>
      </table>
    )}
      
    </>
  );
}
export default Profile;
