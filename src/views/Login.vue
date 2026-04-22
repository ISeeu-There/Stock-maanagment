<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { auth, googleProvider, db } from '../firebase';
import { signInWithPopup, signInWithRedirect, getRedirectResult, GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Package, AlertCircle } from 'lucide-vue-next';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

const router = useRouter();
const loading = ref(false);
const error = ref('');

// Handle redirect result on mount (crucial for mobile)
onMounted(async () => {
  try {
    const result = await getRedirectResult(auth);
    if (result) {
      await handleUserAuthorisation(result.user);
    }
  } catch (err: any) {
    console.error("Redirect result error:", err);
    error.value = err.message;
  }
});

const handleUserAuthorisation = async (user: any) => {
  // Check if user document exists, if not create it
  const userDocRef = doc(db, 'users', user.uid);
  const userDoc = await getDoc(userDocRef);
  
  if (!userDoc.exists()) {
    await setDoc(userDocRef, {
      email: user.email,
      role: user.email === 'hhhhassem@gmail.com' ? 'admin' : 'staff',
      permissions: user.email === 'hhhhassem@gmail.com' ? 
        ['manage_products', 'manage_contacts', 'manage_orders', 'manage_roles', 'view_reports'] : 
        ['manage_orders', 'view_reports']
    });
  }
  router.push('/');
};

const handleGoogleLogin = async () => {
  loading.value = true;
  error.value = '';
  try {
    const isNative = Capacitor.isNativePlatform();
    
    if (isNative) {
      // NATIVE FLOW: No browser redirect!
      const result = await FirebaseAuthentication.signInWithGoogle({
        mode: 'popup',
      });
      
      if (result.user) {
        // Link native user with Firebase JS SDK
        const credential = GoogleAuthProvider.credential(result.credential?.idToken);
        const userCredential = await signInWithCredential(auth, credential);
        await handleUserAuthorisation(userCredential.user);
      }
    } else {
      // WEB FLOW: For development on PC
      const result = await signInWithPopup(auth, googleProvider);
      if (result.user) {
        await handleUserAuthorisation(result.user);
      }
    }
  } catch (err: any) {
    console.error("Login error:", err);
    error.value = err.message || 'Login failed. Please check your Firebase configuration and SHA-1 keys.';
    loading.value = false;
  }
};
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-[#F5F5F5] px-4">
    <div class="max-w-md w-full bg-white rounded-2xl shadow-sm border border-[#E5E5E5] p-8">
      <div class="text-center mb-8">
        <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-orange-50 mb-4">
          <component :is="Package" class="w-8 h-8 text-orange-600" />
        </div>
        <h1 class="text-2xl font-bold tracking-tight">Welcome to StockMaster</h1>
        <p class="text-gray-500 mt-2">Sign in to manage your inventory</p>
      </div>

      <div v-if="error" class="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 text-sm rounded-xl flex items-start gap-3">
        <component :is="AlertCircle" class="w-5 h-5 shrink-0" />
        <p>{{ error }}</p>
      </div>

      <button 
        @click="handleGoogleLogin"
        :disabled="loading"
        class="w-full flex items-center justify-center gap-3 px-6 py-3 bg-white border border-[#E5E5E5] rounded-xl font-medium hover:bg-gray-50 transition-all active:scale-[0.98] disabled:opacity-50"
      >
        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" class="w-5 h-5" alt="Google" />
        Continue with Google
      </button>

      <p class="mt-8 text-center text-xs text-gray-400">
        By continuing, you agree to our Terms of Service and Privacy Policy.
      </p>
    </div>
  </div>
</template>
