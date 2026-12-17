<script setup lang="ts">
import './style.css'
import { loadPosts, publishPost, signIn } from './api'
import type { Post } from './api'

const title = 'Campus'
const username = ref('')
const password = ref('')
const token = ref('')
const draft = ref('')
const posts = ref<Post[]>([])
const loaded = ref(false)
const busy = ref(false)
const message = ref('')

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

async function login() {
  try {
    token.value = await signIn(username.value, password.value)
  } finally {
    password.value = ''
  }
}

function logout() {
  token.value = ''
  username.value = ''
  draft.value = ''
  message.value = ''
}

async function publish() {
  try {
    await publishPost(draft.value.trim(), token.value)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('401')) token.value = ''
    throw error
  }
  draft.value = ''
  await refresh()
}

onMounted(() => run(refresh))
</script>

<template>
  <main>
    <header>
      <h1>{{ title }}</h1>
      <button v-if="token" class="link" :disabled="busy" @click="logout">Abmelden</button>
    </header>
    <form v-if="!token" @submit.prevent="run(login)">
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
    <form v-else @submit.prevent="run(publish)">
      <label>Neuer Beitrag von {{ username }}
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
        <!-- Task 2b: Show the number of loaded posts beside the heading. -->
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
