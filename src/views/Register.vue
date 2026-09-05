<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { auth, db } from '../firebase';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { Package, Mail, Lock, UserPlus, Eye, EyeOff } from 'lucide-vue-next';

const router = useRouter();
const { t } = useI18n();
const email = ref('');
const password = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const showConfirmPassword = ref(false);
const loading = ref(false);
const error = ref('');

const handleRegister = async () => {
  if (password.value !== confirmPassword.value) {
    error.value = t('auth.passwordsMismatch');
    return;
  }
  
  if (password.value.length < 6) {
    error.value = t('auth.passwordTooShort');
    return;
  }

  loading.value = true;
  error.value = '';
  
  try {
    const result = await createUserWithEmailAndPassword(auth, email.value, password.value);
    const user = result.user;
    
    // Automatic Role Assignment
    // hhhhassem@gmail.com is admin, everyone else is staff
    const isAdmin = user.email === 'hhhhassem@gmail.com';
    const role = isAdmin ? 'admin' : 'staff';
    const permissions = isAdmin ? 
      ['manage_products', 'manage_contacts', 'manage_orders', 'manage_roles', 'view_reports'] : 
      ['manage_orders', 'view_reports'];

    await setDoc(doc(db, 'users', user.uid), {
      email: user.email,
      role: role,
      permissions: permissions,
      createdAt: new Date().toISOString()
    });
    
    router.push('/');
  } catch (err: any) {
    console.error('Registration Error:', err);
    if (err.code === 'auth/email-already-in-use') {
      error.value = t('auth.emailInUse');
    } else if (err.code === 'auth/invalid-email') {
      error.value = t('auth.invalidEmail');
    } else if (err.code === 'auth/weak-password') {
      error.value = t('auth.weakPassword');
    } else {
      error.value = err.message || t('auth.register') + ' failed';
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
        <h1 class="text-2xl font-bold tracking-tight">{{ t('auth.createAccount') }}</h1>
        <p class="text-gray-500 mt-2">{{ t('auth.signupSubtitle') }}</p>
      </div>

      <div v-if="error" class="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 text-sm rounded-lg">
        {{ error }}
      </div>

      <form @submit.prevent="handleRegister" class="space-y-4">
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
              :type="showPassword ? 'text' : 'password'" 
              required
              class="w-full pl-10 pr-11 py-3 bg-gray-50 border border-[#E5E5E5] rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
              placeholder="••••••••"
            />
            <button 
              type="button" 
              @click="showPassword = !showPassword"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none p-1 transition-colors"
              :title="showPassword ? 'Hide password' : 'Show password'"
            >
              <component :is="showPassword ? EyeOff : Eye" class="w-5 h-5" />
            </button>
          </div>
        </div>

        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">{{ t('common.confirmPassword') }}</label>
          <div class="relative">
            <component :is="Lock" class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input 
              v-model="confirmPassword"
              :type="showConfirmPassword ? 'text' : 'password'" 
              required
              class="w-full pl-10 pr-11 py-3 bg-gray-50 border border-[#E5E5E5] rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-all"
              placeholder="••••••••"
            />
            <button 
              type="button" 
              @click="showConfirmPassword = !showConfirmPassword"
              class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none p-1 transition-colors"
              :title="showConfirmPassword ? 'Hide password' : 'Show password'"
            >
              <component :is="showConfirmPassword ? EyeOff : Eye" class="w-5 h-5" />
            </button>
          </div>
        </div>

        <button 
          type="submit"
          :disabled="loading"
          class="w-full flex items-center justify-center gap-2 px-6 py-3 bg-orange-600 text-white rounded-xl font-semibold hover:bg-orange-700 transition-all active:scale-[0.98] disabled:opacity-50 mt-2"
        >
          <component :is="UserPlus" class="w-5 h-5" v-if="!loading" />
          <span v-if="loading">{{ t('auth.creatingAccount') }}</span>
          <span v-else>{{ t('auth.register') }}</span>
        </button>
      </form>

      <div class="mt-8 text-center text-sm">
        <span class="text-gray-500">{{ t('auth.alreadyHaveAccount') }} </span>
        <button @click="router.push('/login')" class="text-orange-600 font-semibold hover:underline">{{ t('auth.signIn') }}</button>
      </div>
    </div>
  </div>
</template>
