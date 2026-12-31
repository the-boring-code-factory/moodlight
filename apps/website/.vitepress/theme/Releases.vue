<script setup lang="ts">
// The What's new page's body: the versions down the side, one section each.
// A component rather than markup in the page, so Markdown never splits the
// nested HTML (it ends a block at a blank line and loses the v-for scope).
import type { Release } from '../../releases.data.mts';

defineProps<{ releases: Release[] }>();
const GITHUB = 'https://github.com/the-boring-code-factory/moodlight/releases';
</script>

<template>
  <p v-if="releases.length === 0">
    The versions could not be read when this page was built. They are all on
    <a :href="GITHUB">GitHub</a>.
  </p>
  <div v-else class="releases">
    <nav class="releases__index" aria-label="Versions">
      <ul>
        <li v-for="release in releases" :key="release.tag">
          <a :href="`#${release.tag}`">{{ release.tag }}</a>
        </li>
      </ul>
    </nav>
    <div class="releases__list">
      <section
        v-for="release in releases"
        :key="release.tag"
        class="release"
        :aria-labelledby="release.tag"
      >
        <h2 :id="release.tag">
          {{ release.tag }}
          <a
            class="release__anchor"
            :href="`#${release.tag}`"
            :aria-label="`Link to ${release.tag}`"
            >#</a
          >
        </h2>
        <p class="release__date">
          <time :datetime="release.date">{{ release.date }}</time>
        </p>
        <div v-if="release.summary" v-html="release.summary"></div>
        <p v-else>No summary was written for this version.</p>
        <p><a :href="release.url">Full notes on GitHub</a></p>
      </section>
    </div>
  </div>
</template>
