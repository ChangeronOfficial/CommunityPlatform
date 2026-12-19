<script setup lang="ts">
const { setUser } = useAuth()
const { signIn } = useApi()
const route = useRoute()

const username = ref('')
const password = ref('')
const busy = ref(false)
const message = ref('')

async function login() {
  if (busy.value) return
  busy.value = true
  message.value = ''

  try {
    setUser(await signIn(username.value, password.value))

    const requestedPath = route.query.redirect
    const redirect = typeof requestedPath === 'string'
      && requestedPath.startsWith('/')
      && !requestedPath.startsWith('//')
      ? requestedPath
      : '/'

    await navigateTo(redirect)
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'Anmeldung fehlgeschlagen.'
  } finally {
    password.value = ''
    busy.value = false
  }
}
</script>

<template>
  <main>
    <header>
      <h1>Campus</h1>
    </header>
    <form @submit.prevent="login">
      <h2>Anmelden</h2>
      <div class="login">
        <label>Benutzername
          <input v-model="username" autocomplete="username" required>
        </label>
        <label>Passwort
          <input v-model="password" type="password" autocomplete="current-password" required>
        </label>
        <button :disabled="busy">Anmelden</button>
      </div>
    </form>
    <p v-if="message" role="alert">{{ message }}</p>
  </main>
</template>
