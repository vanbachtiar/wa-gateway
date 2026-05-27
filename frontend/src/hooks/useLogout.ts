import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth.store'
import { authApi } from '../api/auth'

export function useLogout() {
  const { clearAuth } = useAuthStore()
  const navigate = useNavigate()

  return async function logout() {
    await authApi.logout().catch(() => {})
    clearAuth()
    navigate('/login')
  }
}
