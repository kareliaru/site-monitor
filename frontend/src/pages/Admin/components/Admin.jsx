import { useContext } from "react"
import { ThemeContext } from "../../../components/contexts/ThemeContext"
import UserManager from "./UserManager"

function Admin(){
    const {theme} = useContext(ThemeContext)
    return (
        <>
        <h2 className="mb-4">Список пользователей</h2>
      
      <table className={`table ${theme === 'dark' ? 'dark-table' : 'light-table'}`} >
        <thead>
          <tr>
            <th scope="col" className="text-center">роль</th>
            <th scope="col" className="text-center">email</th>
            <th scope="col" className="text-center">состояние</th>
            <th scope="col" className="text-center">дата регистрации</th>
            <th scope="col" className="text-center">действие</th>
          </tr>
        </thead>
        <tbody className="table-group-divider">
            <UserManager></UserManager>      
        </tbody>
      </table>
        </>
    )
}
export default Admin