import type { User } from 'firebase/auth'
import * as authService from '~~/services/authService'

/** Auth state shared by the whole app. `ready` resolves after Firebase restored the session. */
export function useAuth() {
  const { $auth, $db } = useNuxtApp()
  const user = useState<User | null>('auth-user', () => null)
  const isReady = useState('auth-ready', () => false)

  const ready = (): Promise<void> => {
    if (isReady.value) return Promise.resolve()
    return new Promise((resolve) => {
      const stop = authService.onAuthChange($auth, (u) => {
        user.value = u
        isReady.value = true
        stop()
        resolve()
      })
    })
  }

  /** Call once (app.vue) to keep `user` in sync after the first check. */
  const listen = () => authService.onAuthChange($auth, (u) => { user.value = u; isReady.value = true })

  return {
    user, isReady, ready, listen,
    isLoggedIn: computed(() => !!user.value),
    register: (email: string, password: string, name?: string) => authService.register($auth, $db, email, password, name),
    login: (email: string, password: string) => authService.login($auth, email, password),
    loginWithGoogle: () => authService.loginWithGoogle($auth, $db),
    logout: () => authService.logout($auth),
    resetPassword: (email: string) => authService.resetPassword($auth, email),
    errorMessage: authService.authErrorMessage,
  }
}
