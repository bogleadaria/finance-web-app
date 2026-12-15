<script setup lang="ts">
const { listen } = useAuth()
onMounted(listen)
</script>
<template>
  <NuxtPage />
</template>
