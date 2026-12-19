<script setup lang="ts">
definePageMeta({ middleware: 'auth' })

const { setUser } = useAuth()
const { loadPosts, publishPost, signOut: requestSignOut } = useApi()

const draft = ref('')
const posts = ref<Awaited<ReturnType<typeof loadPosts>>>([])
const loaded = ref(false)
const busy = ref(false)
const message = ref('')

function isUnauthorized(error: unknown) {
  return typeof error === 'object'
    && error !== null
    && 'statusCode' in error
    && error.statusCode === 401
}

async function refresh() {
  posts.value = await loadPosts()
  loaded.value = true
}

async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  message.value = ''

  try {
    await action()
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'Anfrage fehlgeschlagen.'
  } finally {
    busy.value = false
  }
}

async function publish() {
  try {
    await publishPost(draft.value.trim())
  } catch (error) {
    if (isUnauthorized(error)) {
      setUser(null)
      await navigateTo('/login')
      return
    }
    throw error
  }

  draft.value = ''
  await refresh()
}

async function logout() {
  try {
    await requestSignOut()
  } finally {
    setUser(null)
  }
  await navigateTo('/login')
}

onMounted(() => run(refresh))
</script>

<template>
  <main>
    <header>
      <h1>Campus</h1>
      <button class="link" :disabled="busy" @click="logout">Abmelden</button>
    </header>
    <form @submit.prevent="run(publish)">
      <label>Neuer Beitrag
        <textarea v-model="draft" rows="3" maxlength="280" required></textarea>
      </label>
      <div class="actions">
        <span>{{ draft.length }} / 280</span>
        <button :disabled="busy || !draft.trim()">Veröffentlichen</button>
      </div>
    </form>
    <p v-if="message" role="alert">{{ message }}</p>
    <section>
      <div class="actions">
        <h2>Beiträge ({{ posts.length }})</h2>
        <button class="link" :disabled="busy" @click="run(refresh)">Neu laden</button>
      </div>
      <p v-if="busy" role="status">Bitte warten …</p>
      <p v-else-if="!loaded && !message">Die Liste ist noch nicht geladen.</p>
      <p v-else-if="loaded && posts.length === 0">Noch keine Beiträge.</p>
      <article v-for="post in posts" :key="post.id">
        <small>Beitrag {{ post.id }}</small>
        <p>{{ post.text }}</p>
      </article>
    </section>
  </main>
</template>
