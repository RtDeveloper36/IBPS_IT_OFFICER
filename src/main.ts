import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import '@fontsource-variable/inter'
import './styles.css'
import './composables/useInstall' // capture the install prompt as early as possible

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')
