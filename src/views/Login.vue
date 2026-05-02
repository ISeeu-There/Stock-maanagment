<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { auth } from '../firebase';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { Package, Mail, Lock, LogIn } from 'lucide-vue-next';

const router = useRouter();
const { t } = useI18n();
const email = ref('');
const password = ref('');
const loading = ref(false);
const error = ref('');

const handleLogin = async () => {
  loading.value = true;
  error.value = '';
  try {
    await signInWithEmailAndPassword(auth, email.value, password.value);
    router.push('/');
  } catch (err: any) {
    console.error('Login Error:', err);
    if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
      error.value = t('auth.invalidEmailPass');
    } else if (err.code === 'auth/network-request-failed') {
      error.value = t('auth.networkError');
    } else {
      error.value = err.message || t('auth.signIn') + ' failed';
    }
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-[#F5F5F5] px-4 font-sans">
    <div class="max-w-md w-full bg-white rounded-2xl shadow-sm border border-[#E5E5E5] p-8">
      <div class="text-center mb-8">
        <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-orange-50 mb-4">
          <component :is="Package" class="w-8 h-8 text-orange-600" />
        </div>
        <h1 class="text-2xl font-bold tracking-tight">StockMaster Pro</h1>
        <p class="text-gray-500 mt-2">{{ t('auth.subtitle') }}</p>
      </div>

      <div v-if="error" class="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 text-sm rounded-lg">
        {{ error }}
      </div>

      <form @submit.prevent="handleLogin" class="space-y-4">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">{{ t('common.email') }}</label>
          <div class="relative">
            <component :is="Mail" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input 
              v-model="email"
              type="email" 
              required
              class="w-full pl-10 pr-4 py-3 bg-gray-50 border border-[#E5E5E5] rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
              placeholder="name@example.com"
            />
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">{{ t('common.password') }}</label>
          <div class="relative">
            <component :is="Lock" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input 
              v-model="password"
              type="password" 
              required
              class="w-full pl-10 pr-4 py-3 bg-gray-50 border border-[#E5E5E5] rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
              placeholder="••••••••"
            />
          </div>
        </div>

        <button 
          type="submit"
          :disabled="loading"
          class="w-full flex items-center justify-center gap-2 px-6 py-3 bg-orange-600 text-white rounded-xl font-semibold hover:bg-orange-700 transition-all active:scale-[0.98] disabled:opacity-50 mt-2"
        >
          <component :is="LogIn" class="w-5 h-5" v-if="!loading" />
          <span v-if="loading">{{ t('auth.signingIn') }}</span>
          <span v-else>{{ t('auth.signIn') }}</span>
        </button>
      </form>

      <div class="mt-8 text-center text-sm">
        <span class="text-gray-500">{{ t('auth.dontHaveAccount') }} </span>
        <button @click="router.push('/register')" class="text-orange-600 font-semibold hover:underline">{{ t('auth.registerNow') }}</button>
      </div>

      <p class="mt-8 text-center text-xs text-gray-400">
        {{ t('auth.terms') }}
      </p>
    </div>
  </div>
</template>

