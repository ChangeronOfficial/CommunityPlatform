import { defineNuxtRouteMiddleware, navigateTo } from '#imports'

function isUnauthorized(error: unknown) {
  return typeof error === 'object'
    && error !== null
    && 'statusCode' in error
    && error.statusCode === 401
}

export default defineNuxtRouteMiddleware(async (to) => {
  const { user, setUser } = useAuth()
  const { getCurrentUser, refreshSession } = useApi()

  if (user.value) return

  try {
    setUser(await getCurrentUser())
  } catch (error) {
    if (!isUnauthorized(error)) throw error
    try {
      await refreshSession()
      setUser(await getCurrentUser())
    } catch (refreshError) {
      if (!isUnauthorized(refreshError)) throw refreshError
      setUser(null)
      return navigateTo({ path: '/login', query: { redirect: to.fullPath } })
    }
  }
})
