<!--
  The sign-in error page, <authPrefix>/error, which the callback middleware
  redirects a refused or failed login to. tlv2-auth adds it to the app without
  the app's layout, and the client plugin starts no login on it, so with
  requireLogin a failure that repeats stops here instead of looping through
  auth0. It shows fixed text, never the error, and the reference from the URL
  only in the form the middleware makes it. Bulma's classes let the app's own
  styles apply.
-->
<script setup lang="ts">
import { computed } from 'vue'
import { useHead, useRoute, useRuntimeConfig } from '#imports'
import { DEFAULT_AUTH_PREFIX } from '../util/defaults'
import { validLoginErrorRef } from '../util/login-error'

const route = useRoute()
const config = useRuntimeConfig()
const authPrefix = config.public.tlv2?.authPrefix || DEFAULT_AUTH_PREFIX
const base = config.app.baseURL.replace(/\/+$/, '')
const loginUrl = `${base}${authPrefix}/login`
const logoutUrl = `${base}${authPrefix}/logout`
const errorRef = computed(() => validLoginErrorRef(route.query.ref))

useHead({
  title: 'Sign-in didn\'t complete',
  meta: [{ name: 'robots', content: 'noindex' }],
})
</script>

<template>
  <section class="section">
    <div class="container is-max-tablet">
      <h1 class="title">
        Sign-in didn't complete
      </h1>
      <p class="block">
        Sign-in was cancelled or couldn't be completed.
      </p>
      <p class="block">
        <a
          class="button is-link"
          :href="loginUrl"
        >Try again</a>
      </p>
      <p class="block">
        <a :href="logoutUrl">Sign in with another account</a>
      </p>
      <p
        v-if="errorRef"
        class="help"
      >
        Reference: {{ errorRef }}
      </p>
    </div>
  </section>
</template>
