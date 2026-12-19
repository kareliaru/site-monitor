import { useSelector } from "react-redux"

function Home() {
    const { currentUser, isAuth } = useSelector(state => state.auth)
    return (
         isAuth ? (<></>) : (<>
        <p className="default-title">Site Monitor — сервис для запуска тестов и хранения результатов проверок сайтов.
            Здесь можно выполнять API, SEO, PageSpeed и визуальные проверки, сохранять результаты и возвращаться к ним позже.</p>
        </>)
    )
}
export default Home