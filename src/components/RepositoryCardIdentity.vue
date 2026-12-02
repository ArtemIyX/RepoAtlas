<template>
  <div class="repository-card-identity">
    <span class="repository-card-identity__star" aria-hidden="true"></span>
    <div class="repository-card-identity__text"><slot /></div>
  </div>
</template>

<style scoped>
.repository-card-identity {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  font-size: 1rem;
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.25;
}

.repository-card-identity__text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.repository-card-identity__star {
  display: grid;
  flex: 0 0 2.25rem;
  place-items: center;
  aspect-ratio: 1;
  border: 1px solid color-mix(in srgb, var(--preview-accent, #00ffff) 44%, transparent);
  border-radius: 0.6rem;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--preview-accent, #00ffff) 26%, transparent),
    transparent 70%
  );
}

.repository-card-identity__star::before {
  width: 0.55rem;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 40%, white 0%, var(--preview-accent, #00ffff) 76%);
  box-shadow: 0 0 12px var(--preview-accent, #00ffff);
  content: '';
}
</style>
