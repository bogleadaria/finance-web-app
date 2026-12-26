<script setup lang="ts">
const { listen, user } = useAuth();
const { run: recordDueSubscriptions } = useAutoPay();
onMounted(listen);
// Once the user is known, record subscription charges that came due since the last visit
watch(
  () => user.value?.uid,
  (uid) => {
    if (uid) recordDueSubscriptions();
  },
  { immediate: true },
);
</script>
<template>
  <EnvBanner />
  <NuxtPage />
</template>
