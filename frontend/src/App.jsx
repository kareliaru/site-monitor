import { BrowserRouter as Router, Routes, Route } from 'react-router';
import { useState } from 'react'
import Navbar from './components/Navbar'

import ThemeProvider from './components/contexts/ThemeContext'
import Main from './components/Main';
import Footer from './components/Footer';
import Home from './pages/Home/Home';
import Login from './pages/Login/Login';
import Register from './pages/Register/Register';
import Api from './pages/Api/Api';
import PageSpeed from './pages/PageSpeed/PageSpeed';
import Seo from './pages/Seo/Seo';
import FullScreen from './pages/FullScreen/FullScreen';
import Admin from './pages/Admin/components/Admin';
import Profile from './pages/User/components/Profile';
import AdminProtected from './components/AdminProtected';
import AuthProtected from './components/AuthProtected';



function App() {
  

  return (
  <>
  <Router>
    <ThemeProvider >
    <div className="container-fluid d-flex flex-column min-vh-100">
    <Navbar />
       <Main>
        <Routes>
          <Route index element={<Home  />} ></Route>
          <Route path="register" element={<Register />} ></Route>
          <Route path="login" element={<Login />} ></Route>
          <Route path="api" element={<AuthProtected><Api /></AuthProtected>} ></Route>
          <Route path="pageSpeed" element={<AuthProtected><PageSpeed /></AuthProtected>} ></Route>
          <Route path="seo" element={<AuthProtected><Seo /></AuthProtected>} ></Route>
          <Route path="fullScreen" element={<AuthProtected><FullScreen /></AuthProtected>} ></Route>
          <Route path="admin" element={<AuthProtected><AdminProtected><Admin /></AdminProtected></AuthProtected>} ></Route>
          <Route path="profile/:user_id" element={<AuthProtected><Profile /></AuthProtected>} ></Route>
        </Routes>
       </Main>
       <Footer />
    </div>

  </ThemeProvider>
  </Router>
  
  </>
    
  )
}

export default App
