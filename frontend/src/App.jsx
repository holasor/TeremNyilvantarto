import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import Bookings from './pages/Bookings'
import KeyManagement from './pages/KeyManagement'
import RoomManagement from './pages/RoomManagement'
import Reports from './pages/Reports'
import Hibabejelentes from './pages/Issues'
import BookingCreate from './pages/BookingCreate'

export default function App() {
  const [loggedInUser, setLoggedInUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('loggedInUser')) || null
    } catch {
      return null
    }
  })
  const isAdmin = Boolean(
    loggedInUser && loggedInUser.szerepkor === 'Admin'
  )
  const canManageKeys = Boolean(
    loggedInUser &&
    ['Admin', 'Portás'].includes(loggedInUser.szerepkor)
  )

  function handleLogin(user) {
    sessionStorage.setItem('loggedInUser', JSON.stringify(user))
    setLoggedInUser(user)
  }

  function handleLogout() {
    sessionStorage.removeItem('loggedInUser')
    setLoggedInUser(null)
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          loggedInUser
            ? <Navigate to="/" replace />
            : <Login onLogin={handleLogin} />
        }
      />

      <Route
        element={
          loggedInUser
            ? <AppLayout
                username={loggedInUser.nev || loggedInUser.email || ''}
                onLogout={handleLogout}
                isAdmin={isAdmin}
              />
            : <Navigate to="/login" replace />
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/foglalasok" element={<Bookings />} />
        <Route
          path="kulcskezeles"
          element={
            <KeyManagement canManageKeys={canManageKeys} isAdmin={isAdmin} />
          }
        />
        <Route
          path="/termek"
          element={<RoomManagement isAdmin={isAdmin} />}
        />
        <Route
          path="/riportok"
          element={
            isAdmin
              ? <Reports />
              : <Navigate to="/" replace />
          }
        />
        <Route path="/hibajegyek" element={<Hibabejelentes />} />
        <Route path="/foglalas" element={<BookingCreate />} />
      </Route>

      <Route
        path="*"
        element={<Navigate to={loggedInUser ? '/' : '/login'} replace />}
      />
      
    </Routes>
  )
}