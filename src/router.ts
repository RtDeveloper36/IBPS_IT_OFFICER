import { createRouter, createWebHistory } from 'vue-router'
import { APP } from './config'

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (to, _from, saved) => saved ?? (to.hash ? { el: to.hash, top: 72, behavior: 'smooth' } : { top: 0 }),
  routes: [
    { path: '/', name: 'home', component: () => import('./views/Dashboard.vue'), meta: { title: 'Home' } },
    { path: '/exam/:id', name: 'exam', component: () => import('./views/ExamRunner.vue'), meta: { bare: true, title: 'Exam' } },
    { path: '/practice/:id', name: 'practice', component: () => import('./views/PracticeRunner.vue'), meta: { bare: true, title: 'Practice' } },
    { path: '/result/:id', name: 'result', component: () => import('./views/ResultView.vue'), meta: { title: 'Result' } },
    { path: '/review/:id', name: 'review', component: () => import('./views/ReviewView.vue'), meta: { title: 'Review' } },
    { path: '/revise', name: 'revise', component: () => import('./views/ReviseView.vue'), meta: { title: 'Error & Skip lists' } },
    { path: '/bookmarks', name: 'bookmarks', component: () => import('./views/BookmarksView.vue'), meta: { title: 'Bookmarks' } },
    { path: '/search', name: 'search', component: () => import('./views/SearchView.vue'), meta: { title: 'Search' } },
    { path: '/bank', name: 'bank', component: () => import('./views/ExpectedView.vue'), meta: { title: 'Question Bank' } },
    { path: '/series', name: 'series', component: () => import('./views/SeriesView.vue'), meta: { title: 'Test Series' } },
    { path: '/tests', name: 'tests', component: () => import('./views/TestsHistory.vue'), meta: { title: 'My tests' } },
    { path: '/professional', name: 'professional', component: () => import('./views/ProfessionalView.vue'), meta: { title: 'Professional Knowledge' } },
    { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue'), meta: { title: 'Settings' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · ${APP.name}` : APP.name
})
