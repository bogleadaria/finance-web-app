const PUBLIC = ["/login", "/register", "/reset-password"];

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return;
  const { ready, isLoggedIn } = useAuth();
  await ready();
  const isPublic = PUBLIC.includes(to.path);
  if (!isLoggedIn.value && !isPublic) return navigateTo("/login");
  if (isLoggedIn.value && isPublic) return navigateTo("/");
});
